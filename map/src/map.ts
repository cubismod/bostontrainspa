import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'

// Import modules
import { setCookie, getCookie, return_colors } from './utils'
import { pointToLayer, onEachFeature, updateVehicleFeatures } from './markers'
import {
  layerGroups,
  shapesLayerGroups,
  getShapesLayerGroupForRoute,
  enableClustering,
  isClusteringEnabled
} from './layer-groups'
import { updateMarkers, currentMarkers } from './marker-manager'
import {
  trackById,
  untrack,
  isTracking as isTrackingVehicleId,
  getTrackedLabel,
  updateTrackedOverlays,
  hookZoom,
  trackedId
} from './tracking'
// Amtrak helpers are lazy-loaded when the layer is enabled

// Extend window to include moveMapToStop function and buildingMarkers
declare global {
  interface Window {
    moveMapToStop: (lat: number, lng: number) => void
    buildingMarkers: L.GeoJSON | null
    trackVehicleById: (id: string | number) => void
    untrackVehicle: () => void
    isTrackingVehicleId: (id: string | number) => boolean
  }
}

var map = L.map('map', {
  doubleTouchDragZoom: true,
  preferCanvas: true,
  maxZoom: 50
}).setView([42.36565, -71.05236], 13)

// Load double-touch drag/zoom enhancement only on touch devices
const isTouchDevice =
  'ontouchstart' in window || (navigator as any).maxTouchPoints > 0
if (isTouchDevice) {
  Promise.all([
    import('@petoc/leaflet-double-touch-drag-zoom'),
    import('@petoc/leaflet-double-touch-drag-zoom/src/leaflet-double-touch-drag-zoom.css')
  ]).catch(() => {})
}

// Track popup open state
let popupOpen = false
map.on('popupopen', () => {
  popupOpen = true
})
map.on('popupclose', () => {
  popupOpen = false
})

// Tracking overlays: keep minimal halo only (no extra panes)

const vehicles_url: string =
  window.__CONFIG__?.vehiclesUrl ||
  import.meta.env.VEHICLES_URL ||
  'https://imt.ryanwallace.cloud'

// Helper function to convert features object to array
function getFeaturesArray(features: any): any[] {
  if (Array.isArray(features)) {
    return features
  } else if (features && typeof features === 'object') {
    return Object.values(features)
  }
  return []
}
const bos_url: string =
  window.__CONFIG__?.bosUrl ||
  import.meta.env.BOS_URL ||
  'https://bos.ryanwallace.cloud'

let baseLayerLoaded: boolean = false
let buildingMarkers: L.GeoJSON | null = null
let vehicleDataCache: any = null

function updateTrackingStatusUI(): void {
  const el = document.getElementById('tracking-status')
  const stopBtn = document.getElementById(
    'tracking-stop-btn'
  ) as HTMLButtonElement | null
  const note = document.getElementById(
    'mode-conflict'
  ) as HTMLSpanElement | null
  const followGroup =
    (document
      .getElementById('follow-location')
      ?.closest('.control-group') as HTMLElement) || null
  if (!el) return
  el.classList.remove('live-streaming', 'live-polling', 'live-connecting')
  if (trackedId()) {
    const label = getTrackedLabel()
    el.textContent = label ? `Tracking: ${label}` : 'Tracking'
    el.classList.add('live-streaming')
    if (stopBtn) stopBtn.style.display = 'inline-flex'
    // When tracking is on, warn if follow-location is also checked
    const fl = document.getElementById(
      'follow-location'
    ) as HTMLInputElement | null
    if (note) {
      if (fl?.checked) {
        note.textContent = 'Disabled Follow location while tracking a vehicle.'
        note.style.display = 'inline'
      } else if (!fl?.checked) {
        note.textContent = note.textContent?.includes('Disabled Follow')
          ? ''
          : note.textContent || ''
        if (!note.textContent) note.style.display = 'none'
      }
    }
    if (followGroup) followGroup.classList.remove('follow-active')
  } else {
    el.textContent = 'Off'
    el.classList.add('live-polling')
    if (stopBtn) stopBtn.style.display = 'none'
    const fl = document.getElementById(
      'follow-location'
    ) as HTMLInputElement | null
    const note = document.getElementById(
      'mode-conflict'
    ) as HTMLSpanElement | null
    if (note && fl && !fl.checked) {
      note.textContent = ''
      note.style.display = 'none'
    }
    if (followGroup) {
      if (fl?.checked) followGroup.classList.add('follow-active')
      else followGroup.classList.remove('follow-active')
    }
  }
}

