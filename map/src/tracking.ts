import * as L from 'leaflet'

import {
  currentMarkers,
  detachMarkerFromCluster,
  reattachMarkerToCluster
} from './marker-manager'
import { getDisplayEta, getPredictionDetail } from './predictions'
import type { VehicleFeature } from './types'
import { niceStatus, return_colors } from './utils'

export type GetFeaturesFn = () => VehicleFeature[]

type TrackedVehicleDisplay = {
  label: string | null
  status: string | null
  eta: string | null
  predictionDetail: string | null
  speed: string | null
  speedTier: SpeedTier | null
}

export type SpeedTier = 'slow' | 'moderate' | 'fast' | 'very-fast'

export const RANDOM_TRACK_INTERVAL_MS = 10_000

let trackedVehicleId: string | null = null
let trackedVehicleLabel: string | null = null
let trackedVehicleStatus: string | null = null
let trackedVehicleEta: string | null = null
let trackedVehiclePredictionDetail: string | null = null
let trackedVehicleSpeed: string | null = null
let trackedVehicleSpeedTier: SpeedTier | null = null
let trackedHalo: L.CircleMarker | null = null
let trackedPulse: L.Marker | null = null
let trackedPulseSize: number | null = null
let overlayBoostInterval: number | null = null
let overlayBoostTimeout: number | null = null

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!m) return null
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) }
}

export function isTracking(id: string | number): boolean {
  return String(trackedVehicleId) === String(id)
}

export function getTrackedLabel(): string | null {
  return trackedVehicleLabel
}

export function getTrackedStatus(): string | null {
  return trackedVehicleStatus
}

export function getTrackedEta(): string | null {
  return trackedVehicleEta
}

export function getTrackedPredictionDetail(): string | null {
  return trackedVehiclePredictionDetail
}

export function getTrackedSpeed(): string | null {
  return trackedVehicleSpeed
}

export function getTrackedSpeedTier(): SpeedTier | null {
  return trackedVehicleSpeedTier
}

export function speedTierFromMph(speedMph: number): SpeedTier {
  if (speedMph <= 15) return 'slow'
  if (speedMph <= 30) return 'moderate'
  if (speedMph <= 50) return 'fast'
  return 'very-fast'
}

function trackedStatusLabel(status: string): string {
  if (status === 'INCOMING_AT') return 'Incoming'
  return niceStatus(status)
}

function formatTrackedStatus(status: string | undefined, stop: string): string {
  if (!status) return ''
  const label = trackedStatusLabel(status)
  return stop ? `${label} @ ${stop}` : label
}

export function isRandomTrackableTrain(feature: VehicleFeature): boolean {
  if (!feature?.id || feature.geometry?.type !== 'Point') return false
  if (feature.properties?.['marker-symbol'] === 'building') return false

  const route = feature.properties?.route || ''
  return (
    route.startsWith('Red') ||
    route.startsWith('Mattapan') ||
    route.startsWith('Blue') ||
    route.startsWith('Green') ||
    route.startsWith('Orange') ||
    route.startsWith('CR')
  )
}

export function chooseRandomTrackableTrain(
  features: VehicleFeature[],
  currentId: string | null = null,
  random: () => number = Math.random
): VehicleFeature | null {
  const candidates = features.filter(isRandomTrackableTrain)
  if (candidates.length === 0) return null

  const freshCandidates =
    candidates.length > 1 && currentId
      ? candidates.filter((feature) => String(feature.id) !== String(currentId))
      : candidates
  const index = Math.floor(random() * freshCandidates.length)
  return freshCandidates[Math.min(index, freshCandidates.length - 1)] ?? null
}

/**
 * Derives compact tracking panel fields from a vehicle feature while handling
 * partial feeds and status-specific speed suppression.
 *
 * @param feature - Vehicle feature for the currently tracked vehicle.
 * @returns Display payload or null when nothing useful can be shown.
 */
