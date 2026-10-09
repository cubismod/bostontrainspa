import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  APP_THEME_PRESETS,
  DEFAULT_APP_THEME_SELECTION,
  applyAppTheme,
  getReadableForeground,
  getThemeColor,
  getThemeColors,
  getThemeLabel,
  normalizeHexColor,
  type AppThemeSelection
} from './app-theme'

const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0

if (isTouchDevice) {
  import('@petoc/leaflet-double-touch-drag-zoom')
  import('@petoc/leaflet-double-touch-drag-zoom/src/leaflet-double-touch-drag-zoom.css')
}

import { getConfig } from './config'
import { buildPrideVehicleViews, initDashboardModals } from './dashboard-modals'
import { initNearbyModal } from './nearby-modal'
import { getDomRefs } from './dom-refs'
import {
  checkAllVehicleLayersHidden,
  checkAllVehicleLayerGroupsHidden,
  createOverlayMaps,
  getLayerKeyFromDisplayName,
  getRouteLayerKeyForVehicleKey,
  getVehicleLayerKeyForRoute,
  shouldShowOffHoursWarning
} from './layer-control'
import {
  disableClustering,
  enableClustering,
  getShapesLayerGroupForRoute,
  isClusteringEnabled,
  layerGroups,
  shapesLayerGroups
} from './layer-groups'
import { createLoadingSequence } from './loading-overlay'
import { initLeafletBottomOffset } from './leaflet-offset'
import {
  getSavedClustering,
  getSavedAppTheme,
  getSavedBeta,
  getSavedColorMode,
  getSavedCustomAppThemeColor,
  getSavedMapStyle,
  getSavedVehicleIconMode,
  saveAppTheme,
  saveBeta,
  saveClustering,
  saveColorMode,
  saveCustomAppThemeColor,
  saveMapStyle,
  saveVehicleIconMode,
  type MapStylePreference
} from './map-preferences'
import {
  currentMarkers,
  getVehicleIdForMarker,
  handleMarkerPopupOpen,
  setMarkerManagerMap,
  syncMarkerLayerGroups,
  updateMarkers
} from './marker-manager'
import {
  getVehicleIconMode,
  onEachFeature,
  pointToLayer,
  setVehicleIconMode,
  updateVehicleFeatures
} from './markers'
import { initPopupActions } from './popup-actions'
import { getPopupSourceMarker } from './popup-events'
import { shouldPausePopupUpdates } from './popup-update-policy'
import { initStandalonePwaClass } from './pwa'
import { retryAsync } from './retry'
import { createVehicleSSE } from './sse'
import { initBanner } from './banner'
import {
  clearSavedTrackedVehicleId,
  findActiveSavedTrackedVehicle,
  getSavedTrackedVehicleId,
  maybeResumeSavedTracking,
  saveTrackedVehicleId
} from './tracking-cookie'
import {
  chooseRandomTrackableTrain,
  hookZoom,
  isTrackedVehiclePresent,
  RANDOM_TRACK_INTERVAL_MS,
  setTrackedDisplayFromFeature,
  trackById,
  trackedId,
  untrack,
  updateTrackedOverlays
} from './tracking'
import type { VehicleFeature } from './types'
import {
  setFollowActiveState,
  updateSSEStatusUI,
  updateTrackingStatusUI
} from './ui-state'
import {
  getUiStoreState,
  initUiStore,
  setAppThemeDisplayState,
  setBetaActive,
  setBetaToggleLabel,
  setClusteringToggleLabel,
  setDarkModeToggleLabel,
  setLayersHiddenWarningVisible,
  setMapStyleToggleLabel,
  setModeConflictText,
  setOffHoursWarningVisible,
  setCountsPrideVehicles,
  setRandomTrackingState,
  setResumeTrackingMessage,
  setVehicleIconToggleLabel
} from './ui-store'
import { closeDialog } from './dialogs'
import { getCookie, return_colors, setCookie } from './utils'
import { createResumeTrackingModalController } from './resume-tracking-modal'
// Amtrak helpers are lazy-loaded when the layer is enabled

initStandalonePwaClass()

const map = L.map('map', {
  doubleTouchDragZoom: isTouchDevice,
  preferCanvas: true,
  maxZoom: 50,
  zoomControl: false
}).setView([42.36565, -71.05236], 13)

initUiStore()

let currentAppThemeSelection = getInitialAppThemeSelection()
applyCurrentAppTheme()

setVehicleIconMode(getSavedVehicleIconMode() || 'vehicle')

setMarkerManagerMap(map)

