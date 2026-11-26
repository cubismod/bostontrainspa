import { describe, expect, it } from 'vitest'
import type { VehicleFeature } from '../types'
import type { Snapshot } from './history'
import { createVehicleMotions, interpolatePosition } from './interpolation'

const vehicle = (
  id: string,
  coordinates = [-71.05, 42.36],
  route = 'Red'
): VehicleFeature => ({
  id,
  geometry: { type: 'Point', coordinates },
  properties: { route }
})
const frame = (timestamp: number, vehicles: VehicleFeature[]): Snapshot => ({
  timestamp,
  vehicles
})

describe('vehicle interpolation', () => {
  it('matches IDs across minute snapshots and interpolates without changing observations', () => {
    const from = frame(0, [vehicle('r1'), vehicle('g1')])
    const to = frame(60_000, [vehicle('g1'), vehicle('r1', [-71.04, 42.35])])
    const motions = createVehicleMotions(from, to)
    expect(motions).toHaveLength(1)
    expect(motions[0].id).toBe('r1')
    expect(interpolatePosition(motions[0], 0.5)[0]).toBeCloseTo(42.355)
    expect(interpolatePosition(motions[0], 0.5)[1]).toBeCloseTo(-71.045)
    expect(interpolatePosition(motions[0], -1)).toEqual([42.36, -71.05])
    expect(interpolatePosition(motions[0], 2)).toEqual([42.35, -71.04])
    expect(from.vehicles[0].geometry.coordinates).toEqual([-71.05, 42.36])
  })

  it('animates a 90-second interval and holds across a missed observation', () => {
    const from = frame(0, [vehicle('r1')])
    const moved = [vehicle('r1', [-71.04, 42.35])]
    expect(createVehicleMotions(from, frame(90_000, moved))).toHaveLength(1)
    expect(createVehicleMotions(from, frame(180_000, moved))).toEqual([])
  })

  it('holds disappearing vehicles and does not introduce newly appearing vehicles early', () => {
    expect(
      createVehicleMotions(
        frame(0, [vehicle('old')]),
        frame(60_000, [vehicle('new')])
      )
    ).toEqual([])
  })

  it('does not animate across long gaps, route changes, or implausible jumps', () => {
    const from = frame(0, [vehicle('r1')])
    expect(createVehicleMotions(from)).toEqual([])
    expect(
      createVehicleMotions(
        from,
        frame(600_000, [vehicle('r1', [-71.04, 42.35])])
      )
    ).toEqual([])
    expect(
      createVehicleMotions(
        from,
        frame(60_000, [vehicle('r1', [-71.04, 42.35], 'Orange')])
      )
    ).toEqual([])
    expect(
      createVehicleMotions(from, frame(60_000, [vehicle('r1', [-72, 43])]))
    ).toEqual([])
    expect(
      createVehicleMotions(from, frame(0, [vehicle('r1', [-71.04, 42.35])]))
    ).toEqual([])
  })
})