export function buildTrackedVehicleDisplay(
  feature: VehicleFeature | null
): TrackedVehicleDisplay | null {
  if (!feature) return null

  const route = feature.properties?.route || ''
  const headsign =
    feature.properties?.headsign || feature.properties?.stop || ''
  const stop = feature.properties?.stop?.trim() || ''
  const statusText = formatTrackedStatus(feature.properties?.status, stop)
  const etaText = getDisplayEta(feature)
  const predictionDetail = getPredictionDetail(feature)
  const rawSpeed = feature.properties?.speed
  const speedValue = Number(rawSpeed)
  const hasSpeed =
    Boolean(rawSpeed) &&
    feature.properties?.status !== 'STOPPED_AT' &&
    Number.isFinite(speedValue)
  const speedText = hasSpeed ? `${speedValue} mph` : ''
  const speedTier = hasSpeed ? speedTierFromMph(speedValue) : null

  const label = `${route}${headsign ? ' -> ' + headsign : ''}`.trim()

  if (!label && !statusText && !speedText) return null

  return {
    label: label || null,
    status: statusText || null,
    eta: etaText || null,
    predictionDetail: predictionDetail || null,
    speed: speedText || null,
    speedTier
  }
}

export function setTrackedDisplayFromFeature(
  feature: VehicleFeature | null
): void {
  const display = buildTrackedVehicleDisplay(feature)
  trackedVehicleLabel = display?.label || null
  trackedVehicleStatus = display?.status || null
  trackedVehicleEta = display?.eta || null
  trackedVehiclePredictionDetail = display?.predictionDetail || null
  trackedVehicleSpeed = display?.speed || null
  trackedVehicleSpeedTier = display?.speedTier || null
}

export function clearTrackingOverlays(map: L.Map): void {
  if (trackedHalo) {
    map.removeLayer(trackedHalo)
    trackedHalo = null
  }
  if (trackedPulse) {
    map.removeLayer(trackedPulse)
    trackedPulse = null
  }
  trackedPulseSize = null
}

export function untrack(map: L.Map, updateStatus: () => void): void {
  if (trackedVehicleId) reattachMarkerToCluster(trackedVehicleId)
  trackedVehicleId = null
  trackedVehicleLabel = null
  trackedVehicleStatus = null
  trackedVehicleEta = null
  trackedVehiclePredictionDetail = null
  trackedVehicleSpeed = null
  trackedVehicleSpeedTier = null
  clearTrackingOverlays(map)
  stopOverlayBoost()
  updateStatus()
}

export function trackById(
  id: string | number,
  map: L.Map,
  getFeatures: GetFeaturesFn,
  updateStatus: () => void
): void {
  trackedVehicleId = String(id)
  trackedVehicleLabel = null
  trackedVehicleStatus = null
  trackedVehicleEta = null
  trackedVehiclePredictionDetail = null
  trackedVehicleSpeed = null
  trackedVehicleSpeedTier = null
  const marker =
    currentMarkers.get(String(id)) ||
    currentMarkers.get(id as unknown as number)

  const feats = getFeatures() || []
  const feature = feats.find(
    (x: VehicleFeature) => String(x.id) === String(trackedVehicleId)
  )
  if (marker) {
    detachMarkerFromCluster(id)
    map.panTo(marker.getLatLng())
    updateTrackedOverlays(map, marker, feature ?? null)
    startOverlayBoost(() => refreshTrackedOverlays(map, getFeatures))
  }
  updateStatus()
}

export function refreshTrackedOverlays(
  map: L.Map,
  getFeatures: GetFeaturesFn
): void {
  if (!trackedVehicleId) return
  const marker =
    currentMarkers.get(String(trackedVehicleId)) ||
    currentMarkers.get(trackedVehicleId as unknown as number)
  if (!marker) return
  const feats = getFeatures() || []
  const f = feats.find(
    (x: VehicleFeature) => String(x.id) === String(trackedVehicleId)
  )
  updateTrackedOverlays(map, marker, f ?? null)
}

/**
 * Positions and styles the tracked-vehicle halo/pulse overlays so they remain
 * visually centered over custom marker icons across zoom levels.
 *
 * @param map - Active map instance.
 * @param marker - Marker currently representing the tracked vehicle.
 * @param feature - Latest feature used for route color and display metadata.
 */