initLeafletBottomOffset()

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
let openPopupMarkerId: string | null = null
map.on('popupopen', (e) => {
  popupOpen = true
  const marker = getPopupSourceMarker(e)
  if (marker) {
    openPopupMarker = marker as L.Marker
    openPopupMarkerId = getVehicleIdForMarker(openPopupMarker)
    handleMarkerPopupOpen(openPopupMarker)
  }
})
map.on('popupclose', () => {
  popupOpen = false
  openPopupMarker = null
  openPopupMarkerId = null
})

// Tracking overlays: keep minimal halo only (no extra panes)

const {
  vehiclesUrl: vehicles_url,
  bosUrl: bos_url,
  mtKey,
  compressionEnabled
} = getConfig()

/**
 * Normalizes vehicle collections from array or id-keyed object payloads into
 * a flat array for downstream rendering.
 *
 * @param features - Vehicle collection in snapshot or map form.
 * @returns Normalized feature array.
 */
function getFeaturesArray(
  features: VehicleFeature[] | Record<string, VehicleFeature> | null | undefined
): VehicleFeature[] {
  if (Array.isArray(features)) {
    return features
  } else if (features && typeof features === 'object') {
    return Object.values(features)
  }
  return []
}

let baseLayerLoaded: boolean = false
let buildingMarkers: L.GeoJSON | null = null
let latestFeatures: VehicleFeature[] = []
let shapesLoadInFlight: Promise<void> | null = null
let resumeTrackingPromptHandled = false
let clusteringAllowed = getSavedClustering() !== 'disabled'
let randomTrackingEnabled = false
let randomTrackingInterval: number | null = null

const modalRefs = getDomRefs()
const resumeTrackingModal = createResumeTrackingModalController({
  modal: modalRefs.resumeTrackingModal as HTMLDialogElement | null,
  messageEl: modalRefs.resumeTrackingMessage,
  continueButton: modalRefs.resumeTrackingContinue,
  cancelButton: modalRefs.resumeTrackingCancel
})

function refreshRandomTrackingState(): void {
  setRandomTrackingState(getUiStoreState(), randomTrackingEnabled)

  const randomButton = getDomRefs().toggleRandomTracking
  if (!randomButton) return

  const label = randomTrackingEnabled ? 'Random On' : 'Random'
  randomButton.dataset.randomTrackingActive = randomTrackingEnabled
    ? 'true'
    : 'false'
  randomButton.setAttribute('aria-pressed', randomTrackingEnabled.toString())
  randomButton.setAttribute('aria-label', label)
  randomButton.title = label
}

function startTracking(id: string, persist = true): void {
  const feature = latestFeatures.find(
    (candidate) => String(candidate.id) === String(id)
  )
  ensureVehicleLayerVisibleForFeature(feature ?? null)
  trackById(
    id,
    map,
    () => latestFeatures,
    () => updateTrackingStatusUI()
  )
  if (persist) {
    saveTrackedVehicleId(id)
  } else {
    clearSavedTrackedVehicleId()
  }
}

function stopTracking(): void {
  disableRandomTracking(false)
  untrack(map, () => updateTrackingStatusUI())
  clearSavedTrackedVehicleId()
}

function selectRandomTrackedTrain(): boolean {
  const feature = chooseRandomTrackableTrain(latestFeatures, trackedId())
  if (!feature?.id) return false
  startTracking(String(feature.id), false)
  setModeConflictText(getUiStoreState(), '')
  return true
}

function enableRandomTracking(): void {
  if (randomTrackingEnabled) return
  const refs = getDomRefs()
  const followEl = refs.followLocation
  if (getUiStoreState().followLocationActive) {
    toggleLocationWatch(false)
    setCookie('follow-location', 'false')
    const group =
      (followEl?.closest('[data-control-group]') as HTMLElement) || null
    setFollowActiveState(group, false)
  }

  randomTrackingEnabled = true
  refreshRandomTrackingState()
  clearSavedTrackedVehicleId()
  if (!selectRandomTrackedTrain()) {
    setModeConflictText(
      getUiStoreState(),
      'Random mode is waiting for an active train.'
    )
  }
  randomTrackingInterval = window.setInterval(
    () => selectRandomTrackedTrain(),
    RANDOM_TRACK_INTERVAL_MS
  )
}

function ensureVehicleLayerVisibleForFeature(
  feature: VehicleFeature | null
): void {
  const route = feature?.properties?.route
  if (!route) return

  const layerKey = getVehicleLayerKeyForRoute(route)
  const groupKey = layerKey.replace(/^vehicles-/, '')
  const group = layerGroups[groupKey]
  if (!group) return

  if (!map.hasLayer(group)) {
    group.addTo(map)
  }
  const shapesGroup =
    shapesLayerGroups[groupKey as keyof typeof shapesLayerGroups]
  if (shapesGroup && !map.hasLayer(shapesGroup)) {
    shapesGroup.addTo(map)
  }
  const routeLayerKey = getRouteLayerKeyForVehicleKey(layerKey)
  if (
    layerStates[layerKey] !== true ||
    (routeLayerKey && layerStates[routeLayerKey] !== true)
  ) {
    layerStates[layerKey] = true
    if (routeLayerKey) layerStates[routeLayerKey] = true
    setCookie('layer-visibility', JSON.stringify(layerStates))
  }
  setLayersHiddenWarningVisible(getUiStoreState(), false)
}

