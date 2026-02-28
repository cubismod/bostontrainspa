import * as Sentry from '@sentry/browser'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const isTouchDevice =
  'ontouchstart' in window || (navigator as any).maxTouchPoints > 0

if (isTouchDevice) {
  import('@petoc/leaflet-double-touch-drag-zoom')
  import('@petoc/leaflet-double-touch-drag-zoom/src/leaflet-double-touch-drag-zoom.css')
}

import {
  enableClustering,
  getShapesLayerGroupForRoute,
  isClusteringEnabled,
  layerGroups,
  shapesLayerGroups
} from './layer-groups'
import {
  currentMarkers,
  handleMarkerPopupOpen,
  updateMarkers
} from './marker-manager'
import { onEachFeature, pointToLayer, updateVehicleFeatures } from './markers'
import { retryAsync } from './retry'
import {
  getTrackedLabel,
  hookZoom,
  isTracking as isTrackingVehicleId,
  trackById,
  trackedId,
  untrack,
  updateTrackedOverlays
} from './tracking'
import type { VehicleFeature } from './types'
import { getCookie, return_colors, setCookie } from './utils'
import { applyDelta, isDeltaResponse } from './vehicle-delta'
// Amtrak helpers are lazy-loaded when the layer is enabled

const sentryDsn = import.meta.env.VITE_SENTRY_DSN
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    release: __APP_RELEASE__,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.consoleLoggingIntegration(),
      Sentry.httpClientIntegration(),
      Sentry.replayIntegration()
    ],
    tracesSampleRate: 0.6,
    replaysSessionSampleRate: 0.6,
    enableLogs: true,
    sampleRate: 0.8
  })
}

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
  doubleTouchDragZoom: isTouchDevice,
  preferCanvas: true,
  maxZoom: 50,
  zoomControl: false
}).setView([42.36565, -71.05236], 13)

if (!isTouchDevice) {
  L.control
    .zoom({
      position: 'topleft'
    })
    .addTo(map)
}

// Track popup open state
let popupOpen = false
map.on('popupopen', (e) => {
  popupOpen = true
  const layer = (e as any).layer
  if (layer && typeof layer.getLatLng === 'function') {
    handleMarkerPopupOpen(layer)
  }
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
let latestFeatures: any[] = []
let shapesLoadInFlight: Promise<void> | null = null

const liveStreamingClasses = [
  'bg-emerald-500/20',
  'text-emerald-200',
  'border-emerald-400/40'
]
const liveConnectingClasses = [
  'bg-sky-500/20',
  'text-sky-200',
  'border-sky-400/40'
]
const liveOffClasses = [
  'bg-slate-500/20',
  'text-slate-200',
  'border-slate-400/40'
]
const liveStatusClasses = [
  ...liveStreamingClasses,
  ...liveConnectingClasses,
  ...liveOffClasses
]

const followActiveGroupClasses = [
  'rounded-md',
  'border',
  'border-emerald-400/40',
  'bg-emerald-500/10',
  'px-1.5',
  'py-1'
]
const followActiveLabelClasses = ['text-emerald-200', 'font-semibold']

const setLiveStatusClasses = (
  el: HTMLElement | null,
  stateClasses: string[]
): void => {
  if (!el) return
  el.classList.remove(...liveStatusClasses)
  el.classList.add(...stateClasses)
}

const setFollowActiveState = (
  group: HTMLElement | null,
  isActive: boolean
): void => {
  if (!group) return
  const label = group.querySelector(
    "label[for='follow-location']"
  ) as HTMLLabelElement | null
  if (isActive) {
    group.classList.add(...followActiveGroupClasses)
    label?.classList.add(...followActiveLabelClasses)
  } else {
    group.classList.remove(...followActiveGroupClasses)
    label?.classList.remove(...followActiveLabelClasses)
  }
}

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
      ?.closest('[data-control-group]') as HTMLElement) || null
  if (!el) return
  if (trackedId()) {
    const label = getTrackedLabel()
    el.textContent = label ? `Tracking: ${label}` : 'Tracking'
    setLiveStatusClasses(el, liveStreamingClasses)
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
    setFollowActiveState(followGroup, false)
  } else {
    el.textContent = 'Off'
    setLiveStatusClasses(el, liveOffClasses)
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
    setFollowActiveState(followGroup, !!fl?.checked)
  }
}

