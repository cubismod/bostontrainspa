import bearing from '@turf/bearing'
import distance from '@turf/distance'
import { lineString, point } from '@turf/helpers'
import nearestPointOnLine from '@turf/nearest-point-on-line'
import * as L from 'leaflet'

const MAX_BEARING_DISTANCE = 100

function filterShapesByDirection(
  shapes: L.Polyline[],
  route?: string,
  direction?: number
): L.Polyline[] {
  if (!route || direction === undefined || shapes.length === 0) {
    return shapes
  }

  if (
    route.startsWith('Red') ||
    route.startsWith('Blue') ||
    route.startsWith('Orange') ||
    route.startsWith('Green') ||
    route.startsWith('Mattapan') ||
    route.startsWith('CR')
  ) {
    const matchingShapes = shapes.filter(
      (shape) => getShapeDirection(shape) === direction
    )
    return matchingShapes.length > 0 ? matchingShapes : shapes
  }

  return shapes
}

function getShapeDirection(shape: L.Polyline): number | null {
  const feature = (shape as L.Polyline & { feature?: GeoJSON.Feature }).feature
  const properties = feature?.properties
  if (!properties) return null

  const rawDirection =
    properties.direction_id ?? properties.direction ?? properties.directionId
  const direction =
    typeof rawDirection === 'string' ? Number(rawDirection) : rawDirection

  return direction === 0 || direction === 1 ? direction : null
}

function isValidCoordinate(coord: any): coord is L.LatLng {
  return (
    coord &&
    typeof coord.lat === 'number' &&
    typeof coord.lng === 'number' &&
    !isNaN(coord.lat) &&
    !isNaN(coord.lng) &&
    isFinite(coord.lat) &&
    isFinite(coord.lng)
  )
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    !isNaN(lat) &&
    !isNaN(lng) &&
    isFinite(lat) &&
    isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

function normalizeBearing(bearing: number): number {
  return ((bearing % 360) + 360) % 360
}

function calculateRouteSegmentBearing(
  from: [number, number],
  to: [number, number]
): number {
  return normalizeBearing(bearing(point(from), point(to)))
}

function getShapeLineCoordinates(shape: L.Polyline): number[][] {
  let coordinates = shape.getLatLngs()
  if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
    coordinates = (coordinates as L.LatLng[][]).flat()
  }

  return (coordinates as L.LatLng[])
    .filter(isValidCoordinate)
    .map((coord) => [coord.lng, coord.lat])
    .filter(([lng, lat]) => isValidLatLng(lat, lng))
}

function getSegmentBearingFromNearestPoint(
  lineCoordinates: number[][],
  nearestPoint: GeoJSON.Feature<GeoJSON.Point>
): number | null {
  const index = Number(nearestPoint.properties?.index)
  if (!Number.isFinite(index)) return null

  const start = lineCoordinates[index]
  const end = lineCoordinates[index + 1]
  if (!start || !end) return null

  return calculateRouteSegmentBearing(
    start as [number, number],
    end as [number, number]
  )
}

export function getRouteAlignedBearing(
  vehicleLatLng: L.LatLng,
  routeShapes: L.Polyline[],
  vehicleStatus?: string,
  route?: string,
  direction?: number
): number | null {
  if (
    !route ||
    vehicleStatus === 'STOPPED_AT' ||
    routeShapes.length === 0 ||
    !isValidCoordinate(vehicleLatLng)
  ) {
    return null
  }

  if (
    route.includes('Amtrak') ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster') ||
    route.startsWith('SL')
  ) {
    return null
  }

  const vehiclePoint = point([vehicleLatLng.lng, vehicleLatLng.lat])
  const relevantShapes = filterShapesByDirection(routeShapes, route, direction)
  let closestBearing: number | null = null
  let minDistance = Infinity

  for (const shape of relevantShapes) {
    const lineCoordinates = getShapeLineCoordinates(shape)
    if (lineCoordinates.length < 2) continue

    try {
      const line = lineString(lineCoordinates)
      const nearestPoint = nearestPointOnLine(line, vehiclePoint)
      const dist = distance(vehiclePoint, nearestPoint, { units: 'meters' })
      const bearing = getSegmentBearingFromNearestPoint(
        lineCoordinates,
        nearestPoint as GeoJSON.Feature<GeoJSON.Point>
      )

      if (bearing !== null && dist < minDistance) {
        minDistance = dist
        closestBearing = bearing
      }
    } catch (_e) {
      continue
    }
  }

  return minDistance <= MAX_BEARING_DISTANCE ? closestBearing : null
}

/**
 * Extracts only polyline layers from a Leaflet layer group so geometry-based
 * bearing alignment ignores marker and tile layers.
 *
 * @param layerGroup - Layer group that may contain heterogeneous layer types.
 * @returns Polyline layers representing route geometry.
 */
export function getShapesFromLayerGroup(
  layerGroup: L.LayerGroup
): L.Polyline[] {
  const shapes: L.Polyline[] = []

  layerGroup.eachLayer((layer) => {
    if (layer instanceof L.Polyline) {
      shapes.push(layer)
    }
  })

  return shapes
}