// SSE vehicle stream state
let vehicleEventSource: EventSource | null = null
let sseActive = false
let sseReconnectTimer: number | null = null
let sseBackoffMs = 1000 // start with 1s, max ~30s
let sseHeartbeatTimer: number | null = null
let lastSSEActivityMs = 0

function startSSEHeartbeatMonitor(): void {
  if (sseHeartbeatTimer) return
  // Check every 15s; if we haven't seen activity in 60s, force reconnect
  sseHeartbeatTimer = window.setInterval(() => {
    if (!sseActive) return
    const now = Date.now()
    if (lastSSEActivityMs && now - lastSSEActivityMs > 60000) {
      // Consider the stream stale and reconnect
      stopVehicleSSE()
      startUpdateInterval()
      scheduleSSEReconnect()
    }
  }, 15000)
}

function stopSSEHeartbeatMonitor(): void {
  if (sseHeartbeatTimer) {
    window.clearInterval(sseHeartbeatTimer)
    sseHeartbeatTimer = null
  }
}

function updateSSEStatusUI(
  state: 'streaming' | 'polling' | 'connecting'
): void {
  const el = document.getElementById('sse-status')
  if (!el) return
  el.classList.remove('live-streaming', 'live-polling', 'live-connecting')
  if (state === 'streaming') {
    el.textContent = 'Streaming'
    el.classList.add('live-streaming')
  } else if (state === 'connecting') {
    el.textContent = 'Connecting\u2026'
    el.classList.add('live-connecting')
  } else {
    el.textContent = 'Polling'
    el.classList.add('live-polling')
  }
}

function stopVehicleSSE(): void {
  if (vehicleEventSource) {
    vehicleEventSource.close()
    vehicleEventSource = null
  }
  if (sseReconnectTimer) {
    window.clearTimeout(sseReconnectTimer)
    sseReconnectTimer = null
  }
  stopSSEHeartbeatMonitor()
  sseActive = false
  updateSSEStatusUI('polling')
}

function scheduleSSEReconnect(): void {
  if (sseReconnectTimer) return
  const delay = Math.min(sseBackoffMs, 30000)
  sseReconnectTimer = window.setTimeout(() => {
    sseReconnectTimer = null
    startVehicleSSE()
  }, delay)
  sseBackoffMs *= 2
}

function startVehicleSSE(): boolean {
  if (typeof EventSource === 'undefined') return false
  if (vehicleEventSource) return true

  try {
    updateSSEStatusUI('connecting')
    const url = `${vehicles_url}/vehicles/stream`
    vehicleEventSource = new EventSource(url)

    vehicleEventSource.onopen = () => {
      sseActive = true
      sseBackoffMs = 1000
      // Determine if user wants immediate updates (refresh-rate = 0)
      sseImmediateMode = isImmediateModeSelected()
      lastSSEActivityMs = Date.now()
      startSSEHeartbeatMonitor()
      // If immediate mode, prefer push-only; otherwise keep interval for throttled UI updates
      if (sseImmediateMode) {
        stopUpdateInterval()
      } else if (!intervalID && isTabVisible) {
        startUpdateInterval()
      }
      updateSSEStatusUI('streaming')
    }

    // Common handler to process SSE JSON payloads
    const handleSSEPayload = (raw: string) => {
      if (!raw) return
      lastSSEActivityMs = Date.now()
      try {
        const data = JSON.parse(raw)
        // Always update cache timestamp
        vehicleDataCache = data
        lastVehicleUpdate = Date.now()
        // Apply immediately only when in immediate mode; otherwise, let interval drive UI updates
        if (sseImmediateMode) {
          processVehicleData(data)
        }
      } catch (_e) {
        // Ignore malformed payloads
      }
    }

    // Default message events
    vehicleEventSource.onmessage = (evt: MessageEvent) => {
      handleSSEPayload(evt.data)
    }

    // Support named events commonly used by SSE backends
    vehicleEventSource.addEventListener('snapshot', (evt: MessageEvent) => {
      handleSSEPayload((evt as MessageEvent).data)
    })
    vehicleEventSource.addEventListener('vehicles', (evt: MessageEvent) => {
      handleSSEPayload((evt as MessageEvent).data)
    })

    vehicleEventSource.onerror = () => {
      // Drop SSE and fall back to polling, then try to reconnect
      stopVehicleSSE()
      // Kick a one-off poll to avoid stale UI
      annotate_map()
      startUpdateInterval()
      scheduleSSEReconnect()
    }

    return true
  } catch (_e) {
    // If EventSource failed to construct, use polling
    stopVehicleSSE()
    return false
  }
}