function processVehicleData(data: any): void {
  requestAnimationFrame(() => {
    if (!data) {
      console.warn('processVehicleData: data is null/undefined')
      return
    }
    const featuresArray = getFeaturesArray(data.features)
    if (featuresArray.length === 0 && data.features) {
      console.warn(
        'processVehicleData: features array empty but data.features present'
      )
      return
    }
    updateVehicleFeatures(featuresArray)
    if (!popupOpen) updateMarkers(featuresArray)
    try {
      const markerCount = currentMarkers.size
      const CLUSTER_THRESHOLD = 20
      if (markerCount > CLUSTER_THRESHOLD && !isClusteringEnabled()) {
        suppressOverlayEvents = true
        enableClustering(map)
          .then(() => rebuildOverlayControl())
          .catch(() => {})
          .finally(() => {
            suppressOverlayEvents = false
          })
      }
    } catch {}
    if (trackedId()) {
      const id = trackedId() as string
      const marker =
        currentMarkers.get(String(id)) ||
        (currentMarkers.get(id as unknown as number) as any)
      if (marker) {
        const latlng = marker.getLatLng()
        if (!map.getBounds().pad(-0.2).contains(latlng)) map.panTo(latlng)
        let trackedFeature: any = null
        try {
          trackedFeature = (data.features || []).find(
            (f: any) => String(f.id) === String(id)
          )
        } catch {}
        updateTrackedOverlays(map, marker, trackedFeature)
      }
      updateTrackingStatusUI()
    }
    if (!buildingMarkers) {
      buildingMarkers = L.geoJSON(data, {
        pointToLayer: pointToLayer as any,
        onEachFeature: onEachFeature as any,
        filter: (feature) => feature.properties['marker-symbol'] === 'building'
      }).addTo(map)
      window.buildingMarkers = buildingMarkers
    }
    if (mapLoading) {
      mapLoading = false
      hideMapLoading()
    }
    scheduleShapesLoad()
  })
}

