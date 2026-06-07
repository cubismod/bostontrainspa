import { describe, expect, it } from 'vitest'

import {
  buildTrackedVehicleDisplay,
  chooseRandomTrackableTrain,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  isRandomTrackableTrain,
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
        stop: 'South Station',
        speed: 34
      }
    } as VehicleFeature)

    expect(display).toEqual({
      label: 'Red -> Alewife',
      status: 'In Transit @ South Station',
      eta: null,
      predictionDetail: null,
      speed: '34 mph',
      speedTier: 'fast'
    })
  })

  it('uses incoming language and next stop for incoming tracked vehicles', () => {
    const display = buildTrackedVehicleDisplay({
      properties: {
        route: 'Red',
        headsign: 'Ashmont',
        status: 'INCOMING_AT',
        stop: 'South Station'
      }
    } as VehicleFeature)

    expect(display?.status).toBe('Incoming @ South Station')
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
      eta: null,
      predictionDetail: null,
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
        stop: 'Park Street',
        speed: 22
      }
    } as VehicleFeature)

    expect(getTrackedStatus()).toBe('In Transit @ Park Street')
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

  it('filters random tracking to active train routes', () => {
    const red = {
      id: 'red-1',
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: 'Red' }
    } as VehicleFeature
    const bus = {
      id: 'bus-1',
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: '66', 'marker-symbol': 'bus' }
    } as VehicleFeature
    const silver = {
      id: 'sl-1',
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: 'SL1', 'marker-symbol': 'bus' }
    } as VehicleFeature
    const stop = {
      id: 'stop-1',
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: 'Red', 'marker-symbol': 'building' }
    } as VehicleFeature

    expect(isRandomTrackableTrain(red)).toBe(true)
    expect(isRandomTrackableTrain(bus)).toBe(false)
    expect(isRandomTrackableTrain(silver)).toBe(false)
    expect(isRandomTrackableTrain(stop)).toBe(false)
  })

  it('chooses a different random train when another candidate exists', () => {
    const features = [
      {
        id: 'red-1',
        geometry: { type: 'Point', coordinates: [-71, 42] },
        properties: { route: 'Red' }
      },
      {
        id: 'orange-1',
        geometry: { type: 'Point', coordinates: [-71, 42] },
        properties: { route: 'Orange' }
      }
    ] as VehicleFeature[]

    expect(chooseRandomTrackableTrain(features, 'red-1', () => 0)?.id).toBe(
      'orange-1'
    )
  })
})
