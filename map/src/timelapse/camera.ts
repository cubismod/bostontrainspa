import { distanceMeters, type VehicleMotion } from './interpolation'

/** Keep a useful local view, with modest room for speed and smaller screens. */
export function cinematicZoom(
  reportedMph: number | undefined,
  motion: VehicleMotion | undefined,
  gapMs: number,
  playbackRate: number,
  width: number,
  height: number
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
  return Math.max(13, 14.5 - speedMargin - playbackMargin - screenMargin)
}

/** Hold framing through short stops and noisy speed readings. Times are wall time. */
export class CinematicZoom {
  private lastChange = -Infinity
  private closerSince: number | null = null
  private closerTarget = Infinity

  reset(): void {
    this.lastChange = -Infinity
    this.closerSince = null
    this.closerTarget = Infinity
  }

  update(
    current: number,
    target: number,
    now: number,
    initial = false
  ): number {
    // Round outwards, leaving slightly more room than the speed budget needs.
    target = Math.floor(target * 2) / 2
    if (initial || (target <= current - 1 && now - this.lastChange >= 8000)) {
      this.lastChange = now
      this.closerSince = null
      this.closerTarget = Infinity
      return target
    }
    if (target < current + 1.5) {
      this.closerSince = null
      this.closerTarget = Infinity
      return current
    }
    this.closerSince ??= now
    this.closerTarget = Math.min(this.closerTarget, target)
    // Only move closer after twenty uninterrupted seconds of slower travel.
    if (now - this.closerSince < 20_000) return current
    const closer = this.closerTarget
    this.lastChange = now
    this.closerSince = null
    this.closerTarget = Infinity
    return closer
  }
}