function loadShapesOnce(): Promise<void> {
  if (baseLayerLoaded) return Promise.resolve()
  if (shapesLoadInFlight) return shapesLoadInFlight

  Object.values(shapesLayerGroups).forEach((group) => {
    group.clearLayers()
  })

  const fetchShapes = async (): Promise<void> => {
    const res = await fetch(`${vehicles_url}/shapes`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    map.eachLayer(() => {})
    L.geoJSON(data, {
      style: (feature) => {
        if (feature && feature.geometry.type === 'LineString') {
          let weight = 4
          if (
            feature.properties.route?.startsWith('CR') ||
            feature.properties.route?.startsWith('SL')
          )
            weight = 3
          if (
            parseInt(feature.properties.route || '') ==
            parseInt(feature.properties.route || '')
          )
            weight = 2
          return {
            color: return_colors(feature.properties.route || ''),
            weight
          }
        }
        return {}
      },
      onEachFeature: (feature, layer) => {
        if (feature.properties.route) {
          const shapesGroup = getShapesLayerGroupForRoute(
            feature.properties.route
          )
          shapesGroup.addLayer(layer)
        }
        onEachFeature(feature as any, layer)
      }
    })
  }

  shapesLoadInFlight = retryAsync(fetchShapes, {
    maxRetries: 3,
    baseDelayMs: 800,
    maxDelayMs: 5000,
    onRetry: (attempt, delayMs, error) => {
      console.warn(
        `Failed to load shapes data (attempt ${attempt}), retrying in ${delayMs}ms:`,
        (error as any)?.message || error
      )
    }
  })
    .then(() => {
      baseLayerLoaded = true
    })
    .catch((e: any) => {
      console.warn('Failed to load shapes data:', e?.message || e)
    })
    .finally(() => {
      shapesLoadInFlight = null
    })

  return shapesLoadInFlight
}

let shapesLoadScheduled = false
function scheduleShapesLoad(): void {
  if (baseLayerLoaded || shapesLoadScheduled || shapesLoadInFlight) return
  shapesLoadScheduled = true
  const cb = () => {
    try {
      loadShapesOnce()
    } catch (_e) {
      shapesLoadScheduled = false
    }
  }
  if ((window as any).requestIdleCallback)
    (window as any).requestIdleCallback(cb, { timeout: 3000 })
  else window.setTimeout(cb, 1200)
}

// SSE vehicle stream state
let vehicleEventSource: EventSource | null = null
let sseReconnectTimer: number | null = null
let sseBackoffMs = 1000 // start with 1s, max ~30s
// Local accumulator for delta mode: keyed by vehicle ID
let vehicleStateMap: Map<string, VehicleFeature> = new Map()

// Throttled processing: batch SSE updates to max 4 times per second
const pendingSSEQueue: string[] = []
let sseThrottleTimer: number | null = null
const SSE_THROTTLE_MS = 250
let tabHidden = false

function throttleSSEProcess(raw: string): void {
  if (tabHidden) {
    pendingSSEQueue.length = 0
    pendingSSEQueue.push(raw)
    return
  }

  pendingSSEQueue.push(raw)
  if (sseThrottleTimer === null) {
    sseThrottleTimer = window.setTimeout(() => {
      for (const data of pendingSSEQueue) {
        processSSEData(data)
      }
      pendingSSEQueue.length = 0
      sseThrottleTimer = null
    }, SSE_THROTTLE_MS)
  }
}

function handleVisibilityChange(): void {
  tabHidden = document.hidden

  if (!tabHidden && pendingSSEQueue.length > 0) {
    if (sseThrottleTimer) {
      clearTimeout(sseThrottleTimer)
    }
    const lastData = pendingSSEQueue[pendingSSEQueue.length - 1]
    pendingSSEQueue.length = 0
    processSSEData(lastData)
  }
}

function processSSEData(raw: string): void {
  if (!raw) return
  try {
    const data = JSON.parse(raw)
    if (isDeltaResponse(data)) {
      const features = applyDelta(vehicleStateMap, data)
      latestFeatures = features
      processVehicleData({ type: 'FeatureCollection', features })
    } else {
      latestFeatures = getFeaturesArray(data?.features)
      processVehicleData(data)
    }
  } catch (_e) {
    // Ignore malformed payloads
  }
}

function updateSSEStatusUI(
  state: 'streaming' | 'connecting' | 'offline'
): void {
  const el = document.getElementById('sse-status')
  if (!el) return
  if (state === 'streaming') {
    el.textContent = 'Streaming'
    setLiveStatusClasses(el, liveStreamingClasses)
  } else if (state === 'connecting') {
    el.textContent = 'Connecting\u2026'
    setLiveStatusClasses(el, liveConnectingClasses)
  } else {
    el.textContent = 'Offline'
    setLiveStatusClasses(el, liveOffClasses)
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
  if (sseThrottleTimer) {
    window.clearTimeout(sseThrottleTimer)
    sseThrottleTimer = null
  }
  pendingSSEQueue.length = 0
  vehicleStateMap.clear()
  updateSSEStatusUI('offline')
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
    const url = `${vehicles_url}/vehicles/stream?delta=true`
    vehicleEventSource = new EventSource(url)

    vehicleEventSource.onopen = () => {
      sseBackoffMs = 1000
      updateSSEStatusUI('streaming')
    }

    // Default message events
    vehicleEventSource.onmessage = (evt: MessageEvent) => {
      throttleSSEProcess(evt.data)
    }

    // Support named events commonly used by SSE backends
    vehicleEventSource.addEventListener('snapshot', (evt: MessageEvent) => {
      throttleSSEProcess((evt as MessageEvent).data)
    })
    vehicleEventSource.addEventListener('vehicles', (evt: MessageEvent) => {
      throttleSSEProcess((evt as MessageEvent).data)
    })

    vehicleEventSource.onerror = () => {
      // Drop SSE and try to reconnect
      stopVehicleSSE()
      scheduleSSEReconnect()
    }

    return true
  } catch (_e) {
    // If EventSource failed to construct, stay offline
    stopVehicleSSE()
    return false
  }
}

// Loading state management
let mapLoading = true

// Check if MapTiler key is available and use MapTiler if possible, otherwise fall back to OpenStreetMap
const effectiveType = (navigator as any).connection?.effectiveType || ''
const slowConnection = ['slow-2g', '2g', '3g'].includes(effectiveType)
const mtKey = window.__CONFIG__?.mtKey || import.meta.env.MT_KEY || ''
const hasMapTilerKey = mtKey && mtKey.trim() !== ''
let isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches
let manualDarkMode: boolean | null = null
const getEffectiveDarkMode = () => manualDarkMode ?? isDarkMode
const getCurrentStyle = () => {
  const dark = getEffectiveDarkMode()
  return dark ? 'basic-v2-dark' : 'basic-v2'
}
let mapTilerLayer: any = null

if (hasMapTilerKey && !slowConnection) {
  // Use MapTiler when key is available
  import('@maptiler/leaflet-maptilersdk')
    .then(({ MaptilerLayer }) => {
      mapTilerLayer = new MaptilerLayer({
        apiKey: mtKey,
        style: getCurrentStyle()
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
function hideMapLoading(): void {
  const loadingOverlay = document.getElementById('map-loading-overlay')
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
    const group =
      (followEl.closest('[data-control-group]') as HTMLElement) || null
    setFollowActiveState(group, false)
  }
  trackById(
    id,
    map,
    () => latestFeatures,
    () => updateTrackingStatusUI()
  )
}

window.untrackVehicle = (): void => {
  untrack(map, () => updateTrackingStatusUI())
}

const trackingStopBtn = document.getElementById(
  'tracking-stop-btn'
) as HTMLButtonElement | null
trackingStopBtn?.addEventListener('click', () => {
  untrack(map, () => updateTrackingStatusUI())
})

window.isTrackingVehicleId = (id: string | number): boolean =>
  isTrackingVehicleId(id)
;(async () => {})()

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

function checkAllLayersHidden(): boolean {
  const vehicleLayerKeys = [
    'vehicles-red',
    'vehicles-blue',
    'vehicles-green',
    'vehicles-orange',
    'vehicles-silver',
    'vehicles-commuter',
    'vehicles-amtrak'
  ]
  const anyVisible = vehicleLayerKeys.some((key) => layerStates[key] !== false)
  return !anyVisible
}

function updateLayersWarning(): void {
  let warning = document.getElementById('layers-hidden-warning')
  if (checkAllLayersHidden()) {
    if (!warning) {
      warning = document.createElement('div')
      warning.id = 'layers-hidden-warning'
      warning.className =
        'absolute left-1/2 -translate-x-1/2 z-[700] bg-amber-500/90 text-white px-4 py-2 rounded-md shadow-lg text-sm font-medium'
      warning.textContent =
        '⚠️ All vehicle layers are hidden. Open the layers control (top right) to display transit vehicles.'
      document.getElementById('map')?.appendChild(warning)
    }
  } else {
    warning?.remove()
  }
}

updateLayersWarning()

hookZoom(map, () => latestFeatures)

if (!startVehicleSSE()) {
  updateSSEStatusUI('offline')
}

document.addEventListener('visibilitychange', handleVisibilityChange)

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

  updateLayersWarning()
})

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
      const group =
        (target.closest('[data-control-group]') as HTMLElement) || null
      setFollowActiveState(group, true)
    } else {
      toggleLocationWatch(false)
      setCookie('follow-location', 'false')
      if (note) {
        note.textContent = ''
        note.style.display = 'none'
      }
      const group =
        (target.closest('[data-control-group]') as HTMLElement) || null
      setFollowActiveState(group, false)
    }
  })
}

