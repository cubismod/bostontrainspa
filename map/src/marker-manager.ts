import * as L from 'leaflet'

import { getLayerGroupForRoute, layerGroups } from './layer-groups'
import {
  buildVehiclePopupContent,
  createIconForFeature,
  getCachedAlerts,
  getIconCacheKey,
  getVehicleRenderState,
  isPrideVehicle,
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

type MarkerState = {
  lat: number
  lng: number
  iconKey: string
}
const markerPrevState: Map<string, MarkerState> = new Map()

export function setMarkerManagerMap(map: L.Map): void {
  mapRef = map
}

function getIconKeyForFeature(feature: VehicleFeature): string {
  return getIconCacheKey(
    feature.properties['marker-symbol'],
    feature.properties['marker-color'],
    feature.properties['marker-size'],
    feature.properties.route,
    feature.properties.bearing,
    isPrideVehicle(feature)
  )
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

export function getVehicleIdForMarker(marker: L.Marker): string | null {
  const feature = markerFeatureCache.get(marker)
  if (!feature) return null
  if (feature.id) return String(feature.id)
  if (feature.geometry?.coordinates) {
    return `${feature.geometry.coordinates[0]}-${feature.geometry.coordinates[1]}`
  }
  return null
}

/**
 * Reconciles rendered markers against the latest vehicle features by updating
 * existing markers in place, creating new markers for unseen vehicles, and
 * removing markers no longer present in the feed.
 *
 * @param features - Latest vehicle features from the API.
 * @param skipPositionUpdateId - Optional vehicle id whose marker position
 *   should not be updated this pass (e.g. a vehicle being dragged by user).
 */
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

    const rawLatLng = L.latLng(
      feature.geometry.coordinates[1],
      feature.geometry.coordinates[0]
    )
    const renderState = getVehicleRenderState(feature, rawLatLng)
    const snappedLat = renderState.latlng.lat
    const snappedLng = renderState.latlng.lng
    const iconKey = getIconKeyForFeature(renderState.feature)

    const existingMarker = currentMarkers.get(markerKey)

    if (existingMarker) {
      const prevState = markerPrevState.get(markerKey)
      const posChanged =
        !prevState ||
        prevState.lat !== snappedLat ||
        prevState.lng !== snappedLng
      const iconChanged = !prevState || prevState.iconKey !== iconKey

      if (posChanged && markerKey !== skipPositionUpdateId) {
        existingMarker.setLatLng(renderState.latlng)
      }

      markerFeatureCache.set(existingMarker, feature)

      if (iconChanged) {
        const newIcon = createIconForFeature(renderState.feature)
        if (newIcon) {
          existingMarker.setIcon(newIcon)
        }
      }
      existingMarker.setOpacity(1.0)

      markerPrevState.set(markerKey, {
        lat: snappedLat,
        lng: snappedLng,
        iconKey
      })
    } else {
      const marker = pointToLayer(renderState.feature, renderState.latlng)
      currentMarkers.set(markerKey, marker)
      markerFeatureCache.set(marker, feature)
      markerPrevState.set(markerKey, {
        lat: snappedLat,
        lng: snappedLng,
        iconKey
      })

      if (feature.properties.route) {
        const layerGroup = feature.properties.frequent_bus
          ? layerGroups.frequentBus
          : getLayerGroupForRoute(feature.properties.route)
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
      markerPrevState.delete(String(markerKey))
      currentMarkers.delete(markerKey)
    }
  }
}

/**
 * Builds popup HTML for a vehicle marker using the latest cached alerts and
 * current tracking state.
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
 */
export function handleMarkerPopupOpen(marker: L.Marker): void {
  const feature = markerFeatureCache.get(marker)
  if (feature) {
    marker.setPopupContent(buildPopupContent(feature))
  }
}