import { describe, expect, it } from 'vitest'
import { cinematicZoom, CinematicZoom } from './camera'
import type { VehicleMotion } from './interpolation'

const motion: VehicleMotion = {
  id: 'r1',
  from: [42.36, -71.05],
  to: [42.35, -71.04]
}
const zoom = (mph?: number, rate = 600, width = 1000, height = 800) =>
  cinematicZoom(mph, undefined, 60_000, rate, width, height)

describe('cinematic camera', () => {
  it('holds local framing through stops and pulls back for fast travel', () => {
    expect(zoom(0)).toBe(zoom(20))
    expect(zoom(60)).toBeLessThan(zoom(20))
  })

  it('allows more room on small screens and at faster playback rates', () => {
    expect(zoom(30, 1800)).toBeLessThan(zoom(30))
    expect(zoom(30, 600, 360, 640)).toBeLessThan(zoom(30))
    expect(zoom(0, 1800)).toBeLessThan(zoom(0))
  })

  it('uses validated motion when reported speed is missing or stale', () => {
    const inferred = cinematicZoom(undefined, motion, 60_000, 600, 1000, 800)
    expect(inferred).toBeLessThan(zoom())
    expect(cinematicZoom(0, motion, 60_000, 600, 1000, 800)).toBe(inferred)
    expect(cinematicZoom(undefined, undefined, 0, 600, 1000, 800)).toBe(zoom(0))
  })

  it('bounds bad feed speeds', () => {
    expect(zoom(NaN)).toBe(zoom(0))
    expect(zoom(-10)).toBe(zoom(0))
    expect(zoom(1000, 1800, 160, 160)).toBe(13)
  })

  it('preserves local detail at every playback speed, including fast trains on mobile', () => {
    for (const mph of [0, 20, 30, 60, 125]) {
      for (const rate of [75, 150, 300, 600, 1200, 1800]) {
        for (const width of [320, 600, 1000]) {
          const level = zoom(mph, rate, width, 640)
          expect(level).toBeGreaterThanOrEqual(13)
          expect(level).toBeLessThanOrEqual(14.5)
        }
      }
      // Faster playback relies on panning, with only a small zoom adjustment.
      expect(zoom(mph, 600) - zoom(mph, 1800)).toBeLessThanOrEqual(0.5)
      expect(zoom(mph, 75)).toBe(zoom(mph, 600))
    }
  })

  it('sets the initial view once and ignores minor zoom changes', () => {
    const camera = new CinematicZoom()
    expect(camera.update(12, 9.8, 0, true)).toBe(9.5)
    expect(camera.update(9.5, 9.2, 1000)).toBe(9.5)
    expect(camera.update(9.5, 10.5, 30_000)).toBe(9.5)
  })

  it('holds zoom through short stops and requires twenty seconds before moving closer', () => {
    const camera = new CinematicZoom()
    camera.update(12, 10, 0, true)
    expect(camera.update(10, 13, 1000)).toBe(10)
    expect(camera.update(10, 13, 19_000)).toBe(10)
    expect(camera.update(10, 10, 19_500)).toBe(10)
    expect(camera.update(10, 13, 20_000)).toBe(10)
    expect(camera.update(10, 13, 39_999)).toBe(10)
    expect(camera.update(10, 13, 40_000)).toBe(13)
  })

  it('spaces zoom-outs apart and resets when selecting another vehicle', () => {
    const camera = new CinematicZoom()
    camera.update(12, 11, 0, true)
    expect(camera.update(11, 9, 1000)).toBe(11)
    expect(camera.update(11, 9, 8000)).toBe(9)
    expect(camera.update(9, 7, 9000)).toBe(9)
    expect(camera.update(9, 7, 16_000)).toBe(7)
    camera.reset()
    expect(camera.update(7, 11, 16_001, true)).toBe(11)
  })
})