const infoButton = document.getElementById(
  'info-button'
) as HTMLButtonElement | null
const infoModal = document.getElementById('info-modal') as HTMLElement | null
const infoBackdrop = document.getElementById(
  'info-modal-backdrop'
) as HTMLElement | null
const infoCloseButton = document.getElementById(
  'info-modal-close'
) as HTMLButtonElement | null

const setInfoModalOpen = (isOpen: boolean): void => {
  if (!infoModal || !infoBackdrop) return
  infoModal.classList.toggle('is-open', isOpen)
  infoBackdrop.classList.toggle('is-open', isOpen)
  infoModal.setAttribute('aria-hidden', (!isOpen).toString())
  infoBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  infoModal.hidden = !isOpen
  infoBackdrop.hidden = !isOpen
}

if (infoButton && infoModal && infoBackdrop && infoCloseButton) {
  infoButton.addEventListener('click', () => {
    setInfoModalOpen(!infoModal.classList.contains('is-open'))
  })
  infoCloseButton.addEventListener('click', () => setInfoModalOpen(false))
  infoBackdrop.addEventListener('click', () => setInfoModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && infoModal.classList.contains('is-open')) {
      setInfoModalOpen(false)
    }
  })
}

const toggleMapStyleButton = document.getElementById(
  'toggle-map-style'
) as HTMLButtonElement | null
if (toggleMapStyleButton) {
  let useStreets = false
  toggleMapStyleButton.addEventListener('click', async () => {
    if (!mapTilerLayer) return
    useStreets = !useStreets
    const dark = getEffectiveDarkMode()
    const newStyle = useStreets
      ? dark
        ? 'streets-v2-dark'
        : 'streets-v2'
      : dark
        ? 'basic-v2-dark'
        : 'basic-v2'
    toggleMapStyleButton.textContent = useStreets
      ? 'Switch to Basic'
      : 'Switch to Streets'

    mapTilerLayer.setStyle(newStyle)
  })
}