function disableRandomTracking(untrackCurrent: boolean): void {
  if (randomTrackingInterval !== null) {
    window.clearInterval(randomTrackingInterval)
    randomTrackingInterval = null
  }
  if (!randomTrackingEnabled) return

  randomTrackingEnabled = false
  refreshRandomTrackingState()
  if (getUiStoreState().modeConflictText.includes('Random mode')) {
    setModeConflictText(getUiStoreState(), '')
  }
  if (untrackCurrent && trackedId()) {
    untrack(map, () => updateTrackingStatusUI())
    clearSavedTrackedVehicleId()
  }
}

function startManualTracking(id: string): void {
  disableRandomTracking(false)
  const refs = getDomRefs()
  const followEl = refs.followLocation
  if (getUiStoreState().followLocationActive) {
    toggleLocationWatch(false)
    setCookie('follow-location', 'false')
    const note = refs.modeConflict
    if (note) {
      setModeConflictText(
        getUiStoreState(),
        'Disabled Follow location while tracking a vehicle.'
      )
    }
    const group =
      (followEl?.closest('[data-control-group]') as HTMLElement) || null
    setFollowActiveState(group, false)
  }
  startTracking(id)
}

function navigateToVehicle(id: string): void {
  const feature = latestFeatures.find(
    (candidate) => String(candidate.id) === String(id)
  )
  ensureVehicleLayerVisibleForFeature(feature ?? null)

  const marker =
    currentMarkers.get(String(id)) ||
    currentMarkers.get(id as unknown as number)
  if (!marker) return

  map.setView(marker.getLatLng(), Math.max(map.getZoom(), 16))
  marker.openPopup()
}

function getClusteringToggleLabel(): string {
  return clusteringAllowed ? 'Disable Clustering' : 'Enable Clustering'
}

function refreshClusteringLabel(): void {
  setClusteringToggleLabel(getUiStoreState(), getClusteringToggleLabel())
}

function getInitialAppThemeSelection(): AppThemeSelection {
  const savedTheme = getSavedAppTheme()
  if (savedTheme?.mode === 'preset') {
    return { mode: 'preset', preset: savedTheme.preset }
  }

  if (savedTheme?.mode === 'custom') {
    const savedCustomColor = getSavedCustomAppThemeColor()
    if (savedCustomColor) {
      return { mode: 'custom', color: savedCustomColor }
    }
  }

  return DEFAULT_APP_THEME_SELECTION
}

function applyCurrentAppTheme(customError = ''): void {
  const activeColor = getThemeColor(currentAppThemeSelection)
  const activeColors = getThemeColors(currentAppThemeSelection)
  const customColor =
    currentAppThemeSelection.mode === 'custom'
      ? activeColor
      : getSavedCustomAppThemeColor() || activeColor

  applyAppTheme(currentAppThemeSelection)
  setAppThemeDisplayState(getUiStoreState(), {
    selectedValue:
      currentAppThemeSelection.mode === 'custom'
        ? 'custom'
        : `preset:${currentAppThemeSelection.preset}`,
    activeLabel: getThemeLabel(currentAppThemeSelection),
    activeColor,
    activeColors,
    activeForeground: getReadableForeground(activeColor),
    customColor,
    customError
  })
}

function selectPresetAppTheme(
  preset: AppThemeSelection & { mode: 'preset' }
): void {
  currentAppThemeSelection = preset
  saveAppTheme(preset)
  applyCurrentAppTheme()
}

function selectCustomAppTheme(color: string): void {
  const normalized = normalizeHexColor(color)
  if (!normalized) {
    applyCurrentAppTheme('Enter a valid hex color, like #7B388C.')
    return
  }

  currentAppThemeSelection = { mode: 'custom', color: normalized }
  saveCustomAppThemeColor(normalized)
  saveAppTheme({ mode: 'custom' })
  applyCurrentAppTheme()
}