// Loading state management
let mapLoading = true
let mapInitialized = false

// Check if MapTiler key is available and use MapTiler if possible, otherwise fall back to OpenStreetMap
const effectiveType = (navigator as any).connection?.effectiveType || ''
const slowConnection = ['slow-2g', '2g', '3g'].includes(effectiveType)
const mtKey = window.__CONFIG__?.mtKey || import.meta.env.MT_KEY || ''
const hasMapTilerKey = mtKey && mtKey.trim() !== ''

if (
  hasMapTilerKey &&
  import.meta.env.MODE === 'production' &&
  !slowConnection
) {
  // Use MapTiler when key is available
  import('@maptiler/leaflet-maptilersdk')
    .then(({ MaptilerLayer }) => {
      new MaptilerLayer({
        apiKey: mtKey,
        style: 'streets-v2'
      }).addTo(map)
      // Fallback hide if tiles don't trigger load quickly
      setTimeout(() => hideMapLoading(), 800)
    })
    .catch(() => {
      // Fallback to OpenStreetMap if MapTiler fails to load
      const raster = L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }
      )
      raster.on('load', hideMapLoading)
      raster.addTo(map)
    })
} else {
  // Use OpenStreetMap when no MapTiler key or on slow connections
  const raster = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  })
  raster.on('load', hideMapLoading)
  raster.addTo(map)
}

// Loading overlay functions
function showMapLoading(): void {
  const mapElement = document.getElementById('map')
  if (mapElement && !mapElement.querySelector('.map-loading-overlay')) {
    const loadingOverlay = document.createElement('div')
    loadingOverlay.className = 'map-loading-overlay'
    loadingOverlay.innerHTML = `
      <div class="map-loading-spinner">
        <div class="map-spinner"></div>
      </div>
    `
    ;(mapElement as HTMLElement).style.position = 'relative'
    mapElement.appendChild(loadingOverlay)
  }
}

function hideMapLoading(): void {
  const loadingOverlay = document.querySelector('.map-loading-overlay')
  if (loadingOverlay) {
    ;(loadingOverlay as HTMLElement).style.opacity = '0'
    setTimeout(() => {
      loadingOverlay.remove()
    }, 300)
  }
}

// Global function to move map to stop coordinates
window.moveMapToStop = (lat: number, lng: number): void => {
  map.setView([lat, lng], Math.max(map.getZoom(), 16))
}

// Vehicle tracking helpers exposed for popup actions
window.trackVehicleById = (id: string | number): void => {
  // If follow-location is enabled, disable it and inform user
  const followEl = document.getElementById(
    'follow-location'
  ) as HTMLInputElement | null
  if (followEl?.checked) {
    toggleLocationWatch(false)
    followEl.checked = false
    setCookie('follow-location', 'false')
    const note = document.getElementById(
      'mode-conflict'
    ) as HTMLSpanElement | null
    if (note) {
      note.textContent = 'Disabled Follow location while tracking a vehicle.'
      note.style.display = 'inline'
    }
    const group = (followEl.closest('.control-group') as HTMLElement) || null
    if (group) group.classList.remove('follow-active')
  }
  trackById(
    id,
    map,
    () => (vehicleDataCache ? getFeaturesArray(vehicleDataCache.features) : []),
    () => updateTrackingStatusUI()
  )
}

window.untrackVehicle = (): void => {
  untrack(map, () => updateTrackingStatusUI())
}

window.isTrackingVehicleId = (id: string | number): boolean =>
  isTrackingVehicleId(id)

;(async () => {
  try {
    await import('leaflet-easybutton')
  } catch {}

  // Refresh button
  ;(L as any)
    .easyButton({
      position: 'topright',
      states: [
        {
          stateName: 'refresh',
          title: 'Refresh',
          onClick: (_btn: any, _map: any) => {
            annotate_map()
          },
          icon: "<span class='refresh'>&olarr;</span>"
        }
      ]
    })
    .addTo(map)

  // Locate button
  ;(L as any)
    .easyButton({
      position: 'topright',
      states: [
        {
          stateName: 'locate',
          title: 'Locate',
          onClick: (_btn: any, mapRef: L.Map) => {
            mapRef.locate({ setView: true })
          },
          icon: "<span class='odot'>&odot;</span>"
        }
      ]
    })
    .addTo(map)
})()