const toggleDarkModeButton = document.getElementById(
  'toggle-dark-mode'
) as HTMLButtonElement | null
if (toggleDarkModeButton) {
  toggleDarkModeButton.addEventListener('click', () => {
    const current = getEffectiveDarkMode()
    manualDarkMode = !current
    const dark = !current

    if (mapTilerLayer) {
      const isStreets = toggleMapStyleButton?.textContent === 'Switch to Basic'
      const newStyle = isStreets
        ? dark
          ? 'streets-v2-dark'
          : 'streets-v2'
        : dark
          ? 'basic-v2-dark'
          : 'basic-v2'
      mapTilerLayer.setStyle(newStyle)
    }
  })
}

const countsButton = document.getElementById(
  'counts-button'
) as HTMLButtonElement | null
const countsModal = document.getElementById(
  'counts-modal'
) as HTMLElement | null
const countsBackdrop = document.getElementById(
  'counts-modal-backdrop'
) as HTMLElement | null
const countsCloseButton = document.getElementById(
  'counts-modal-close'
) as HTMLButtonElement | null

const setCountsModalOpen = (isOpen: boolean): void => {
  if (!countsModal || !countsBackdrop) return
  countsModal.classList.toggle('is-open', isOpen)
  countsBackdrop.classList.toggle('is-open', isOpen)
  countsModal.setAttribute('aria-hidden', (!isOpen).toString())
  countsBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  countsModal.hidden = !isOpen
  countsBackdrop.hidden = !isOpen
}

const vehicleTypeLabels: Record<string, string> = {
  light_rail: 'Light Rail',
  heavy_rail: 'Heavy Rail',
  regional_rail: 'Regional Rail',
  bus: 'Bus'
}

const lineKeys = ['RL', 'GL', 'BL', 'OL', 'SL', 'CR']