function initAppThemeControls(): void {
  const refs = getDomRefs()

  refs.themeModal?.addEventListener('change', (event) => {
    const input = event.target
    if (
      !(input instanceof HTMLInputElement) ||
      input.name !== 'app-theme-preset'
    ) {
      return
    }

    const preset = APP_THEME_PRESETS.find(
      (themePreset) => themePreset.key === input.value
    )
    if (!preset) return
    selectPresetAppTheme({ mode: 'preset', preset: preset.key })
  })

  refs.themeCustomColor?.addEventListener('input', () => {
    setAppThemeDisplayState(getUiStoreState(), {
      ...getUiStoreState().appTheme,
      customColor: refs.themeCustomColor?.value || '',
      customError: ''
    })
  })

  refs.themeCustomApply?.addEventListener('click', () => {
    selectCustomAppTheme(refs.themeCustomColor?.value || '')
  })
}

function disableMapClustering(): void {
  suppressOverlayEvents = true
  try {
    disableClustering(map)
    syncMarkerLayerGroups()
    rebuildOverlayControl()
  } finally {
    suppressOverlayEvents = false
  }
  setLayersHiddenWarningVisible(
    getUiStoreState(),
    !trackedId() && checkAllVehicleLayerGroupsHidden(map, layerGroups)
  )
}

function maybeEnableMapClustering(): void {
  const CLUSTER_THRESHOLD = 20
  const markerCount = currentMarkers.size
  if (
    !clusteringAllowed ||
    markerCount <= CLUSTER_THRESHOLD ||
    isClusteringEnabled()
  ) {
    return
  }

  suppressOverlayEvents = true
  enableClustering(map)
    .then(() => {
      syncMarkerLayerGroups()
      rebuildOverlayControl()
    })
    .catch((clusterErr: unknown) => {
      console.warn('Failed to enable marker clustering:', clusterErr)
    })
    .finally(() => {
      suppressOverlayEvents = false
    })
}

/**
 * Applies one vehicle payload frame to map and UI state, including marker
 * reconciliation, clustering transitions, tracking overlays, warnings, and
 * deferred shape loading.
 *
 * @param data - Normalized SSE payload or null when unavailable.
 */
function processVehicleData(
  data: {
    type?: string
    features?: VehicleFeature[] | Record<string, VehicleFeature>
  } | null
): void {
  requestAnimationFrame(async () => {
    if (!data) {
      console.warn('processVehicleData: data is null/undefined')
      return
    }
    loadingSequence.vehiclesLoaded()
    let featuresArray = getFeaturesArray(data.features)
    if (featuresArray.length === 0 && data.features) {
      console.warn(
        'processVehicleData: features array empty but data.features present'
      )
      return
    }
    const staleCutoff = Date.now() - 20 * 60 * 1000
    const commuterCutoff = Date.now() - 60 * 60 * 1000
    featuresArray = featuresArray.filter((feature) => {
      const updateTime = feature.properties.update_time
      if (!updateTime) return true
      const parsed = new Date(updateTime).getTime()
      if (isNaN(parsed)) return true
      const isCommuterRail = feature.properties.route?.startsWith('CR')
      return parsed >= (isCommuterRail ? commuterCutoff : staleCutoff)
    })
    updateVehicleFeatures(featuresArray)
    latestFeatures = featuresArray
    setCountsPrideVehicles(
      getUiStoreState(),
      buildPrideVehicleViews(featuresArray)
    )

    if (!resumeTrackingPromptHandled) {
      const savedTrackedVehicleId = getSavedTrackedVehicleId()
      const activeSavedVehicle = savedTrackedVehicleId
        ? findActiveSavedTrackedVehicle(savedTrackedVehicleId, featuresArray)
        : null
      if (activeSavedVehicle && checkAllVehicleLayersHidden(layerStates)) {
        ensureVehicleLayerVisibleForFeature(activeSavedVehicle)
      }
      const handled = await maybeResumeSavedTracking({
        savedVehicleId: savedTrackedVehicleId,
        features: featuresArray,
        isTrackingActive: Boolean(trackedId()),
        confirmContinue: async (message) => {
          setResumeTrackingMessage(getUiStoreState(), message)
          return await resumeTrackingModal.prompt(message)
        },
        onResume: (id) => {
          startTracking(id)
        },
        onDecline: () => {
          clearSavedTrackedVehicleId()
        }
      })

      if (handled || !savedTrackedVehicleId) {
        resumeTrackingPromptHandled = true
      }
    }

    updateMarkers(featuresArray, popupOpen ? openPopupMarkerId : null)

    const pausePopupUpdates = shouldPausePopupUpdates({
      popupOpen,
      isTracking: Boolean(trackedId())
    })
    if (!pausePopupUpdates && popupOpen && openPopupMarker) {
      handleMarkerPopupOpen(openPopupMarker)
    }
    try {
      maybeEnableMapClustering()
    } catch (clusterErr) {
      console.warn('Failed to enable marker clustering:', clusterErr)
    }
    if (
      randomTrackingEnabled &&
      (!trackedId() || !isTrackedVehiclePresent(featuresArray, trackedId()))
    ) {
      selectRandomTrackedTrain()
    }
    if (trackedId()) {
      const id = trackedId() as string
      let trackedFeature: VehicleFeature | null = null
      try {
        trackedFeature =
          (featuresArray || []).find(
            (f: VehicleFeature) => String(f.id) === String(id)
          ) ?? null
      } catch (_e) {
        // find tracked feature failed
      }
      if (!trackedFeature && !randomTrackingEnabled) {
        stopTracking()
      } else {
        setTrackedDisplayFromFeature(trackedFeature)
        const marker =
          currentMarkers.get(String(id)) ||
          currentMarkers.get(id as unknown as number)
        if (marker) {
          const latlng = marker.getLatLng()
          if (!map.getBounds().pad(-0.2).contains(latlng)) map.panTo(latlng)
          updateTrackedOverlays(map, marker, trackedFeature)
        }
        updateTrackingStatusUI()
      }
    }
    if (!buildingMarkers) {
      buildingMarkers = L.geoJSON(data as unknown as GeoJSON.GeoJsonObject, {
        pointToLayer:
          pointToLayer as unknown as L.GeoJSONOptions['pointToLayer'],
        onEachFeature:
          onEachFeature as unknown as L.GeoJSONOptions['onEachFeature'],
        filter: (feature) => feature.properties['marker-symbol'] === 'building'
      }).addTo(map)
    }
    if (mapLoading) {
      mapLoading = false
      hideMapLoading()
    }
    setOffHoursWarningVisible(
      getUiStoreState(),
      shouldShowOffHoursWarning(currentMarkers.size)
    )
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
        onEachFeature(feature as VehicleFeature, layer)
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
        error instanceof Error ? error.message : String(error)
      )
    }
  })
    .then(() => {
      baseLayerLoaded = true
    })
    .catch((e: unknown) => {
      console.warn(
        'Failed to load shapes data:',
        e instanceof Error ? e.message : String(e)
      )
    })
    .finally(() => {
      shapesLoadInFlight = null
    })

  return shapesLoadInFlight
}

