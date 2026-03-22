import { describe, expect, it } from 'vitest'

import {
  buildTrackedVehicleDisplay,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  setTrackedDisplayFromFeature,
  speedTierFromMph
} from '../tracking'
import type { VehicleFeature } from '../types'

describe('buildTrackedVehicleDisplay', () => {
  it('returns route label, status, and speed separately when available', () => {
    const display = buildTrackedVehicleDisplay({
      properties: {
        route: 'Red',
        headsign: 'Alewife',
        status: 'IN_TRANSIT_TO',
        speed: 34
      }
    } as VehicleFeature)

    expect(display).toEqual({
      label: 'Red -> Alewife',
      status: 'In Transit',
      speed: '34 mph',
      speedTier: 'fast'
    })
  })

  it('omits speed when it is not available', () => {
    const display = buildTrackedVehicleDisplay({
      properties: {
        route: 'Green',
        status: 'STOPPED_AT'
      }
    } as VehicleFeature)

    expect(display).toEqual({
      label: 'Green',
      status: 'Stopped',
      speed: null,
      speedTier: null
    })
  })

  it('assigns speed tiers by range', () => {
    expect(speedTierFromMph(0)).toBe('slow')
    expect(speedTierFromMph(15)).toBe('slow')
    expect(speedTierFromMph(16)).toBe('moderate')
    expect(speedTierFromMph(30)).toBe('moderate')
    expect(speedTierFromMph(31)).toBe('fast')
    expect(speedTierFromMph(50)).toBe('fast')
    expect(speedTierFromMph(51)).toBe('very-fast')
  })

  it('updates tracked pills from latest vehicle feature data', () => {
    setTrackedDisplayFromFeature({
      properties: {
        status: 'IN_TRANSIT_TO',
        speed: 22
      }
    } as VehicleFeature)

    expect(getTrackedStatus()).toBe('In Transit')
    expect(getTrackedSpeed()).toBe('22 mph')
    expect(getTrackedSpeedTier()).toBe('moderate')

    setTrackedDisplayFromFeature({
      properties: {
        status: 'STOPPED_AT',
        speed: 0
      }
    } as VehicleFeature)

    expect(getTrackedStatus()).toBe('Stopped')
    expect(getTrackedSpeed()).toBeNull()
    expect(getTrackedSpeedTier()).toBeNull()
  })
})
