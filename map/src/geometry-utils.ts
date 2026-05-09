import * as Sentry from '@sentry/browser'
import along from '@turf/along'
import distance from '@turf/distance'
import { lineString, point } from '@turf/helpers'
import length from '@turf/length'
import nearestPointOnLine from '@turf/nearest-point-on-line'
import * as L from 'leaflet'

const MAX_SNAP_DISTANCE = 100
const COMMUTER_RAIL_TRAIN_LENGTH = 200
const MAX_BEARING_DISTANCE = 100

const snapCache = new Map<string, { result: L.LatLng; timestamp: number }>()
const SNAP_CACHE_TTL = 5000
const SNAP_CACHE_MAX_SIZE = 200

function getSnapCacheKey(
  lat: number,
  lng: number,
  route: string,
  direction?: number
): string {
  const latRounded = Math.round(lat * 1000)
  const lngRounded = Math.round(lng * 1000)
  return `${latRounded},${lngRounded},${route},${direction ?? 'x'}`
}

function filterShapesByDirection(
  shapes: L.Polyline[],
  route?: string,
  direction?: number
): L.Polyline[] {
  if (!route || direction === undefined || shapes.length === 0) {
    return shapes
  }

  // For rail routes with bidirectional tracks, filter by direction
  if (
    route.startsWith('Red') ||
    route.startsWith('Blue') ||
    route.startsWith('Orange') ||
    route.startsWith('Green') ||
    route.startsWith('Mattapan') ||
    route.startsWith('CR')
  ) {
    // If we have shape data with direction information, filter accordingly
    // For now, return a subset based on direction (0 = outbound, 1 = inbound)
    // This is a simplified approach - ideally shapes would have direction metadata

    if (direction === 0) {
      // Outbound - take first half of shapes (simplified)
      return shapes.slice(0, Math.ceil(shapes.length / 2))
    } else if (direction === 1) {
      // Inbound - take second half of shapes (simplified)
      return shapes.slice(Math.floor(shapes.length / 2))
    }
  }

  // For other routes or when direction filtering isn't applicable, return all shapes
  return shapes
}

function offsetPositionAlongRoute(
  snappedPoint: L.LatLng,
  routeShapes: L.Polyline[],
  offsetMeters: number,
  direction: number
): L.LatLng {
  try {
    // Find the best matching route shape
    let bestShape: L.Polyline | null = null
    let minDistanceToShape = Infinity

    for (const shape of routeShapes) {
      let coordinates = shape.getLatLngs()
      // Handle nested arrays (MultiPolyline case)
      if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
        coordinates = (coordinates as L.LatLng[][]).flat()
      }

      const coordArray = coordinates as L.LatLng[]
      if (coordArray.length < 2) continue

      // Validate coordinates
      const validCoordinates = coordArray.filter(isValidCoordinate)
      if (validCoordinates.length < 2) continue

      const lineCoordinates = validCoordinates
        .map((coord) => [coord.lng, coord.lat])
        .filter(([lng, lat]) => isValidLatLng(lat, lng))

      if (lineCoordinates.length < 2) continue

      try {
        // Build a simple line for distance comparison
        const line = lineString(lineCoordinates)
        const shapePoint = point([snappedPoint.lng, snappedPoint.lat])
        const nearestPoint = nearestPointOnLine(line, shapePoint)
        const distanceToShape = distance(shapePoint, nearestPoint, {
          units: 'meters'
        })

        if (distanceToShape < minDistanceToShape) {
          minDistanceToShape = distanceToShape
          bestShape = shape
        }
      } catch (_e) {
        // Skip shapes with invalid geometry
        continue
      }
    }

    if (!bestShape) {
      return snappedPoint
    }

    let coordinates = bestShape.getLatLngs()
    if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
      coordinates = (coordinates as L.LatLng[][]).flat()
    }
    const coordArray = coordinates as L.LatLng[]
    const validCoordinates = coordArray.filter(isValidCoordinate)
    const lineCoordinates = validCoordinates
      .map((coord) => [coord.lng, coord.lat])
      .filter(([lng, lat]) => isValidLatLng(lat, lng))

    if (!Array.isArray(lineCoordinates) || lineCoordinates.length < 2) {
      return snappedPoint
    }

    const line = lineString(lineCoordinates)

    // Get the line length and current position along the line
    const lineLength = length(line, { units: 'meters' })
    const shapePoint = point([snappedPoint.lng, snappedPoint.lat])
    const nearestPoint = nearestPointOnLine(line, shapePoint)

    // Calculate the distance along the line to the current position
    const location = Number(nearestPoint.properties.location)
    const distanceAlongLine =
      isFinite(location) && !isNaN(location) ? location * lineLength : 0

    // Calculate new position based on direction
    let newDistanceAlongLine: number
    if (direction === 1) {
      // Inbound - move forward along the line (toward destination)
      newDistanceAlongLine = Math.min(
        lineLength,
        distanceAlongLine + offsetMeters
      )
    } else {
      // Outbound - don't offset (locomotive is at front)
      return snappedPoint
    }

    // Get the new point along the line
    const newPoint = along(line, newDistanceAlongLine / 1000, {
      units: 'kilometers'
    })
    return L.latLng(
      newPoint.geometry.coordinates[1],
      newPoint.geometry.coordinates[0]
    )
  } catch (error) {
    console.warn('Error calculating train offset:', error)
    Sentry.withScope((scope) => {
      scope.setContext('train_offset', {
        offsetMeters,
        direction,
        routeShapeCount: routeShapes.length
      })
      Sentry.captureException(error)
    })
    return snappedPoint
  }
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