let shapesLoadScheduled = false
/**
 * Defers expensive shape loading until idle time (or timeout fallback) while
 * ensures only one scheduled load attempt exists at a time.
 */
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
  if (typeof window.requestIdleCallback === 'function')
    window.requestIdleCallback(cb, { timeout: 3000 })
  else window.setTimeout(cb, 1200)
}

const compressParam = compressionEnabled ? '?compress=true' : ''
const sse = createVehicleSSE(
  `${vehicles_url}/vehicles/stream${compressParam}`,
  {
    onData: processVehicleData,
    onStatusChange: updateSSEStatusUI,
    getFeaturesArray,
    setLatestFeatures: (features) => {
      latestFeatures = features
    }
  }
)

// Loading overlay sequence: "Loading map" until tiles land, then
// "Finding trains" until the first vehicle payload (or 30s fallback).
const loadingSequence = createLoadingSequence({
  mapEl: getDomRefs().mapEl,
  overlay: getDomRefs().mapLoadingOverlay,
  state: getUiStoreState()
})

// Loading state management
let mapLoading = true

// Check if MapTiler key is available and use MapTiler if possible, otherwise fall back to OpenStreetMap
const connection =
  'connection' in navigator
    ? (navigator as Navigator & { connection?: { effectiveType?: string } })
        .connection
    : undefined
const effectiveType = connection?.effectiveType || ''
const slowConnection = ['slow-2g', '2g', '3g'].includes(effectiveType)
const hasMapTilerKey = mtKey && mtKey.trim() !== ''
const canUseMapTiler = hasMapTilerKey && !slowConnection

let isDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches
const savedColorMode = getSavedColorMode()
let manualDarkMode: boolean | null =
  savedColorMode === 'dark' ? true : savedColorMode === 'light' ? false : null
const getEffectiveDarkMode = () => manualDarkMode ?? isDarkMode
const savedMapStyle = getSavedMapStyle()
let selectedMapStyle: MapStylePreference =
  savedMapStyle || (canUseMapTiler ? 'basic' : 'openstreetmap')
let useStreets = selectedMapStyle === 'streets'
const getCurrentStyle = () => {
  if (selectedMapStyle === 'hybrid') return 'hybrid-v4'
  if (selectedMapStyle === 'outdoor') return 'outdoor-v4'
  const dark = getEffectiveDarkMode()
  if (useStreets) {
    return dark ? 'streets-v2-dark' : 'streets-v2'
  }
  return dark ? 'basic-v2-dark' : 'basic-v2'
}
type MapTilerBaseLayer = L.Layer & { setStyle: (style: string) => void }

