import * as L from 'leaflet'

import { getLayerGroupForRoute } from './layer-groups'
import {
  buildVehiclePopupContent,
  createIconForFeature,
  getCachedAlerts,
  getVehicleRenderState,
  onEachFeature,
  pointToLayer
} from './markers'
import { isTracking } from './tracking'
import { VehicleFeature } from './types'

export let currentMarkers: Map<string | number, L.Marker> = new Map()
const markerToLayerGroup: Map<L.Marker, L.LayerGroup> = new Map()
const markerFeatureCache: Map<L.Marker, VehicleFeature> = new Map()
const detachedMarkers: Set<L.Marker> = new Set()
let mapRef: L.Map | null = null

export function setMarkerManagerMap(map: L.Map): void {
  mapRef = map
}

export function syncMarkerLayerGroups(): void {
  for (const [marker, feature] of markerFeatureCache.entries()) {
    if (feature.properties.route) {
      markerToLayerGroup.set(
        marker,
        getLayerGroupForRoute(feature.properties.route)
      )
    }
  }
}

/**
 * Removes a marker from its cluster group and places it directly on the map
 * so it is always visible as an individual marker while being tracked.
 */
export function detachMarkerFromCluster(id: string | number): void {
  if (!mapRef) return
  const marker = currentMarkers.get(String(id))
  if (!marker || detachedMarkers.has(marker)) return
  const group = markerToLayerGroup.get(marker)
  if (!group) return
  group.removeLayer(marker)
  detachedMarkers.add(marker)
  marker.addTo(mapRef)
}

/**
 * Returns a previously detached marker to its current cluster group and
 * removes it from direct map placement.
 */
export function reattachMarkerToCluster(id: string | number): void {
  if (!mapRef) return
  const marker = currentMarkers.get(String(id))
  if (!marker || !detachedMarkers.has(marker)) return
  mapRef.removeLayer(marker)
  detachedMarkers.delete(marker)
  const feature = markerFeatureCache.get(marker)
  if (feature?.properties?.route) {
    const group = getLayerGroupForRoute(feature.properties.route)
    group.addLayer(marker)
    markerToLayerGroup.set(marker, group)
  }
}

/**
 * Reconciles rendered markers against the latest vehicle features by updating
 * existing markers in place, creating new markers for unseen vehicles, and
 * removing markers no longer present in the feed.
 *
 * @param features - Latest vehicle features from the API.
 */
export function getVehicleIdForMarker(marker: L.Marker): string | null {
  const feature = markerFeatureCache.get(marker)
  if (!feature) return null
  if (feature.id) return String(feature.id)
  if (feature.geometry?.coordinates) {
    return `${feature.geometry.coordinates[0]}-${feature.geometry.coordinates[1]}`
  }
  return null
}

export function updateMarkers(
  features: VehicleFeature[],
  skipPositionUpdateId?: string | null
): void {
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
    const renderState = getVehicleRenderState(feature, latlng)

    if (existingMarker) {
      if (markerKey !== skipPositionUpdateId) {
        existingMarker.setLatLng(renderState.latlng)
      }

      markerFeatureCache.set(existingMarker, feature)

      const newIcon = createIconForFeature(renderState.feature)
      if (newIcon) {
        existingMarker.setIcon(newIcon)
      }
      existingMarker.setOpacity(1.0)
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
      if (detachedMarkers.has(marker) && mapRef) {
        mapRef.removeLayer(marker)
        detachedMarkers.delete(marker)
      }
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

/**
 * Builds popup HTML for a vehicle marker using the latest cached alerts and
 * current tracking state.
 *
 * @param feature - Vehicle feature represented by the popup.
 * @returns Rendered popup markup.
 */
function buildPopupContent(feature: VehicleFeature): string {
  return buildVehiclePopupContent(
    feature,
    getCachedAlerts(),
    isTracking(String(feature.id))
  )
}

/**
 * Refreshes popup content when a marker popup opens so the displayed status
 * reflects current alerts and tracking state.
 *
 * @param marker - Marker whose popup is being shown.
 */
export function handleMarkerPopupOpen(marker: L.Marker): void {
  const feature = markerFeatureCache.get(marker)
  if (feature) {
    marker.setPopupContent(buildPopupContent(feature))
  }
}
