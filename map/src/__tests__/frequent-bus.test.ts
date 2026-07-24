import { describe, expect, it } from 'vitest'

import {
  buildVehiclesStreamUrl,
  createFeatureArrayFromMergedSources,
  shouldStartFrequentVehiclesStream,
  shouldLoadFrequentShapes
} from '../frequent-bus'
import type { VehicleFeature } from '../types'

function makeFeature(id: string | number, route: string): VehicleFeature {
  return {
    id,
    geometry: { type: 'Point', coordinates: [-71.0, 42.0] },
    properties: {
      route,
      'marker-symbol': 'bus'
    }
  }
}

describe('frequent bus helpers', () => {
  it('builds stream URLs with frequent_buses only when enabled', () => {
    const baseUrl = 'https://imt.ryanwallace.cloud'
    expect(buildVehiclesStreamUrl(baseUrl, false)).toBe(
      'https://imt.ryanwallace.cloud/vehicles/stream?delta=true'
    )
    expect(buildVehiclesStreamUrl(baseUrl, true)).toBe(
      'https://imt.ryanwallace.cloud/vehicles/stream?delta=true&frequent_buses=true'
    )
  })

  it('enables frequent calls based on mode boolean', () => {
    expect(shouldStartFrequentVehiclesStream(false)).toBe(false)
    expect(shouldLoadFrequentShapes(false)).toBe(false)
    expect(shouldStartFrequentVehiclesStream(true)).toBe(true)
    expect(shouldLoadFrequentShapes(true)).toBe(true)
  })

  it('merges main and frequent features with frequent overrides by id', () => {
    const main = [makeFeature('v1', '1'), makeFeature('v2', '15')]
    const frequent = [makeFeature('v2', '15'), makeFeature('v3', '77')]

    const merged = createFeatureArrayFromMergedSources(main, frequent)
    expect(merged).toHaveLength(3)
    expect(merged.map((f) => String(f.id))).toEqual(['v1', 'v2', 'v3'])
    expect(merged[1].properties.route).toBe('15')
    expect(merged[2].properties.route).toBe('77')
  })
})