const OPENSTREETMAP_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const OPENSTREETMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

let mapTilerLayer: MapTilerBaseLayer | null = null
let mapTilerLayerPromise: Promise<MapTilerBaseLayer | null> | null = null
let openStreetMapLayer: L.TileLayer | null = null

function createOpenStreetMapLayer(): L.TileLayer {
  const raster = L.tileLayer(OPENSTREETMAP_TILE_URL, {
    attribution: OPENSTREETMAP_ATTRIBUTION
  })
  raster.on('load', hideMapLoading)
  return raster
}

function showOpenStreetMapLayer(): void {
  if (mapTilerLayer && map.hasLayer(mapTilerLayer)) {
    map.removeLayer(mapTilerLayer)
  }
  if (!openStreetMapLayer) {
    openStreetMapLayer = createOpenStreetMapLayer()
  }
  if (!map.hasLayer(openStreetMapLayer)) {
    openStreetMapLayer.addTo(map)
  }
}

async function ensureMapTilerLayer(): Promise<MapTilerBaseLayer | null> {
  if (!canUseMapTiler) return null
  if (mapTilerLayer) return mapTilerLayer
  if (!mapTilerLayerPromise) {
    mapTilerLayerPromise = import('@maptiler/leaflet-maptilersdk')
      .then(({ MaptilerLayer }) => {
        mapTilerLayer = new MaptilerLayer({
          apiKey: mtKey,
          style: getCurrentStyle()
        })
        // Fallback hide if tiles don't trigger load quickly
        setTimeout(() => hideMapLoading(), 800)
        return mapTilerLayer
      })
      .catch(() => null)
  }
  return mapTilerLayerPromise
}

function updateMapStyleControls(): void {
  const refs = getDomRefs()
  const nextLabel = useStreets ? 'Switch to Basic' : 'Switch to Streets'
  setMapStyleToggleLabel(getUiStoreState(), nextLabel)
  refs.toggleMapStyle?.setAttribute(
    'aria-pressed',
    String(selectedMapStyle !== 'openstreetmap')
  )
  refs.useOpenStreetMap?.setAttribute(
    'aria-pressed',
    String(selectedMapStyle === 'openstreetmap')
  )
  refs.useHybrid?.setAttribute(
    'aria-pressed',
    String(selectedMapStyle === 'hybrid')
  )
  refs.useOutdoor?.setAttribute(
    'aria-pressed',
    String(selectedMapStyle === 'outdoor')
  )
}

async function applyBaseMapStyle(
  style: MapStylePreference,
  persist = true
): Promise<void> {
  selectedMapStyle = style
  useStreets = style === 'streets'
  updateMapStyleControls()
  if (persist) {
    saveMapStyle(style)
  }

  if (style === 'openstreetmap') {
    showOpenStreetMapLayer()
    return
  }

  const nextMapTilerLayer = await ensureMapTilerLayer()
  if (selectedMapStyle !== style) return
  if (!nextMapTilerLayer) {
    showOpenStreetMapLayer()
    return
  }

  if (!map.hasLayer(nextMapTilerLayer)) {
    nextMapTilerLayer.addTo(map)
  }
  nextMapTilerLayer.setStyle(getCurrentStyle())
  if (openStreetMapLayer && map.hasLayer(openStreetMapLayer)) {
    map.removeLayer(openStreetMapLayer)
  }
}

void applyBaseMapStyle(selectedMapStyle, false)

// Loading overlay functions
function hideMapLoading(): void {
  loadingSequence.tilesLoaded()
}

// Event-delegated popup actions (replaces window globals)
initPopupActions(document.getElementById('map')!, {
  moveToStop: (lat, lng) =>
    map.setView([lat, lng], Math.max(map.getZoom(), 16)),
  trackVehicle: (id) => startManualTracking(id),
  untrackVehicle: () => {
    stopTracking()
  }
})

document.getElementById('counts-modal')?.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest(
    '[data-pride-vehicle-id]'
  ) as HTMLElement | null
  const id = button?.dataset.prideVehicleId
  if (!id) return

  event.preventDefault()
  closeDialog('countsOpen')
  navigateToVehicle(id)
})

const trackingStopBtn = getDomRefs().trackingStopBtn
trackingStopBtn?.addEventListener('click', () => {
  stopTracking()
})

const randomTrackingButton = getDomRefs().toggleRandomTracking
if (randomTrackingButton) {
  refreshRandomTrackingState()
  randomTrackingButton.addEventListener('click', () => {
    const popover = randomTrackingButton.closest(
      '[popover]'
    ) as HTMLElement | null
    popover?.hidePopover?.()

    if (randomTrackingEnabled) {
      disableRandomTracking(true)
    } else {
      enableRandomTracking()
    }
  })
}

