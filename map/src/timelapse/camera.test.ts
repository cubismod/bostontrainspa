import { describe, expect, it } from 'vitest'
import {
  cinematicZoom,
  CinematicZoom,
  downtownZoomBoost,
  type CameraVehicle
} from './camera'
import type { VehicleMotion } from './interpolation'

const motion: VehicleMotion = {
  id: 'r1',
  from: [42.36, -71.05],
  to: [42.35, -71.04]
}
const zoom = (mph?: number, rate = 600, width = 1000, height = 800) =>
  cinematicZoom(mph, undefined, 60_000, rate, width, height)
const downtown: CameraVehicle = {
  id: 'r1',
  route: 'Red',
  position: [42.3565, -71.0618]
}
const neighbor: CameraVehicle = {
  id: 'o1',
  route: 'Orange',
  position: [42.357, -71.062]
}

describe('cinematic camera', () => {
  it('zooms closer for nearby rail vehicles in downtown Boston, capped at 15.5', () => {
    const boost = downtownZoomBoost(downtown, [downtown, neighbor])
    expect(boost).toBe(1.5)
    expect(cinematicZoom(20, undefined, 60_000, 600, 1000, 800, boost)).toBe(
      15.5
    )
    for (const rate of [75, 600, 1800]) {
      for (const mph of [0, 20, 60, 125]) {
        const level = cinematicZoom(
          mph,
          undefined,
          60_000,
          rate,
          320,
          640,
          boost
        )
        expect(level).toBeGreaterThanOrEqual(13)
        expect(level).toBeLessThanOrEqual(15.5)
        expect(level).toBeGreaterThan(zoom(mph, rate, 320, 640))
      }
    }
  })

  it('ignores isolated trains, the selected vehicle itself, buses and ferries', () => {
    expect(downtownZoomBoost(downtown, [downtown])).toBe(0)
    expect(
      downtownZoomBoost(downtown, [
        { ...neighbor, route: 'SL1' },
        { ...neighbor, route: 'Boat-F1' }
      ])
    ).toBe(0)
    expect(downtownZoomBoost({ ...downtown, route: '1' }, [neighbor])).toBe(0)
    expect(
      downtownZoomBoost(downtown, [{ ...neighbor, route: 'Green-E' }])
    ).toBe(1.5)
    expect(
      downtownZoomBoost(downtown, [{ ...neighbor, position: [NaN, -71.06] }])
    ).toBe(0)
  })

  it('tapers the close-up with distance from downtown and nearby trains', () => {
    const edge: CameraVehicle = { ...downtown, position: [42.374, -71.0618] }
    const edgeBoost = downtownZoomBoost(edge, [
      { ...neighbor, position: [42.3741, -71.0618] }
    ])
    expect(edgeBoost).toBeGreaterThan(0)
    expect(edgeBoost).toBeLessThan(1.5)
    const spread = downtownZoomBoost(downtown, [
      { ...neighbor, position: [42.36, -71.0618] }
    ])
    expect(spread).toBeGreaterThan(0)
    expect(spread).toBeLessThan(1.5)
    expect(
      downtownZoomBoost(downtown, [{ ...neighbor, position: [42.37, -71.06] }])
    ).toBe(0)
  })

  it('does not walk other vehicles outside the downtown area', () => {
    let visited = false
    function* others() {
      visited = true
      yield neighbor
    }
    expect(
      downtownZoomBoost({ ...downtown, position: [42.395, -71.14] }, others())
    ).toBe(0)
    expect(visited).toBe(false)
    expect(
      downtownZoomBoost({ ...downtown, position: [NaN, -71.06] }, [neighbor])
    ).toBe(0)
  })

  it('requires a persistent downtown cluster and spaces animated changes apart', () => {
    const camera = new CinematicZoom()
    camera.update(12, 14.5, 0, true)
    expect(camera.update(14.5, 15.5, 1000, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 2999, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 3000, false, true)).toBe(15.5)
    expect(camera.update(15.5, 14.5, 4000)).toBe(15.5)
    expect(camera.update(15.5, 14.5, 11_000)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 11_500, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 13_500, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 19_000, false, true)).toBe(15.5)
  })

  it('holds zoom through a brief downtown cluster instead of pulsing in and out', () => {
    const camera = new CinematicZoom()
    camera.update(12, 14.5, 0, true)
    expect(camera.update(14.5, 15.5, 1000, false, true)).toBe(14.5)
    expect(camera.update(14.5, 14.5, 2000)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 2500, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 4499, false, true)).toBe(14.5)
    expect(camera.update(14.5, 15.5, 4500, false, true)).toBe(15.5)
  })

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
