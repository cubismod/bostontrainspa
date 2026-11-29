import type { Snapshot } from './history'

type Position = [number, number]

export interface VehicleMotion {
  id: string
  from: Position
  to: Position
}

// Allow one missing minute plus scheduling jitter. Older, sparse history stays
// discrete rather than drawing long, misleading journeys between observations.
const MAX_GAP_MS = 125_000
const MAX_SPEED_METERS_PER_SECOND = 55
const GPS_TOLERANCE_METERS = 100

export function distanceMeters(from: Position, to: Position): number {
  const radians = Math.PI / 180
  const latitude = (to[0] - from[0]) * radians
  const longitude = (to[1] - from[1]) * radians
  const a =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(from[0] * radians) *
      Math.cos(to[0] * radians) *
      Math.sin(longitude / 2) ** 2
  return 6_371_000 * 2 * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** Match consecutive observations without inventing trips for missing vehicles. */
export function createVehicleMotions(
  from: Snapshot,
  to?: Snapshot
): VehicleMotion[] {
  if (!to) return []
  const gap = to.timestamp - from.timestamp
  if (gap <= 0 || gap > MAX_GAP_MS) return []
  const next = new Map(
    to.vehicles.map((vehicle) => [String(vehicle.id), vehicle])
  )
  const motions: VehicleMotion[] = []
  for (const vehicle of from.vehicles) {
    const target = next.get(String(vehicle.id))
    if (!target || target.properties.route !== vehicle.properties.route)
      continue
    const [lng, lat] = vehicle.geometry.coordinates
    const [targetLng, targetLat] = target.geometry.coordinates
    const origin: Position = [lat, lng]
    const destination: Position = [targetLat, targetLng]
    const distance = distanceMeters(origin, destination)
    if (
      distance === 0 ||
      distance >
        (gap / 1000) * MAX_SPEED_METERS_PER_SECOND + GPS_TOLERANCE_METERS
    )
      continue
    motions.push({ id: String(vehicle.id), from: origin, to: destination })
  }
  return motions
}

export function interpolatePosition(
  motion: VehicleMotion,
  progress: number
): Position {
  const fraction = Math.max(0, Math.min(1, progress))
  return [
    motion.from[0] + (motion.to[0] - motion.from[0]) * fraction,
    motion.from[1] + (motion.to[1] - motion.from[1]) * fraction
  ]
}