// Variables to store the user location circle and watch state
let userLocationCircle: L.Circle | null = null
let userLocationMarker: L.Marker | null = null
let locationWatchID: number | null = null

// Handle successful geolocation
map.on('locationfound', (e: L.LocationEvent) => {
  // Remove existing location circle and marker if they exist
  if (userLocationCircle) {
    map.removeLayer(userLocationCircle)
  }
  if (userLocationMarker) {
    map.removeLayer(userLocationMarker)
  }

  // Create a circle representing the user's location with accuracy radius
  userLocationCircle = L.circle(e.latlng, {
    radius: e.accuracy,
    color: '#4285f4',
    fillColor: '#4285f4',
    fillOpacity: 0.2,
    weight: 2
  }).addTo(map)
})

// Handle geolocation errors
map.on('locationerror', (e: L.ErrorEvent) => {
  console.warn('Location access denied or unavailable:', e.message)
})

// overlayMaps is built in rebuildOverlayControl()

// Load saved layer visibility settings from cookies
const savedLayerStates = getCookie('layer-visibility')
let layerStates: Record<string, boolean> = {}

if (savedLayerStates) {
  try {
    layerStates = JSON.parse(savedLayerStates)
  } catch (_e) {
    console.warn('Failed to parse saved layer states, using defaults')
  }
}

// Apply layer visibility based on saved states or defaults (all visible except Amtrak)
Object.entries(layerGroups).forEach(([key, group]) => {
  const vehicleLayerKey = `vehicles-${key}`
  if (key === 'amtrak') {
    // Amtrak layer is off by default
    if (layerStates[vehicleLayerKey] === true) {
      group.addTo(map)
      // If Amtrak is visible on load, fetch once
      import('./amtrak')
        .then((mod) => mod.fetchAmtrakData(bos_url))
        .catch(() => {})
    }
  } else {
    // All other layers are on by default
    if (layerStates[vehicleLayerKey] !== false) {
      group.addTo(map)
    }
  }
})

let anyShapesOn = false
Object.entries(shapesLayerGroups).forEach(([key, group]) => {
  const routeLayerKey = `routes-${key}`
  // Default ON unless explicitly disabled by saved state (original behavior)
  if (layerStates[routeLayerKey] !== false) {
    group.addTo(map)
    anyShapesOn = true
  }
})
// If any shapes layers are on at load, schedule shapes data load
if (anyShapesOn) {
  scheduleShapesLoad()
}

let overlayControl: L.Control.Layers | null = null
let suppressOverlayEvents = false
function rebuildOverlayControl() {
  if (overlayControl) {
    map.removeControl(overlayControl)
    overlayControl = null
  }
  const overlayMaps = {
    '🟥 Red Line': layerGroups.red,
    '🟦 Blue Line': layerGroups.blue,
    '🟩 Green Line': layerGroups.green,
    '🟧 Orange Line': layerGroups.orange,
    '🚍 Silver Line': layerGroups.silver,
    '🟪 Commuter Rail': layerGroups.commuter,
    '🚄 Amtrak': layerGroups.amtrak,
    '🔴 Red Line Routes': shapesLayerGroups.red,
    '🔵 Blue Line Routes': shapesLayerGroups.blue,
    '🟢 Green Line Routes': shapesLayerGroups.green,
    '🟠 Orange Line Routes': shapesLayerGroups.orange,
    '🚏 Silver Line Routes': shapesLayerGroups.silver,
    '🟣 Commuter Rail Routes': shapesLayerGroups.commuter
  }
  overlayControl = L.control.layers({}, overlayMaps, {
    position: 'topright',
    collapsed: true
  })
  overlayControl.addTo(map)
}

rebuildOverlayControl()

