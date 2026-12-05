import { distanceMeters, type VehicleMotion } from './interpolation'

export interface CameraVehicle {
  id: string
  route: string
  position: [number, number]
}

const isRail = (route: string): boolean =>
  /^(?:Red|Orange|Blue|Green|Mattapan|CR)(?:$|-)/.test(route)

/** A tapered close-up for rail clusters around central Boston, not a hard geofence. */
export function downtownZoomBoost(
  tracked: CameraVehicle,
  vehicles: Iterable<CameraVehicle>
): number {
  if (!isRail(tracked.route)) return 0
  const fromCore = distanceMeters([42.3565, -71.0618], tracked.position)
  if (!Number.isFinite(fromCore) || fromCore >= 2200) return 0
  const coreWeight = Math.min(1, (2200 - fromCore) / 1000)
  let nearest = 600
  for (const other of vehicles) {
    if (other.id === tracked.id || !isRail(other.route)) continue
    // Cheap rejection keeps distant trains out of the distance calculation.
    if (
      Math.abs(other.position[0] - tracked.position[0]) > 0.006 ||
      Math.abs(other.position[1] - tracked.position[1]) > 0.009
    )
      continue
    const distance = distanceMeters(tracked.position, other.position)
    if (Number.isFinite(distance)) nearest = Math.min(nearest, distance)
    if (nearest <= 200) break
  }
  return 1.5 * coreWeight * Math.max(0, Math.min(1, (600 - nearest) / 400))
}

/** Keep a useful local view, with modest room for speed and smaller screens. */
export function cinematicZoom(
  reportedMph: number | undefined,
  motion: VehicleMotion | undefined,
  gapMs: number,
  playbackRate: number,
  width: number,
  height: number,
  downtownBoost = 0
): number {
  const observedMph =
    motion && gapMs > 0
      ? distanceMeters(motion.from, motion.to) / (gapMs / 1000) / 0.44704
      : 0
  const mph = Math.min(
    125,
    Math.max(
      0,
      Number.isFinite(reportedMph) ? (reportedMph ?? 0) : 0,
      observedMph
    )
  )
  // Preserve local detail even at 3×. Playback speed can add at most half
  // a zoom level of context; it must never turn tracking into a regional view.
  // Ignore brief stops so the camera doesn't zoom in at every station.
  const speedMargin = Math.log2(Math.max(20, mph) / 20) * 0.5
  const playbackMargin = Math.max(
    0,
    Math.min(0.5, Math.log2(playbackRate / 600) * 0.25)
  )
  const screenMargin = Math.max(
    0,
    Math.min(0.5, Math.log2(600 / Math.max(160, Math.min(width, height))) * 0.5)
  )
  const localZoom = Math.max(
    13,
    14.5 - speedMargin - playbackMargin - screenMargin
  )
  return Math.min(15.5, localZoom + Math.max(0, Math.min(1.5, downtownBoost)))
}

/** Hold framing through short stops and noisy speed readings. Times are wall time. */
export class CinematicZoom {
  private lastChange = -Infinity
  private closerSince: number | null = null
  private closerTarget = Infinity
  private closerDowntown = false
  private lastAnimatedChange = -Infinity

  reset(): void {
    this.lastChange = -Infinity
    this.closerSince = null
    this.closerTarget = Infinity
    this.closerDowntown = false
    this.lastAnimatedChange = -Infinity
  }

  update(
    current: number,
    target: number,
    now: number,
    initial = false,
    downtown = false
  ): number {
    // Round outwards, leaving slightly more room than the speed budget needs.
    target = Math.floor(target * 2) / 2
    if (initial || (target <= current - 1 && now - this.lastChange >= 8000)) {
      this.lastChange = now
      if (!initial) this.lastAnimatedChange = now
      this.closerSince = null
      this.closerTarget = Infinity
      return target
    }
    if (target < current + (downtown ? 1 : 1.5)) {
      this.closerSince = null
      this.closerTarget = Infinity
      return current
    }
    if (this.closerDowntown !== downtown) {
      this.closerSince = null
      this.closerTarget = Infinity
      this.closerDowntown = downtown
    }
    this.closerSince ??= now
    this.closerTarget = Math.min(this.closerTarget, target)
    // A persistent downtown cluster can earn a closer view sooner. Speed-only
    // changes still require twenty seconds; animated changes stay spaced apart.
    if (
      now - this.closerSince < (downtown ? 2000 : 20_000) ||
      now - this.lastAnimatedChange < 8000
    )
      return current
    const closer = this.closerTarget
    this.lastChange = now
    this.lastAnimatedChange = now
    this.closerSince = null
    this.closerTarget = Infinity
    return closer
  }
}
