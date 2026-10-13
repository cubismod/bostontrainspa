import { describe, expect, it } from 'vitest'

import { nearbyArrival } from '../nearby-arrival'
import type { VehicleFeature } from '../types'

function vehicle(eta: string | null, route = 'Red'): VehicleFeature {
  return {
    id: 'vehicle-1',
    geometry: { type: 'Point', coordinates: [-71, 42] },
    properties: { route, status: 'IN_TRANSIT_TO', stop_eta: eta }
  }
}

describe('nearby arrival display from the vehicle feed', () => {
  it.each(['Red', 'Orange', 'Blue', 'Green-B', 'Mattapan'])(
    'uses Arriving through 30 seconds for %s',
    (route) => {
      expect(nearbyArrival(vehicle('a second', route))).toBe('Arriving')
      expect(nearbyArrival(vehicle('30 seconds', route))).toBe('Arriving')
      expect(nearbyArrival(vehicle('31 seconds', route))).toBe('1 min')
    }
  )

  it.each(['39', 'SL1'])('uses Now through 30 seconds for %s', (route) => {
    expect(nearbyArrival(vehicle('30 seconds', route))).toBe('Now')
    expect(nearbyArrival(vehicle('31 seconds', route))).toBe('1 min')
  })

  it.each([
    ['a minute', '1 min'],
    ['2 minutes', '2 min'],
    ['3 min', '3 min'],
    ['89 seconds', '1 min'],
    ['90 seconds', '2 min'],
    ['1 minute and 30 seconds', '2 min'],
    ['5 min, 30 sec', '6 min'],
    ['10 minutes', '10 min'],
    ['601 seconds', ''],
    ['-1 seconds', ''],
    ['2 minutes ago', ''],
    ['11 min', ''],
    ['an hour', ''],
    ['1 hr 12 min', '']
  ])('formats %s as %s', (eta, expected) => {
    expect(nearbyArrival(vehicle(eta))).toBe(expected)
  })

  it.each([null, '', 'Unknown', 'unavailable', 'N/A', 'CANCELED', 'SKIPPED'])(
    'omits missing or unavailable ETA %s',
    (eta) => expect(nearbyArrival(vehicle(eta))).toBe('')
  )

  it('preserves supplied prediction status messages', () => {
    expect(nearbyArrival(vehicle('Stopped 2 stops away'))).toBe(
      'Stopped 2 stops away'
    )
    expect(nearbyArrival(vehicle('Arriving'))).toBe('Arriving')
  })

  it('keeps stopped vehicles without an arrival badge', () => {
    const feature = vehicle('a minute')
    feature.properties.status = 'STOPPED_AT'
    expect(nearbyArrival(feature)).toBe('')
  })

  it('uses the supplied commuter rail ETA and platform without inventing a departure time', () => {
    const feature = vehicle('2 minutes', 'CR-Lowell')
    feature.properties.platform_prediction = 'Track 7'
    expect(nearbyArrival(feature)).toBe('2 min · Track 7')
    feature.properties.stop_eta = '2:10 PM · Boarding · Track 7'
    expect(nearbyArrival(feature)).toBe('2:10 PM · Boarding · Track 7')
  })
})