// Save layer visibility when layers are toggled
map.on('overlayadd overlayremove', (e: L.LeafletEvent) => {
  if (suppressOverlayEvents) return
  const layerName = (e as any).name
  const isVisible = e.type === 'overlayadd'

  // Map display names to internal keys
  const layerKeyMap: Record<string, string> = {
    '🟥 Red Line': 'vehicles-red',
    '🟦 Blue Line': 'vehicles-blue',
    '🟩 Green Line': 'vehicles-green',
    '🟧 Orange Line': 'vehicles-orange',
    '🚍 Silver Line': 'vehicles-silver',
    '🟪 Commuter Rail': 'vehicles-commuter',
    '🚄 Amtrak': 'vehicles-amtrak',
    '🔴 Red Line Routes': 'routes-red',
    '🔵 Blue Line Routes': 'routes-blue',
    '🟢 Green Line Routes': 'routes-green',
    '🟠 Orange Line Routes': 'routes-orange',
    '🚏 Silver Line Routes': 'routes-silver',
    '🟣 Commuter Rail Routes': 'routes-commuter'
  }

  const layerKey = layerKeyMap[layerName]
  if (layerKey) {
    layerStates[layerKey] = isVisible
    setCookie('layer-visibility', JSON.stringify(layerStates))
  }

  // Lazy-load Amtrak data when layer is enabled
  if (layerName === '🚄 Amtrak' && isVisible) {
    import('./amtrak')
      .then((mod) => mod.fetchAmtrakData(bos_url))
      .catch((e) => console.warn('Failed to load Amtrak module:', e))
  }
  // Ensure shapes data is loaded when any routes overlay is enabled
  if (isVisible && /Routes$/.test(layerName)) {
    scheduleShapesLoad()
  }
})

if (refreshRateElement) {
  refreshRateElement.addEventListener('change', (event: Event) => {
    const target = event.target as HTMLInputElement | HTMLSelectElement
    const raw = target.value.trim()
    const parsed = parseInt(raw)

    // Save selection (allow 0 for Immediate)
    setCookie('refresh-rate', raw)

    // Clear cache when refresh rate changes to force an update cycle
    vehicleDataCache = null
    lastVehicleUpdate = 0

    // Update immediate mode if SSE is active
    sseImmediateMode = isImmediateModeSelected()

    // Reset polling interval appropriately
    stopUpdateInterval()
    if (sseActive) {
      if (!sseImmediateMode && isTabVisible) {
        startUpdateInterval()
      }
      // In immediate mode, SSE onmessage will push updates directly
    } else {
      // Polling path: use at least 1s when Immediate is selected
      adaptiveRefreshRate = parsed > 0 ? parsed : getAdaptiveRefreshRate()
      if (isTabVisible) startUpdateInterval()
    }
  })
}

// Function to start/stop location watching
function toggleLocationWatch(enabled: boolean): void {
  if (enabled) {
    locationWatchID = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        const accuracy = position.coords.accuracy

        // Simulate a locationfound event
        map.fire('locationfound', {
          latlng: L.latLng(lat, lng),
          accuracy: accuracy,
          timestamp: position.timestamp
        } as L.LocationEvent)

        // Keep the map centered on the user's location when watching
        map.setView([lat, lng], Math.max(map.getZoom(), 15))
      },
      (error) => {
        console.warn('Location watch error:', error.message)
        map.fire('locationerror', { message: error.message } as L.ErrorEvent)
      },
      {
        enableHighAccuracy: true,
        maximumAge: 10000,
        timeout: 60000
      }
    )
  } else {
    if (locationWatchID !== null) {
      navigator.geolocation.clearWatch(locationWatchID)
      locationWatchID = null
    }
  }
}

// Load saved follow location setting from cookie
const savedFollowLocation = getCookie('follow-location')
const followLocationElement = document.getElementById(
  'follow-location'
) as HTMLInputElement
if (followLocationElement) {
  const defaultFollowLocation = savedFollowLocation === 'true'
  followLocationElement.checked = defaultFollowLocation
  if (defaultFollowLocation) {
    toggleLocationWatch(true)
  }
}

// Handle follow location toggle
const followLocationCheckbox = document.getElementById('follow-location')
if (followLocationCheckbox) {
  followLocationCheckbox.addEventListener('change', (event: Event) => {
    const target = event.target as HTMLInputElement
    const note = document.getElementById(
      'mode-conflict'
    ) as HTMLSpanElement | null
    if (target.checked) {
      // If user turns on follow location while tracking, stop tracking and inform
      if (trackedId()) {
        untrack(map, () => updateTrackingStatusUI())
        if (note) {
          note.textContent = 'Stopped tracking to follow your location.'
          note.style.display = 'inline'
        }
      }
      toggleLocationWatch(true)
      setCookie('follow-location', 'true')
      const group = (target.closest('.control-group') as HTMLElement) || null
      if (group) group.classList.add('follow-active')
    } else {
      toggleLocationWatch(false)
      setCookie('follow-location', 'false')
      if (note) {
        note.textContent = ''
        note.style.display = 'none'
      }
      const group = (target.closest('.control-group') as HTMLElement) || null
      if (group) group.classList.remove('follow-active')
    }
  })
}