export function updateTrackedOverlays(
  map: L.Map,
  marker: L.Marker,
  feature: VehicleFeature | null
): void {
  const iconObj = marker.getIcon ? (marker.getIcon() as L.Icon) : null
  const iconSize: L.Point = L.point(iconObj?.options?.iconSize || [0, 0])
  const iconAnchor: L.Point = L.point(
    iconObj?.options?.iconAnchor || [iconSize.x / 2, iconSize.y / 2]
  )
  const base = map.latLngToLayerPoint(marker.getLatLng())
  const offsetX = iconSize.x / 2 - iconAnchor.x
  const offsetY = iconSize.y / 2 - iconAnchor.y
  const centerPoint = base.add(L.point(offsetX, offsetY))
  const centerLatLng = map.layerPointToLatLng(centerPoint)

  let hexColor = '#ef4444'
  if (feature?.properties?.['marker-color']) {
    hexColor = feature.properties['marker-color']
  } else if (feature?.properties?.route) {
    try {
      hexColor = return_colors(feature.properties.route)
    } catch {}
  }
  const rgb = hexToRgb(hexColor) || { r: 239, g: 68, b: 68 }

  const zoom = map.getZoom()
  const clamp = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v))
  const haloRadius = clamp(12 + (zoom - 12) * 2, 10, 30)
  const pulseSize = Math.round(clamp(40 + (zoom - 12) * 8, 36, 120))

  if (!trackedHalo) {
    trackedHalo = L.circleMarker(centerLatLng, {
      radius: haloRadius,
      color: hexColor,
      weight: 2,
      opacity: 0.9,
      fill: false,
      dashArray: '4,4'
    }).addTo(map)
  } else {
    trackedHalo.setLatLng(centerLatLng).setRadius(haloRadius).bringToFront()
    trackedHalo.setStyle({ color: hexColor })
  }

  const pulseHtml = `<span style="--pulse-r:${rgb.r}; --pulse-g:${rgb.g}; --pulse-b:${rgb.b};"></span>`
  if (!trackedPulse) {
    const pulseIcon = L.divIcon({
      className: 'tracked-pulse',
      html: pulseHtml,
      iconSize: [pulseSize, pulseSize],
      iconAnchor: [pulseSize / 2, pulseSize / 2]
    })
    trackedPulse = L.marker(centerLatLng, {
      icon: pulseIcon,
      interactive: false,
      zIndexOffset: 2000
    }).addTo(map)
    trackedPulseSize = pulseSize
  } else {
    trackedPulse.setLatLng(centerLatLng)
    const el = trackedPulse.getElement() as HTMLElement | null
    if (el) {
      const span = el.querySelector('span') as HTMLElement | null
      if (span) {
        span.style.setProperty('--pulse-r', String(rgb.r))
        span.style.setProperty('--pulse-g', String(rgb.g))
        span.style.setProperty('--pulse-b', String(rgb.b))
      }
    }
    if (trackedPulseSize !== pulseSize) {
      const pulseIcon = L.divIcon({
        className: 'tracked-pulse',
        html: pulseHtml,
        iconSize: [pulseSize, pulseSize],
        iconAnchor: [pulseSize / 2, pulseSize / 2]
      })
      trackedPulse.setIcon(pulseIcon)
      trackedPulseSize = pulseSize
    }
  }

  try {
    setTrackedDisplayFromFeature(feature)
  } catch {}
}

/**
 * Temporarily increases overlay refresh frequency after tracking starts so
 * CSS animation and position updates appear immediately responsive.
 *
 * @param tick - Overlay refresh callback.
 */
function startOverlayBoost(tick: () => void): void {
  stopOverlayBoost()
  overlayBoostInterval = window.setInterval(() => tick(), 100)
  overlayBoostTimeout = window.setTimeout(() => stopOverlayBoost(), 1500)
}

function stopOverlayBoost(): void {
  if (overlayBoostInterval) {
    window.clearInterval(overlayBoostInterval)
    overlayBoostInterval = null
  }
  if (overlayBoostTimeout) {
    window.clearTimeout(overlayBoostTimeout)
    overlayBoostTimeout = null
  }
}

export function hookZoom(map: L.Map, getFeatures: GetFeaturesFn): void {
  const handler = () => refreshTrackedOverlays(map, getFeatures)
  map.on('zoom', handler)
  map.on('zoomend', handler)
}

export function trackedId(): string | null {
  return trackedVehicleId
}
