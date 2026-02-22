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
    speed = `<br />Speed: ${feature.properties.speed} mph`
  }
  if (feature.properties['approximate_speed']) {
    speed += '* <small>approximate</small>'
  }
  let occupancy = ''
  if (feature.properties['occupancy_status']) {
    occupancy = `<br />Occupancy: ${feature.properties['occupancy_status']}`
  }
  let eta = ''
  if (feature.properties['stop_eta']) {
    eta = `<br />ETA: ${feature.properties['stop_eta']}`
  }
  let platform_prediction = ''
  if (
    !feature.properties.stop?.toLowerCase().includes('track') &&
    feature.properties['platform_prediction']
  ) {
    platform_prediction = `<br />Platform Prediction: ${feature.properties['platform_prediction']}`
  }

  const routeAlerts = getAlertsForRoute(
    (window as any).cachedAlerts || [],
    feature.properties.route || ''
  )
  const alertsHtml =
    routeAlerts.length > 0
      ? `<br /><div class="alerts-section"><b>Service Alerts:</b>${routeAlerts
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
    : `<br /><a href="#" class="popup-link" onclick='${trackAction}; return false;'>${trackLabel}</a>`

  return `<b>${feature.properties.route}/<i>${feature.properties.headsign || feature.properties.stop}</i></b>
        <br />Stop: ${feature.properties.stop || ''}
        <br />Status: ${niceStatus(feature.properties.status || '')}
        ${eta}${speed}${occupancy}${platform_prediction}${alertsHtml}
        <br /><small>Update Time: ${update_time.toLocaleTimeString()}</small>
        ${trackLink}`
}

export function handleMarkerPopupOpen(marker: L.Marker): void {
  const feature = markerFeatureCache.get(marker)
  if (feature) {
    marker.setPopupContent(buildPopupContent(feature))
  }
}
