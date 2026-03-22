import * as L from 'leaflet'

import { getLayerGroupForRoute } from './layer-groups'
import {
  buildVehiclePopupContent,
  createIconForFeature,
  getCachedAlerts,
  onEachFeature,
  pointToLayer
} from './markers'
import { isTracking } from './tracking'
import { VehicleFeature } from './types'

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
  return buildVehiclePopupContent(
    feature,
    getCachedAlerts(),
    isTracking(String(feature.id))
  )
}

export function handleMarkerPopupOpen(marker: L.Marker): void {
  const feature = markerFeatureCache.get(marker)
  if (feature) {
    marker.setPopupContent(buildPopupContent(feature))
  }
}