async function fetchAndPopulateCounts(): Promise<void> {
  const tbody = document.getElementById('counts-table-body')
  if (!tbody) return

  try {
    const response = await fetch(`${vehicles_url}/vehicles/counts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    if (!data.success || !data.counts) {
      throw new Error('Invalid response')
    }

    tbody.innerHTML = ''

    for (const [type, counts] of Object.entries(
      data.counts as Record<string, Record<string, number>>
    )) {
      const label = vehicleTypeLabels[type] || type
      const row = document.createElement('tr')
      row.className = 'hover:bg-white/5'

      let cells = `<td class="py-3 pl-2 text-left text-slate-300">${label}</td>`
      for (const line of lineKeys) {
        cells += `<td class="py-3 pl-2 pr-2 text-right text-slate-200">${counts[line] || 0}</td>`
      }
      cells += `<td class="py-3 pl-2 pr-2 text-right font-semibold text-slate-200">${counts.total || 0}</td>`

      row.innerHTML = cells
      tbody.appendChild(row)
    }

    const totals = data.totals_by_line
    ;(document.getElementById('total-rl') as HTMLElement).textContent = String(
      totals.RL || 0
    )
    ;(document.getElementById('total-gl') as HTMLElement).textContent = String(
      totals.GL || 0
    )
    ;(document.getElementById('total-bl') as HTMLElement).textContent = String(
      totals.BL || 0
    )
    ;(document.getElementById('total-ol') as HTMLElement).textContent = String(
      totals.OL || 0
    )
    ;(document.getElementById('total-sl') as HTMLElement).textContent = String(
      totals.SL || 0
    )
    ;(document.getElementById('total-cr') as HTMLElement).textContent = String(
      totals.CR || 0
    )
    ;(document.getElementById('total-all') as HTMLElement).textContent = String(
      totals.total || 0
    )
  } catch (e) {
    console.error('Failed to fetch vehicle counts:', e)
    tbody.innerHTML =
      '<tr><td colspan="8" class="py-4 text-center text-red-400">Failed to load counts</td></tr>'
  }
}

if (countsButton && countsModal && countsBackdrop && countsCloseButton) {
  let countsLoaded = false
  countsButton.addEventListener('click', () => {
    const isOpening = !countsModal.classList.contains('is-open')
    setCountsModalOpen(isOpening)
    if (isOpening && !countsLoaded) {
      countsLoaded = true
      fetchAndPopulateCounts()
    }
  })
  countsCloseButton.addEventListener('click', () => setCountsModalOpen(false))
  countsBackdrop.addEventListener('click', () => setCountsModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && countsModal.classList.contains('is-open')) {
      setCountsModalOpen(false)
    }
  })
}

const alertsButton = document.getElementById(
  'alerts-button'
) as HTMLButtonElement | null
const alertsModal = document.getElementById(
  'alerts-modal'
) as HTMLElement | null
const alertsBackdrop = document.getElementById(
  'alerts-modal-backdrop'
) as HTMLElement | null
const alertsCloseButton = document.getElementById(
  'alerts-modal-close'
) as HTMLButtonElement | null

const setAlertsModalOpen = (isOpen: boolean): void => {
  if (!alertsModal || !alertsBackdrop) return
  alertsModal.classList.toggle('is-open', isOpen)
  alertsBackdrop.classList.toggle('is-open', isOpen)
  alertsModal.setAttribute('aria-hidden', (!isOpen).toString())
  alertsBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  alertsModal.hidden = !isOpen
  alertsBackdrop.hidden = !isOpen
}

async function fetchAndPopulateAlerts(): Promise<void> {
  const container = document.getElementById('alerts-list')
  if (!container) return

  try {
    const response = await fetch(`${vehicles_url}/alerts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    const alerts = Array.isArray(data) ? data : data.data
    if (!Array.isArray(alerts) || alerts.length === 0) {
      container.innerHTML =
        '<p class="text-sm text-slate-400">No active alerts</p>'
      return
    }

    container.innerHTML = ''

    for (const alert of alerts) {
      const severity = alert.attributes?.severity || 0
      let severityStyles = 'border-sky-500 bg-sky-500/10'
      let severityText = 'Info'
      if (severity >= 7) {
        severityStyles = 'border-red-500 bg-red-500/10'
        severityText = 'Severe'
      } else if (severity >= 4) {
        severityStyles = 'border-amber-500 bg-amber-500/10'
        severityText = 'Warning'
      }

      const alertEl = document.createElement('div')
      alertEl.className = `rounded-lg border p-3 ${severityStyles}`

      const updatedAt = alert.attributes?.updated_at
        ? new Date(alert.attributes.updated_at).toLocaleString('en-US', {
            timeZone: 'America/New_York',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          })
        : ''

      const header = document.createElement('div')
      header.className = 'flex items-center justify-between gap-2 mb-1'
      header.innerHTML = `
        <div class="flex flex-col gap-0.5">
          <span class="text-xs font-semibold text-slate-300">${alert.attributes?.header || 'Alert'}</span>
          ${updatedAt ? `<span class="text-[10px] text-slate-500">${updatedAt}</span>` : ''}
        </div>
        <span class="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">${severityText}</span>
      `

      const body = document.createElement('p')
      body.className = 'text-xs text-slate-400'
      body.textContent = alert.attributes?.effect || ''

      alertEl.appendChild(header)
      alertEl.appendChild(body)
      container.appendChild(alertEl)
    }
  } catch (e) {
    console.error('Failed to fetch alerts:', e)
    container.innerHTML =
      '<p class="text-sm text-red-400">Failed to load alerts</p>'
  }
}

if (alertsButton && alertsModal && alertsBackdrop && alertsCloseButton) {
  let alertsLoaded = false
  alertsButton.addEventListener('click', () => {
    const isOpening = !alertsModal.classList.contains('is-open')
    setAlertsModalOpen(isOpening)
    if (isOpening && !alertsLoaded) {
      alertsLoaded = true
      fetchAndPopulateAlerts()
    }
  })
  alertsCloseButton.addEventListener('click', () => setAlertsModalOpen(false))
  alertsBackdrop.addEventListener('click', () => setAlertsModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && alertsModal.classList.contains('is-open')) {
      setAlertsModalOpen(false)
    }
  })
}