// Variables to store the user location circle and watch state
let userLocationCircle: L.Circle | null = null
let locationWatchID: number | null = null

// Handle successful geolocation
map.on('locationfound', (e: L.LocationEvent) => {
  // Remove existing location circle if it exists
  if (userLocationCircle) {
    map.removeLayer(userLocationCircle)
  }

  const isFollowingLocation = getUiStoreState().followLocationActive
  const locationColor = isFollowingLocation ? '#10b981' : '#4285f4'

  // Create a circle representing the user's location with accuracy radius
  userLocationCircle = L.circle(e.latlng, {
    radius: e.accuracy,
    color: locationColor,
    fillColor: locationColor,
    fillOpacity: isFollowingLocation ? 0.28 : 0.2,
    weight: isFollowingLocation ? 3 : 2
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
// Each entry toggles both vehicles and route shapes together.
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
          console.warn('Failed to load Amtrak data:', e)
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
  const vehicleLayerKey = `vehicles-${key}`
  // Shapes follow their vehicle layer visibility
  if (layerStates[vehicleLayerKey] !== false) {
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
  const toggle = overlayControl
    .getContainer()
    ?.querySelector('.leaflet-control-layers-toggle')
  toggle?.setAttribute('aria-label', 'Transit layers')
  toggle?.setAttribute('title', 'Transit layers')
}

rebuildOverlayControl()

setLayersHiddenWarningVisible(
  getUiStoreState(),
  !getSavedTrackedVehicleId() &&
    checkAllVehicleLayerGroupsHidden(map, layerGroups)
)

hookZoom(map, () => latestFeatures)

if (!sse.start()) {
  updateSSEStatusUI('offline')
  loadingSequence.vehiclesLoaded()
}

document.addEventListener('visibilitychange', sse.handleVisibilityChange)

// Save layer visibility when layers are toggled
map.on('overlayadd overlayremove', (e: L.LeafletEvent) => {
  if (suppressOverlayEvents) return
  const layerName = (e as L.LayersControlEvent).name
  const isVisible = e.type === 'overlayadd'

  const layerKey = getLayerKeyFromDisplayName(layerName)
  if (layerKey) {
    layerStates[layerKey] = isVisible
    const routeLayerKey = getRouteLayerKeyForVehicleKey(layerKey)
    if (routeLayerKey) {
      layerStates[routeLayerKey] = isVisible
      const groupKey = layerKey.replace(/^vehicles-/, '')
      const shapesGroup =
        shapesLayerGroups[groupKey as keyof typeof shapesLayerGroups]
      if (shapesGroup) {
        if (isVisible) {
          if (!map.hasLayer(shapesGroup)) shapesGroup.addTo(map)
        } else {
          if (map.hasLayer(shapesGroup)) map.removeLayer(shapesGroup)
        }
      }
    }
    setCookie('layer-visibility', JSON.stringify(layerStates))
  }

  // Lazy-load Amtrak data when layer is enabled
  if (layerName === '🚄 Amtrak' && isVisible) {
    import('./amtrak')
      .then((mod) => mod.fetchAmtrakData(bos_url))
      .catch((e) => {
        console.warn('Failed to load Amtrak module:', e)
      })
  }
  // Ensure shapes data is loaded when any combined vehicle+shapes overlay is enabled
  if (isVisible && layerKey && getRouteLayerKeyForVehicleKey(layerKey)) {
    scheduleShapesLoad()
  }

  setLayersHiddenWarningVisible(
    getUiStoreState(),
    !trackedId() && checkAllVehicleLayerGroupsHidden(map, layerGroups)
  )
})

/**
 * Starts or stops high-accuracy geolocation watch mode and forwards updates
 * into existing Leaflet `locationfound`/`locationerror` event flows.
 *
 * @param enabled - Whether continuous location following should be active.
 */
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
const followLocationElement = getDomRefs().followLocation
if (followLocationElement) {
  const defaultFollowLocation = savedFollowLocation === 'true'
  const group =
    (followLocationElement.closest('[data-control-group]') as HTMLElement) ||
    null
  setFollowActiveState(group, defaultFollowLocation)
  if (defaultFollowLocation) {
    toggleLocationWatch(true)
  }
}

// Handle follow location toggle
const followLocationButton = getDomRefs().followLocation
if (followLocationButton) {
  followLocationButton.addEventListener('click', (event: Event) => {
    const target = event.currentTarget as HTMLButtonElement
    const note = getDomRefs().modeConflict
    const nextActive = !getUiStoreState().followLocationActive
    if (nextActive) {
      // If user turns on follow location while tracking, stop tracking and inform
      if (trackedId()) {
        stopTracking()
        if (note)
          setModeConflictText(
            getUiStoreState(),
            'Stopped tracking to follow your location.'
          )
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
        setModeConflictText(getUiStoreState(), '')
      }
      const group =
        (target.closest('[data-control-group]') as HTMLElement) || null
      setFollowActiveState(group, false)
    }
  })
}

initDashboardModals(vehicles_url)
initBanner()
initNearbyModal(
  map,
  () => latestFeatures,
  (id) => startManualTracking(id)
)
initAppThemeControls()

const toggleMapStyleButton = getDomRefs().toggleMapStyle
if (toggleMapStyleButton) {
  updateMapStyleControls()
  toggleMapStyleButton.addEventListener('click', async () => {
    await applyBaseMapStyle(useStreets ? 'basic' : 'streets')
  })
}

const useOpenStreetMapButton = getDomRefs().useOpenStreetMap
if (useOpenStreetMapButton) {
  updateMapStyleControls()
  useOpenStreetMapButton.addEventListener('click', async () => {
    await applyBaseMapStyle('openstreetmap')
  })
}

const useHybridButton = getDomRefs().useHybrid
if (useHybridButton) {
  updateMapStyleControls()
  useHybridButton.addEventListener('click', async () => {
    await applyBaseMapStyle('hybrid')
  })
}

const useOutdoorButton = getDomRefs().useOutdoor
if (useOutdoorButton) {
  updateMapStyleControls()
  useOutdoorButton.addEventListener('click', async () => {
    await applyBaseMapStyle('outdoor')
  })
}

const toggleDarkModeButton = getDomRefs().toggleDarkMode
if (toggleDarkModeButton) {
  setDarkModeToggleLabel(getUiStoreState(), 'Toggle Dark Mode')
  toggleDarkModeButton.addEventListener('click', () => {
    const current = getEffectiveDarkMode()
    manualDarkMode = !current
    const dark = !current
    saveColorMode(dark ? 'dark' : 'light')

    if (mapTilerLayer) {
      if (selectedMapStyle === 'hybrid') {
        mapTilerLayer.setStyle('hybrid-v4')
      } else if (selectedMapStyle === 'outdoor') {
        mapTilerLayer.setStyle('outdoor-v4')
      } else {
        const newStyle =
          selectedMapStyle === 'streets'
            ? dark
              ? 'streets-v2-dark'
              : 'streets-v2'
            : dark
              ? 'basic-v2-dark'
              : 'basic-v2'
        mapTilerLayer.setStyle(newStyle)
      }
    }
    setDarkModeToggleLabel(getUiStoreState(), 'Toggle Dark Mode')
  })
}

const toggleVehicleIconsButton = getDomRefs().toggleVehicleIcons
if (toggleVehicleIconsButton) {
  const getVehicleIconToggleLabel = () =>
    getVehicleIconMode() === 'vehicle'
      ? 'Use Direction Triangles'
      : 'Use Vehicle Icons'

  setVehicleIconToggleLabel(getUiStoreState(), getVehicleIconToggleLabel())
  toggleVehicleIconsButton.addEventListener('click', () => {
    const nextMode = getVehicleIconMode() === 'vehicle' ? 'triangle' : 'vehicle'
    setVehicleIconMode(nextMode)
    saveVehicleIconMode(nextMode)
    setVehicleIconToggleLabel(getUiStoreState(), getVehicleIconToggleLabel())
    updateMarkers(latestFeatures)
  })
}

const toggleClusteringButton = getDomRefs().toggleClustering
if (toggleClusteringButton) {
  refreshClusteringLabel()
  toggleClusteringButton.addEventListener('click', () => {
    clusteringAllowed = !clusteringAllowed
    saveClustering(clusteringAllowed ? 'enabled' : 'disabled')
    refreshClusteringLabel()

    if (clusteringAllowed) {
      maybeEnableMapClustering()
    } else {
      disableMapClustering()
    }
  })
}

const toggleBetaButton = getDomRefs().toggleBeta
if (toggleBetaButton) {
  const initialBetaActive = getSavedBeta() === 'true'
  const betaLabel = (active: boolean) =>
    active ? 'Disable Beta' : 'Enable Beta'
  setBetaActive(getUiStoreState(), initialBetaActive)
  setBetaToggleLabel(getUiStoreState(), betaLabel(initialBetaActive))
  toggleBetaButton.addEventListener('click', () => {
    const next = getSavedBeta() !== 'true'
    saveBeta(next)
    setBetaActive(getUiStoreState(), next)
    setBetaToggleLabel(getUiStoreState(), betaLabel(next))
    if (
      window.confirm(
        next
          ? 'Reload to switch to the development endpoint?'
          : 'Reload to switch back to the live endpoint?'
      )
    ) {
      location.reload()
    }
  })
}
