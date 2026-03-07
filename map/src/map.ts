import * as Sentry from '@sentry/browser'
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const isTouchDevice =
  'ontouchstart' in window || (navigator as any).maxTouchPoints > 0

if (isTouchDevice) {
  import('@petoc/leaflet-double-touch-drag-zoom')
  import('@petoc/leaflet-double-touch-drag-zoom/src/leaflet-double-touch-drag-zoom.css')
}

import { initDashboardModals } from './dashboard-modals'
import {
  createOverlayMaps,
  getLayerKeyFromDisplayName,
  updateLayersWarning,
  updateOffHoursWarning
} from './layer-control'
import {
  enableClustering,
  getShapesLayerGroupForRoute,
  isClusteringEnabled,
  layerGroups,
  shapesLayerGroups
} from './layer-groups'
import { hideMapLoadingOverlay, revealMap } from './loading-overlay'
import {
  currentMarkers,
  handleMarkerPopupOpen,
  updateMarkers
} from './marker-manager'
import { onEachFeature, pointToLayer, updateVehicleFeatures } from './markers'
import { getPopupSourceMarker } from './popup-events'
import { shouldPausePopupUpdates } from './popup-update-policy'
import { retryAsync } from './retry'
import {
  getTrackedLabel,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  hookZoom,
  isTracking as isTrackingVehicleId,
  setTrackedDisplayFromFeature,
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
    sendDefaultPii: false,
    release: __APP_RELEASE__,
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.consoleLoggingIntegration(),
      Sentry.httpClientIntegration(),
      Sentry.replayIntegration(),
      Sentry.replayCanvasIntegration()
    ],
    tracesSampleRate: 0.3,
    replaysSessionSampleRate: 0.3,
    replaysOnErrorSampleRate: 1.0,
    enableLogs: true,
    sampleRate: 0.4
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
let openPopupMarker: L.Marker | null = null
map.on('popupopen', (e) => {
  popupOpen = true
  const marker = getPopupSourceMarker(e)
  if (marker) {
    openPopupMarker = marker as L.Marker
    handleMarkerPopupOpen(openPopupMarker)
  }
})
map.on('popupclose', () => {
  popupOpen = false
  openPopupMarker = null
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

const speedBadgeClasses = [
  'border-slate-400/40',
  'bg-slate-500/20',
  'text-slate-200',
  'border-amber-400/40',
  'bg-amber-500/20',
  'text-amber-200',
  'border-emerald-400/40',
  'bg-emerald-500/20',
  'text-emerald-200',
  'border-rose-400/40',
  'bg-rose-500/20',
  'text-rose-200'
]

const speedSlowClasses = [
  'border-slate-400/40',
  'bg-slate-500/20',
  'text-slate-200'
]
const speedModerateClasses = [
  'border-amber-400/40',
  'bg-amber-500/20',
  'text-amber-200'
]
const speedFastClasses = [
  'border-emerald-400/40',
  'bg-emerald-500/20',
  'text-emerald-200'
]
const speedVeryFastClasses = [
  'border-rose-400/40',
  'bg-rose-500/20',
  'text-rose-200'
]

const setSpeedBadgeClasses = (
  speedEl: HTMLElement | null,
  speedTier: string | null
): void => {
  if (!speedEl) return
  speedEl.classList.remove(...speedBadgeClasses)
  if (speedTier === 'slow') {
    speedEl.classList.add(...speedSlowClasses)
    return
  }
  if (speedTier === 'moderate') {
    speedEl.classList.add(...speedModerateClasses)
    return
  }
  if (speedTier === 'fast') {
    speedEl.classList.add(...speedFastClasses)
    return
  }
  if (speedTier === 'very-fast') {
    speedEl.classList.add(...speedVeryFastClasses)
    return
  }
  speedEl.classList.add(...speedSlowClasses)
}

const setTrackingDisplay = (
  label: string,
  status: string | null,
  speed: string | null,
  speedTier: string | null
): void => {
  const labelEl = document.getElementById(
    'tracking-label'
  ) as HTMLSpanElement | null
  const statusEl = document.getElementById(
    'tracking-status-text'
  ) as HTMLSpanElement | null
  const speedEl = document.getElementById(
    'tracking-speed-text'
  ) as HTMLSpanElement | null

  if (labelEl) labelEl.textContent = label

  if (statusEl) {
    if (status) {
      statusEl.textContent = status
      statusEl.style.display = 'inline-flex'
    } else {
      statusEl.textContent = ''
      statusEl.style.display = 'none'
    }
  }

  if (speedEl) {
    if (speed) {
      speedEl.textContent = speed
      setSpeedBadgeClasses(speedEl, speedTier)
      speedEl.style.display = 'inline-flex'
    } else {
      speedEl.textContent = ''
      speedEl.style.display = 'none'
    }
  }
}

function updateTrackingStatusUI(): void {
  const el = document.getElementById('tracking-status')
  const trackingLabelEl = document.getElementById('tracking-label')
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
    setTrackingDisplay(
      label || 'Tracking',
      getTrackedStatus(),
      getTrackedSpeed(),
      getTrackedSpeedTier()
    )
    setLiveStatusClasses(trackingLabelEl, liveStreamingClasses)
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
    setTrackingDisplay('Off', null, null, null)
    setLiveStatusClasses(trackingLabelEl, liveOffClasses)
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
    const pausePopupUpdates = shouldPausePopupUpdates({
      popupOpen,
      isTracking: Boolean(trackedId())
    })
    if (!pausePopupUpdates) {
      updateMarkers(featuresArray)
      if (popupOpen && openPopupMarker) {
        handleMarkerPopupOpen(openPopupMarker)
      }
    }
    try {
      const markerCount = currentMarkers.size
      const CLUSTER_THRESHOLD = 20
      if (markerCount > CLUSTER_THRESHOLD && !isClusteringEnabled()) {
        suppressOverlayEvents = true
        enableClustering(map)
          .then(() => rebuildOverlayControl())
          .catch((clusterErr: unknown) => {
            Sentry.withScope((scope) => {
              scope.setContext('clustering', { markerCount })
              Sentry.captureException(clusterErr)
            })
          })
          .finally(() => {
            suppressOverlayEvents = false
          })
      }
    } catch (clusterErr) {
      Sentry.withScope((scope) => {
        scope.setContext('clustering', { markerCount: currentMarkers.size })
        Sentry.captureException(clusterErr)
      })
    }
    if (trackedId()) {
      const id = trackedId() as string
      let trackedFeature: any = null
      try {
        trackedFeature = (featuresArray || []).find(
          (f: any) => String(f.id) === String(id)
        )
      } catch {}
      setTrackedDisplayFromFeature(trackedFeature)
      const marker =
        currentMarkers.get(String(id)) ||
        (currentMarkers.get(id as unknown as number) as any)
      if (marker) {
        const latlng = marker.getLatLng()
        if (!map.getBounds().pad(-0.2).contains(latlng)) map.panTo(latlng)
        updateTrackedOverlays(map, marker, trackedFeature)
      }
      updateTrackingStatusUI()
    }
    Sentry.setContext('map_state', {
      markerCount: currentMarkers.size,
      clusteringEnabled: isClusteringEnabled(),
      isTracking: Boolean(trackedId()),
      trackedVehicleId: trackedId()
    })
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
    updateOffHoursWarning(currentMarkers.size)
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
      Sentry.setContext('sse_state', {
        mode: 'delta',
        vehicleCount: features.length,
        deltaUpdatedCount: Object.keys(data.updated ?? {}).length,
        deltaRemovedCount: (data.removed ?? []).length,
        lastUpdateMs: Date.now()
      })
      processVehicleData({ type: 'FeatureCollection', features })
    } else {
      latestFeatures = getFeaturesArray(data?.features)
      Sentry.setContext('sse_state', {
        mode: 'snapshot',
        vehicleCount: latestFeatures.length,
        lastUpdateMs: Date.now()
      })
      processVehicleData(data)
    }
  } catch (_e) {
    Sentry.withScope((scope) => {
      scope.setContext('sse_parse', {
        payloadLength: raw.length,
        payloadSnippet: raw.slice(0, 200)
      })
      Sentry.captureException(_e)
    })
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
  Sentry.addBreadcrumb({
    type: 'info',
    category: 'sse',
    message: 'SSE reconnect scheduled',
    data: { delayMs: delay },
    level: 'info'
  })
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
      Sentry.addBreadcrumb({
        type: 'navigation',
        category: 'sse',
        message: 'SSE stream connected',
        data: { url },
        level: 'info'
      })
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
      Sentry.addBreadcrumb({
        type: 'error',
        category: 'sse',
        message: 'SSE stream error — reconnecting',
        data: { backoffMs: sseBackoffMs },
        level: 'warning'
      })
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

if (sentryDsn) {
  Sentry.setTag('data_source', vehicles_url)
  Sentry.setTag('map_provider', hasMapTilerKey ? 'maptiler' : 'openstreetmap')
  Sentry.setTag(
    'connection_type',
    (navigator as any).connection?.effectiveType || 'unknown'
  )
  Sentry.setContext('app_config', {
    vehicles_url,
    bos_url,
    mapTilerEnabled: hasMapTilerKey && !slowConnection
  })
}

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
  revealMap(document.getElementById('map') as HTMLElement | null)
  const loadingOverlay = document.getElementById('map-loading-overlay')
  hideMapLoadingOverlay(loadingOverlay as HTMLElement | null)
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
    Sentry.withScope((scope) => {
      scope.setContext('cookie_parse', {
        cookieValueSnippet: savedLayerStates.slice(0, 200)
      })
      Sentry.captureException(_e)
    })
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
        .catch((e) => {
          Sentry.withScope((scope) => {
            scope.setContext('amtrak_fetch', { url: bos_url })
            Sentry.captureException(e)
          })
        })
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
  const overlayMaps = createOverlayMaps(layerGroups, shapesLayerGroups)
  overlayControl = L.control.layers({}, overlayMaps, {
    position: 'topright',
    collapsed: true
  })
  overlayControl.addTo(map)
}

rebuildOverlayControl()

updateLayersWarning(layerStates)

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

  const layerKey = getLayerKeyFromDisplayName(layerName)
  if (layerKey) {
    layerStates[layerKey] = isVisible
    setCookie('layer-visibility', JSON.stringify(layerStates))
  }

  Sentry.addBreadcrumb({
    type: 'user',
    category: 'layer',
    message: `Layer "${layerName}" ${isVisible ? 'enabled' : 'disabled'}`,
    data: { layerName, isVisible, layerKey: layerKey || undefined },
    level: 'info'
  })

  // Lazy-load Amtrak data when layer is enabled
  if (layerName === '🚄 Amtrak' && isVisible) {
    import('./amtrak')
      .then((mod) => mod.fetchAmtrakData(bos_url))
      .catch((e) => {
        console.warn('Failed to load Amtrak module:', e)
        Sentry.withScope((scope) => {
          scope.setContext('amtrak_fetch', { url: bos_url })
          Sentry.captureException(e)
        })
      })
  }
  // Ensure shapes data is loaded when any routes overlay is enabled
  if (isVisible && /Routes$/.test(layerName)) {
    scheduleShapesLoad()
  }

  updateLayersWarning(layerStates)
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

initDashboardModals(vehicles_url)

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
