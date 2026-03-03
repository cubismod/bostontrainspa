import * as L from 'leaflet'

import { getAlertsForRoute, formatAlertForPopup } from './alerts'
import { getLayerGroupForRoute } from './layer-groups'
import {
  createIconForFeature,
  isAmtrakRoute,
  onEachFeature,
  pointToLayer
} from './markers'
import { VehicleFeature } from './types'
import { niceStatus } from './utils'

export let currentMarkers: Map<string | number, L.Marker> = new Map()
const markerToLayerGroup: Map<L.Marker, L.LayerGroup> = new Map()
const markerFeatureCache: Map<L.Marker, VehicleFeature> = new Map()

export function updateMarkers(features: VehicleFeature[]): void {
  const newMarkerIds = new Set<string>()

  const vehicleFeatures = features.filter(
    (f) => f.properties['marker-symbol'] !== 'building'
  )

  for (const feature of vehicleFeatures) {
    const markerId =
      feature.id ||
      `${feature.geometry.coordinates[0]}-${feature.geometry.coordinates[1]}`
    const markerKey = String(markerId)
    newMarkerIds.add(markerKey)

    const latlng = L.latLng(
      feature.geometry.coordinates[1],
      feature.geometry.coordinates[0]
    )
    const existingMarker = currentMarkers.get(markerKey)

    if (existingMarker) {
      existingMarker.setLatLng(latlng)

      markerFeatureCache.set(existingMarker, feature)

      const newIcon = createIconForFeature(feature)
      if (newIcon) {
        existingMarker.setIcon(newIcon)
      }
    } else {
      const marker = pointToLayer(feature, latlng)
      currentMarkers.set(markerKey, marker)
      markerFeatureCache.set(marker, feature)

      if (feature.properties.route) {
        const layerGroup = getLayerGroupForRoute(feature.properties.route)
        layerGroup.addLayer(marker)
        markerToLayerGroup.set(marker, layerGroup)
      }

      onEachFeature(feature, marker)
    }
  }

  for (const [markerKey, marker] of currentMarkers.entries()) {
    if (!newMarkerIds.has(String(markerKey))) {
      const group = markerToLayerGroup.get(marker)
      if (group) {
        group.removeLayer(marker)
        markerToLayerGroup.delete(marker)
      }
      markerFeatureCache.delete(marker)
      currentMarkers.delete(markerKey)
    }
  }
}

export function buildPopupContent(feature: VehicleFeature): string {
  const update_time = new Date(feature.properties['update_time'] || Date.now())
  let speed = ''
  if (
    feature.properties['speed'] &&
    feature.properties['status'] != 'STOPPED_AT'
  ) {
    speed = `<div><span class="text-gray-500 font-medium">Speed:</span> <span class="text-gray-700">${feature.properties.speed} mph</span>${feature.properties['approximate_speed'] ? ' <span class="text-xs text-amber-600">(approximate)</span>' : ''}</div>`
  }
  let occupancy = ''
  if (feature.properties['occupancy_status']) {
    occupancy = `<div><span class="text-gray-500 font-medium">Occupancy:</span> <span class="text-gray-700">${feature.properties['occupancy_status']}</span></div>`
  }
  let eta = ''
  if (feature.properties['stop_eta']) {
    eta = `<div><span class="text-gray-500 font-medium">ETA:</span> <span class="inline-flex items-center px-2 py-0.5 rounded text-sm font-medium bg-green-100 text-green-800">${feature.properties['stop_eta']}</span></div>`
  }
  let platform_prediction = ''
  if (
    !feature.properties.stop?.toLowerCase().includes('track') &&
    feature.properties['platform_prediction']
  ) {
    platform_prediction = `<div><span class="text-gray-500 font-medium">Platform:</span> <span class="text-gray-700">${feature.properties['platform_prediction']}</span></div>`
  }

  const routeAlerts = getAlertsForRoute(
    (window as any).cachedAlerts || [],
    feature.properties.route || ''
  )
  const alertsHtml =
    routeAlerts.length > 0
      ? `<div class="mt-3 pt-2 border-t border-amber-200 bg-amber-50 rounded px-2 py-1"><span class="text-xs font-semibold text-amber-700 uppercase">Service Alerts</span>${routeAlerts
          .map((a) => formatAlertForPopup(a))
          .join('')}</div>`
      : ''
  const idStr = String(feature.id ?? '')
  const isTracking = (window as any).isTrackingVehicleId
    ? (window as any).isTrackingVehicleId(feature.id as any)
    : false
  const trackLabel = isTracking ? 'Stop tracking' : 'Track vehicle'
  const trackAction = isTracking
    ? `window.untrackVehicle()`
    : `window.trackVehicleById(${JSON.stringify(idStr)})`
  const trackLink = isAmtrakRoute(feature.properties.route)
    ? ''
    : `<div class="mt-3 pt-2 border-t border-gray-100"><a href="#" class="popup-link text-sm" onclick='${trackAction}; return false;'>${trackLabel}</a></div>`

  return `<div class="min-w-[200px]">
    <h4 class="text-lg font-bold text-gray-800 border-b pb-2 mb-2">${feature.properties.route}/<i>${feature.properties.headsign || feature.properties.stop}</i></h4>
    <div class="space-y-1 text-sm">
      <div><span class="text-gray-500 font-medium">Stop:</span> ${feature.properties.stop || ''}</div>
      <div><span class="text-gray-500 font-medium">Status:</div>
      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">${niceStatus(feature.properties.status || '')}</span></div>
      ${eta}${speed}${occupancy}${platform_prediction}
    </div>
    ${alertsHtml}
    <div class="mt-2 text-xs text-gray-400">Updated: ${update_time.toLocaleTimeString()}</div>
    ${trackLink}
  </div>`
}

export function handleMarkerPopupOpen(marker: L.Marker): void {
  const feature = markerFeatureCache.get(marker)
  if (feature) {
    marker.setPopupContent(buildPopupContent(feature))
  }
}