function calculateBearing(from: [number, number], to: [number, number]): number {
  const [fromLng, fromLat] = from
  const [toLng, toLat] = to
  const fromLatRad = (fromLat * Math.PI) / 180
  const toLatRad = (toLat * Math.PI) / 180
  const deltaLngRad = ((toLng - fromLng) * Math.PI) / 180

  const y = Math.sin(deltaLngRad) * Math.cos(toLatRad)
  const x =
    Math.cos(fromLatRad) * Math.sin(toLatRad) -
    Math.sin(fromLatRad) * Math.cos(toLatRad) * Math.cos(deltaLngRad)

  return normalizeBearing((Math.atan2(y, x) * 180) / Math.PI)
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

  return calculateBearing(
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

export function snapVehicleToRoute(
  vehicleLatLng: L.LatLng,
  routeShapes: L.Polyline[],
  vehicleStatus?: string,
  route?: string,
  direction?: number
): L.LatLng {
  if (!route || vehicleStatus === 'STOPPED_AT' || routeShapes.length === 0) {
    return vehicleLatLng
  }

  if (
    route.includes('Amtrak') ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster') ||
    route.startsWith('SL')
  ) {
    return vehicleLatLng
  }

  const cacheKey = getSnapCacheKey(
    vehicleLatLng.lat,
    vehicleLatLng.lng,
    route,
    direction
  )
  const cached = snapCache.get(cacheKey)
  if (cached && Date.now() - cached.timestamp < SNAP_CACHE_TTL) {
    return cached.result
  }

  const result = snapVehicleToRouteInternal(
    vehicleLatLng,
    routeShapes,
    vehicleStatus,
    route,
    direction
  )

  if (snapCache.size >= SNAP_CACHE_MAX_SIZE) {
    const oldestKey = snapCache.keys().next().value
    if (oldestKey) snapCache.delete(oldestKey)
  }
  snapCache.set(cacheKey, { result, timestamp: Date.now() })

  return result
}

/**
 * Projects a vehicle position onto the nearest eligible route geometry and
 * applies route-specific snapping thresholds to avoid unrealistic jumps.
 *
 * @param vehicleLatLng - Raw reported vehicle position.
 * @param routeShapes - Candidate route polylines from the active layer group.
 * @param vehicleStatus - Optional status used to skip snapping for stopped vehicles.
 * @param route - Route id/name used for exclusion and threshold rules.
 * @param direction - Optional direction id used for shape filtering.
 * @returns Snapped location when confidence is high, otherwise original position.
 */
function snapVehicleToRouteInternal(
  vehicleLatLng: L.LatLng,
  routeShapes: L.Polyline[],
  vehicleStatus?: string,
  route?: string,
  direction?: number
): L.LatLng {
  if (!route || routeShapes.length === 0) {
    return vehicleLatLng
  }

  if (vehicleStatus === 'STOPPED_AT') {
    return vehicleLatLng
  }

  // Exclude routes without reliable track geometry data
  if (
    route.includes('Amtrak') ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster') ||
    route.startsWith('SL')
  ) {
    return vehicleLatLng
  }

  if (!isValidCoordinate(vehicleLatLng)) {
    console.warn('Invalid vehicle coordinates:', vehicleLatLng)
    return vehicleLatLng
  }

  const vehiclePoint = point([vehicleLatLng.lng, vehicleLatLng.lat])
  let closestPoint = vehicleLatLng
  let minDistance = Infinity

  // Filter shapes by direction for rail routes
  const relevantShapes = filterShapesByDirection(routeShapes, route, direction)

  for (const shape of relevantShapes) {
    let coordinates = shape.getLatLngs()

    // Handle nested arrays (MultiPolyline case)
    if (coordinates.length > 0 && Array.isArray(coordinates[0])) {
      coordinates = (coordinates as L.LatLng[][]).flat()
    }

    const coordArray = coordinates as L.LatLng[]
    if (coordArray.length < 2) continue

    const validCoordinates = coordArray.filter(isValidCoordinate)
    if (validCoordinates.length < 2) continue

    const lineCoordinates = validCoordinates
      .map((coord) => [coord.lng, coord.lat])
      .filter(([lng, lat]) => isValidLatLng(lat, lng))

    if (lineCoordinates.length < 2) continue

    // Additional validation before creating line
    if (!Array.isArray(lineCoordinates) || lineCoordinates.length < 2) {
      continue
    }

    // Validate each coordinate pair
    const validLineCoords = lineCoordinates.filter((coord) => {
      if (!Array.isArray(coord) || coord.length !== 2) {
        return false
      }
      const [lng, lat] = coord
      return isValidLatLng(lat, lng)
    })

    if (validLineCoords.length < 2) {
      continue
    }

    try {
      // Optimize coordinates - remove duplicates and limit size for performance
      const optimizedCoords = validLineCoords.reduce((acc, coord, index) => {
        if (
          index === 0 ||
          Math.abs(coord[0] - acc[acc.length - 1][0]) > 0.0001 ||
          Math.abs(coord[1] - acc[acc.length - 1][1]) > 0.0001
        ) {
          acc.push(coord)
        }
        return acc
      }, [] as number[][])

      // Limit coordinate count to prevent performance issues
      const finalCoords =
        optimizedCoords.length > 500
          ? optimizedCoords.filter(
              (_, index) =>
                index % Math.ceil(optimizedCoords.length / 500) === 0
            )
          : optimizedCoords

      if (finalCoords.length < 2) {
        continue
      }

      const line = lineString(finalCoords)
      const snapped = nearestPointOnLine(line, vehiclePoint)
      const dist = distance(vehiclePoint, snapped, { units: 'meters' })

      if (dist < minDistance) {
        minDistance = dist
        const [lng, lat] = snapped.geometry.coordinates
        if (isValidLatLng(lat, lng)) {
          closestPoint = L.latLng(lat, lng)
        }
      }
    } catch (error) {
      console.error('Error snapping vehicle to route:', error, {
        route,
        vehicleStatus,
        lineCoordinatesLength: lineCoordinates?.length,
        validLineCoordsLength: validLineCoords?.length,
        vehiclePoint: [vehicleLatLng.lng, vehicleLatLng.lat],
        sampleLineCoords: lineCoordinates?.slice(0, 3),
        sampleValidCoords: validLineCoords?.slice(0, 3)
      })
      continue
    }
  }

  if (shouldSnapToGeometry(vehicleStatus, route, minDistance)) {
    // Apply commuter rail train length offset for inbound trains
    if (route && route.startsWith('CR') && direction === 1) {
      return offsetPositionAlongRoute(
        closestPoint,
        relevantShapes,
        COMMUTER_RAIL_TRAIN_LENGTH,
        direction
      )
    }
    return closestPoint
  }

  return vehicleLatLng
}

function shouldSnapToGeometry(
  vehicleStatus: string | undefined,
  route: string | undefined,
  distance: number
): boolean {
  if (distance > MAX_SNAP_DISTANCE) {
    return false
  }

  if (!route || vehicleStatus === 'STOPPED_AT') {
    return false
  }

  if (
    route.startsWith('Red') ||
    route.startsWith('Blue') ||
    route.startsWith('Orange') ||
    route.startsWith('Green') ||
    route.startsWith('Mattapan')
  ) {
    return distance <= 50
  }

  if (route.startsWith('CR')) {
    return distance <= 75
  }

  // Default for remaining routes (mainly buses)
  return distance <= 25
}

/**
 * Extracts only polyline layers from a Leaflet layer group so geometry-based
 * snapping ignores marker and tile layers.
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
