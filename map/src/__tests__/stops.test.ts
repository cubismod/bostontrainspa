import { describe, expect, it } from 'vitest'

import { deriveStopsFromVehicleFeatures } from '../stops'
import type { VehicleFeature } from '../types'

function vehicle(overrides: Partial<VehicleFeature> = {}): VehicleFeature {
  return {
    id: 'veh-1',
    geometry: {
      type: 'Point',
      coordinates: [-71.06, 42.36]
    },
    properties: {
      route: 'Red',
      stop: 'Park Street',
      'stop-coordinates': [-71.062, 42.356],
      prediction_stop_id: 'place-pktrm',
      trip_id: 'trip-1',
      direction: 0,
      headsign: 'Ashmont',
      'marker-symbol': 'rail'
    },
    ...overrides
  }
}

describe('stops', () => {
  it('derives unique stops from vehicle stop coordinates', () => {
    const stops = deriveStopsFromVehicleFeatures([
      vehicle(),
      vehicle({
        id: 'veh-2',
        properties: {
          route: 'Green-B',
          stop: 'Park Street',
          'stop-coordinates': [-71.062, 42.356],
          prediction_stop_id: 'place-pktrm',
          direction: 1,
          headsign: 'Boston College',
          'marker-symbol': 'rail'
        }
      }),
      vehicle({
        id: 'veh-3',
        properties: {
          route: 'Orange',
          stop: 'North Station',
          'stop-coordinates': [-71.0613, 42.3656],
          direction: 0,
          headsign: 'Forest Hills',
          'marker-symbol': 'rail'
        }
      })
    ])

    expect(stops).toEqual([
      {
        id: 'north station:42.36560,-71.06130|Orange',
        name: 'North Station',
        mbtaStopId: 'north station:42.36560,-71.06130',
        parentStopId: null,
        lat: 42.3656,
        lng: -71.0613,
        platformPrediction: null,
        routeIds: ['Orange'],
        routeColors: ['#FD8A03'],
        headsignsByRouteDirection: {
          'Orange:0': 'Forest Hills'
        },
        headsignsByTripId: {}
      },
      {
        id: 'place-pktrm|Red',
        name: 'Park Street',
        mbtaStopId: 'place-pktrm',
        parentStopId: null,
        lat: 42.356,
        lng: -71.062,
        platformPrediction: null,
        routeIds: ['Red'],
        routeColors: ['#FA2D27'],
        headsignsByRouteDirection: {
          'Red:0': 'Ashmont'
        },
        headsignsByTripId: {
          'trip-1': 'Ashmont'
        }
      },
      {
        id: 'place-pktrm|Green-B',
        name: 'Park Street',
        mbtaStopId: 'place-pktrm',
        parentStopId: null,
        lat: 42.356,
        lng: -71.062,
        platformPrediction: null,
        routeIds: ['Green-B'],
        routeColors: ['#008150'],
        headsignsByRouteDirection: {
          'Green-B:1': 'Boston College'
        },
        headsignsByTripId: {}
      }
    ])
  })

  it('ignores vehicles without usable stop coordinates', () => {
    expect(
      deriveStopsFromVehicleFeatures([
        vehicle({
          properties: { stop: 'Park Street', 'marker-symbol': 'rail' }
        }),
        vehicle({
          properties: {
            stop: 'South Station',
            'stop-coordinates': [-71.055],
            'marker-symbol': 'rail'
          }
        }),
        vehicle({
          properties: {
            stop: 'Station entrance',
            'stop-coordinates': [-71.06, 42.36],
            'marker-symbol': 'building'
          }
        })
      ])
    ).toEqual([])
  })
})
