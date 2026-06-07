import * as L from 'leaflet'

import type { StopFeature, VehicleFeature } from './types'
import { return_colors } from './utils'

const DEFAULT_STOP_PREDICTION_RADIUS = 0.01

export function deriveStopsFromVehicleFeatures(
  features: VehicleFeature[]
): StopFeature[] {
  const stops = new Map<string, StopFeature>()

  for (const feature of features) {
    if (feature.geometry.type !== 'Point') continue
    if (feature.properties['marker-symbol'] === 'building') continue

    const name = feature.properties.stop?.trim()
    const coords = feature.properties['stop-coordinates']
    if (
      !name ||
      !Array.isArray(coords) ||
      coords.length < 2 ||
      !Number.isFinite(coords[0]) ||
      !Number.isFinite(coords[1])
    ) {
      continue
    }

    const lng = coords[0]
    const lat = coords[1]
    const baseStopId =
      feature.properties.prediction_stop_id ||
      `${name.toLowerCase()}:${lat.toFixed(5)},${lng.toFixed(5)}`

    const routeId = feature.properties.route || ''
    const id = routeId ? `${baseStopId}|${routeId}` : baseStopId
    const routeColor = return_colors(routeId)
    const tripId =
      feature.properties.trip_id ||
      feature.properties.trip ||
      feature.properties.tripId ||
      ''
    const directionId = feature.properties.direction
    const headsign = feature.properties.headsign?.trim() || ''
    const headsignKey =
      routeId && typeof directionId === 'number'
        ? getHeadsignKey(routeId, directionId)
        : ''
    const existing = stops.get(id)
    if (existing) {
      if (routeId && !existing.routeIds.includes(routeId)) {
        existing.routeIds.push(routeId)
        existing.routeIds.sort()
      }
      if (!existing.routeColors.includes(routeColor)) {
        existing.routeColors.push(routeColor)
        existing.routeColors.sort()
      }
      if (headsignKey && headsign) {
        existing.headsignsByRouteDirection[headsignKey] = headsign
      }
      if (tripId && headsign) {
        existing.headsignsByTripId[tripId] = headsign
      }
      continue
    }

    stops.set(id, {
      id,
      name,
      mbtaStopId: baseStopId,
      parentStopId: null,
      lat,
      lng,
      platformPrediction: feature.properties.platform_prediction || null,
      routeIds: routeId ? [routeId] : [],
      routeColors: [routeColor],
      headsignsByRouteDirection:
        headsignKey && headsign ? { [headsignKey]: headsign } : {},
      headsignsByTripId: tripId && headsign ? { [tripId]: headsign } : {}
    })
  }

  return [...stops.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export function getHeadsignKey(routeId: string, directionId: number): string {
  return `${routeId}:${directionId}`
}

export function populateStopsLayerGroup(
  group: L.LayerGroup,
  stops: StopFeature[],
  predictionRadius = DEFAULT_STOP_PREDICTION_RADIUS
): L.LayerGroup {
  group.clearLayers()
  for (const stop of stops) {
    const marker = L.marker([stop.lat, stop.lng], {
      icon: createStopIcon(stop),
      title: stop.name,
      riseOnHover: true,
      riseOffset: 1500
    })
    marker.bindPopup(buildStopPopup(stop, predictionRadius))
    group.addLayer(marker)
  }

  return group
}

function createStopIcon(stop: StopFeature): L.DivIcon {
  const fill = getStopMarkerFill(stop.routeColors)
  return L.divIcon({
    className: 'stop-marker-icon',
    iconSize: L.point(16, 16),
    iconAnchor: L.point(8, 8),
    popupAnchor: L.point(0, -8),
    html: `<span class="stop-marker-icon__dot" style="--stop-marker-fill: ${fill};"></span>`
  })
}

function getStopMarkerFill(colors: string[]): string {
  const uniqueColors = [...new Set(colors)].filter((color) =>
    /^#[0-9a-fA-F]{6}$/.test(color)
  )
  if (uniqueColors.length === 0) return '#111827'
  if (uniqueColors.length === 1) return uniqueColors[0]

  const step = 100 / uniqueColors.length
  const stops = uniqueColors
    .map((color, index) => {
      const start = Math.round(index * step)
      const end = Math.round((index + 1) * step)
      return `${color} ${start}% ${end}%`
    })
    .join(', ')
  return `conic-gradient(${stops})`
}

function buildStopPopup(stop: StopFeature, radius: number): string {
  const platform = stop.platformPrediction
    ? `<div class="mt-1 text-xs text-slate-700">${escapeHtml(stop.platformPrediction)}</div>`
    : ''

  return `<div class="popup-content-shell"><div class="font-semibold text-slate-950">${escapeHtml(stop.name)}</div>${platform}<div class="mt-3 border-t border-slate-200 pt-2"><a href="#" data-action="show-stop-predictions" data-stop-id="${escapeHtml(stop.id)}" data-stop-name="${escapeHtml(stop.name)}" data-lat="${stop.lat}" data-lng="${stop.lng}" data-radius="${radius}" data-route-ids="${escapeHtml(stop.routeIds.join(','))}" data-headsigns="${escapeHtml(JSON.stringify(stop.headsignsByRouteDirection))}" data-trip-headsigns="${escapeHtml(JSON.stringify(stop.headsignsByTripId))}" class="popup-link font-medium">View predictions</a></div></div>`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
