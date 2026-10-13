import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFeaturesArray, getFreshVehicleFeatures } from '../vehicle-features'
import type { VehicleFeature } from '../types'

function vehicle(
  id: string,
  route: string,
  update_time?: string
): VehicleFeature {
  return {
    id,
    geometry: { type: 'Point', coordinates: [-71, 42] },
    properties: { route, update_time }
  }
}

afterEach(() => vi.useRealTimers())

describe('shared vehicle feed helpers', () => {
  it('keeps both cutoff boundaries and rejects older positions for their transit modes', () => {
    vi.useFakeTimers()
    const now = new Date('2026-10-12T12:00:00Z')
    vi.setSystemTime(now)
    const age = (ms: number): string =>
      new Date(now.getTime() - ms).toISOString()
    const features = [
      vehicle('subway-boundary', 'Red', age(20 * 60 * 1000)),
      vehicle('subway-stale', 'Red', age(20 * 60 * 1000 + 1)),
      vehicle('bus-stale', '39', age(30 * 60 * 1000)),
      vehicle('rail-fresh', 'CR-Lowell', age(30 * 60 * 1000)),
      vehicle('rail-boundary', 'CR-Needham', age(60 * 60 * 1000)),
      vehicle('rail-stale', 'CR-Lowell', age(60 * 60 * 1000 + 1)),
      vehicle('missing-time', 'Red'),
      vehicle('invalid-time', 'Red', 'invalid')
    ]
    expect(getFreshVehicleFeatures(features).map((v) => v.id)).toEqual([
      'subway-boundary',
      'rail-fresh',
      'rail-boundary',
      'missing-time',
      'invalid-time'
    ])
    expect(features).toHaveLength(8)
  })

  it('normalizes array, keyed and missing payloads', () => {
    const feature = vehicle('one', 'Red')
    expect(getFeaturesArray([feature])).toEqual([feature])
    expect(getFeaturesArray({ one: feature })).toEqual([feature])
    expect(getFeaturesArray(null)).toEqual([])
    expect(getFeaturesArray(undefined)).toEqual([])
  })
})
