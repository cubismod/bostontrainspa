import * as L from 'leaflet'

export interface StopRouteShape {
  geometry: { type: string; coordinates: unknown }
  properties?: { route?: string } | null
}

type XY = { x: number; y: number }
type Segment = { a: XY; b: XY; family: string }
const MAX_SNAP_METERS = 200

function routeFamily(route: string): string {
  if (route.startsWith('Green-')) return 'Green'
  if (route.startsWith('CR-')) return 'CR'
  if (route.startsWith('SL')) return 'Silver'
  return route
}

function nearestPoint(segment: Segment, p: XY): XY {
  const dx = segment.b.x - segment.a.x
  const dy = segment.b.y - segment.a.y
  const lengthSquared = dx * dx + dy * dy
  const t = lengthSquared
    ? Math.max(
        0,
        Math.min(
          1,
          ((p.x - segment.a.x) * dx + (p.y - segment.a.y) * dy) / lengthSquared
        )
      )
    : 0
  return { x: segment.a.x + t * dx, y: segment.a.y + t * dy }
}

function squaredDistance(a: XY, b: XY): number {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

function intersection(first: Segment, second: Segment): XY | null {
  const dx = first.b.x - first.a.x
  const dy = first.b.y - first.a.y
  const ex = second.b.x - second.a.x
  const ey = second.b.y - second.a.y
  const denominator = dx * ey - dy * ex
  if (Math.abs(denominator) < 1e-8) return null
  const ox = second.a.x - first.a.x
  const oy = second.a.y - first.a.y
  const t = (ox * ey - oy * ex) / denominator
  const u = (ox * dy - oy * dx) / denominator
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: first.a.x + t * dx, y: first.a.y + t * dy }
}

/** Index rendered Mercator segments once; retain raw station coordinates for data matching. */
export function createStopPositioner(shapes: StopRouteShape[]) {
  const segmentsByRoute = new Map<string, Segment[]>()
  for (const shape of shapes) {
    const route = shape.properties?.route
    if (
      !route ||
      shape.geometry.type !== 'LineString' ||
      !Array.isArray(shape.geometry.coordinates)
    )
      continue
    const coordinates = shape.geometry.coordinates as unknown[]
    const segments = segmentsByRoute.get(route) || []
    let previous: L.Point | null = null
    for (const coordinate of coordinates) {
      if (
        !Array.isArray(coordinate) ||
        coordinate.length < 2 ||
        typeof coordinate[0] !== 'number' ||
        typeof coordinate[1] !== 'number' ||
        !Number.isFinite(coordinate[0]) ||
        !Number.isFinite(coordinate[1]) ||
        Math.abs(coordinate[0]) > 180 ||
        Math.abs(coordinate[1]) > 85
      ) {
        previous = null
        continue
      }
      const current = L.CRS.EPSG3857.project(
        L.latLng(coordinate[1], coordinate[0])
      )
      if (previous)
        segments.push({ a: previous, b: current, family: routeFamily(route) })
      previous = current
    }
    segmentsByRoute.set(route, segments)
  }

  return (raw: L.LatLng, routes: string[]): L.LatLng => {
    const origin = L.CRS.EPSG3857.project(raw)
    // Mercator distances grow with latitude; convert the cap to projected meters.
    const limitSquared =
      (MAX_SNAP_METERS / Math.cos((raw.lat * Math.PI) / 180)) ** 2
    const nearby: Segment[] = []
    let nearest: XY | null = null
    let nearestDistance = limitSquared
    for (const route of new Set(routes)) {
      for (const segment of segmentsByRoute.get(route) || []) {
        const candidate = nearestPoint(segment, origin)
        const distance = squaredDistance(candidate, origin)
        if (distance <= limitSquared) nearby.push(segment)
        if (distance <= nearestDistance) {
          nearest = candidate
          nearestDistance = distance
        }
      }
    }
    // Most Green Line stops only have branches of the same line. There is
    // no interchange to find, so avoid the quadratic segment-pair search.
    if (new Set(routes.map(routeFamily)).size < 2) {
      return nearest
        ? L.CRS.EPSG3857.unproject(L.point(nearest.x, nearest.y))
        : raw
    }
    // Branches sharing one alignment aren't separate interchange lines.
    let junction: XY | null = null
    let junctionDistance = limitSquared
    for (let i = 0; i < nearby.length; i++) {
      for (let j = i + 1; j < nearby.length; j++) {
        if (nearby[i].family === nearby[j].family) continue
        const candidate = intersection(nearby[i], nearby[j])
        if (!candidate) continue
        const distance = squaredDistance(candidate, origin)
        if (distance <= junctionDistance) {
          junction = candidate
          junctionDistance = distance
        }
      }
    }
    const result = junction || nearest
    return result ? L.CRS.EPSG3857.unproject(L.point(result.x, result.y)) : raw
  }
}
