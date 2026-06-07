import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  applyPredictionSummary,
  fetchPredictionViewsForStop,
  fetchPredictionViewsForFeature,
  formatPredictionEta,
  refreshPredictionForFeature,
  resetPredictionCache,
  resetStopNameCache,
  selectPredictionForFeature
} from '../predictions'
import type { VehicleFeature } from '../types'

const feature = (): VehicleFeature => ({
  id: 'veh-1',
  geometry: {
    type: 'Point',
    coordinates: [-71.0599, 42.3601]
  },
  properties: {
    route: 'Red',
    direction: 0,
    trip_id: 'trip-1',
    'marker-symbol': 'rail'
  }
})

describe('predictions', () => {
  beforeEach(() => {
    resetPredictionCache()
    resetStopNameCache()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('formats prediction ETAs as compact minute labels', () => {
    const now = new Date('2026-06-06T12:00:00-04:00').getTime()

    expect(formatPredictionEta('2026-06-06T12:00:20-04:00', now)).toBe('now')
    expect(formatPredictionEta('2026-06-06T12:01:00-04:00', now)).toBe('1 min')
    expect(formatPredictionEta('2026-06-06T12:04:20-04:00', now)).toBe('4 min')
  })

  it('selects the best matching future prediction for a vehicle', () => {
    const now = new Date('2026-06-06T12:00:00-04:00').getTime()

    const summary = selectPredictionForFeature(
      feature(),
      [
        {
          type: 'prediction',
          attributes: {
            arrival_time: '2026-06-06T12:05:00-04:00',
            direction_id: 1
          },
          relationships: {
            route: { data: { type: 'route', id: 'Orange' } },
            stop: { data: { type: 'stop', id: 'place-ogmnl' } }
          }
        },
        {
          type: 'prediction',
          attributes: {
            arrival_time: '2026-06-06T12:03:00-04:00',
            direction_id: 0
          },
          relationships: {
            route: { data: { type: 'route', id: 'Red' } },
            stop: { data: { type: 'stop', id: 'place-pktrm' } }
          }
        }
      ],
      'trip',
      now
    )

    expect(summary).toMatchObject({
      eta: '3 min',
      stopId: 'place-pktrm',
      routeId: 'Red',
      directionId: 0,
      source: 'trip'
    })
  })

  it('writes prediction display fields onto a feature', () => {
    const vehicle = feature()

    applyPredictionSummary(vehicle, {
      eta: '2 min',
      time: '2026-06-06T12:02:00-04:00',
      stopId: 'place-sstat',
      routeId: 'Red',
      directionId: 0,
      source: 'trip'
    })

    expect(vehicle.properties.prediction_eta).toBe('2 min')
    expect(vehicle.properties.prediction_stop_id).toBe('place-sstat')
    expect(vehicle.properties.prediction_source).toBe('trip')
  })

  it('fetches trip predictions and enriches the feature', async () => {
    const vehicle = feature()
    vi.spyOn(Date, 'now').mockReturnValue(
      new Date('2026-06-06T12:00:00-04:00').getTime()
    )
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          data: [
            {
              type: 'prediction',
              attributes: {
                arrival_time: '2026-06-06T12:02:00-04:00',
                direction_id: 0
              },
              relationships: {
                route: { data: { type: 'route', id: 'Red' } },
                stop: { data: { type: 'stop', id: 'place-sstat' } }
              }
            }
          ]
        })
      }))
    )

    await refreshPredictionForFeature('http://localhost:8000', vehicle)

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:8000/predictions?trip_id=trip-1'
    )
    expect(vehicle.properties.prediction_eta).toBe('2 min')
  })

  it('fetches per-vehicle prediction rows for the modal', async () => {
    const vehicle = feature()
    const now = new Date('2026-06-06T12:00:00-04:00').getTime()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/stop?')) {
          return {
            ok: true,
            json: async () => ({
              stop_id: 'Park Street',
              mbta_stop_id: 'place-pktrm',
              parent_stop_id: null,
              long: -71.062,
              lat: 42.356,
              platform_prediction: null
            })
          }
        }
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: 'prediction-1',
                type: 'prediction',
                attributes: {
                  arrival_time: '2026-06-06T12:04:00-04:00',
                  direction_id: 0,
                  status: 'On time'
                },
                relationships: {
                  route: { data: { type: 'route', id: 'Red' } },
                  stop: { data: { type: 'stop', id: 'place-pktrm' } },
                  trip: { data: { type: 'trip', id: 'trip-1' } }
                }
              }
            ],
            included: [
              {
                id: 'trip-1',
                type: 'trip',
                attributes: {
                  headsign: 'Ashmont'
                }
              }
            ]
          })
        }
      })
    )

    const rows = await fetchPredictionViewsForFeature(
      'http://localhost:8000',
      vehicle,
      now
    )

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:8000/predictions?trip_id=trip-1'
    )
    expect(rows).toEqual([
      {
        id: 'prediction-1',
        route: 'Red',
        headsign: 'Ashmont',
        stop: 'Park Street',
        eta: '4 min',
        source: 'prediction',
        detail: '12:04:00 PM | place-pktrm | Direction 0 | On time',
        updatedTime: '',
        context: 'vehicle'
      }
    ])
  })

  it('does not fetch predictions for vehicles without a trip id', async () => {
    const vehicle = feature()
    delete vehicle.properties.trip_id
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      fetchPredictionViewsForFeature('http://localhost:8000', vehicle)
    ).resolves.toEqual([])
    await expect(
      refreshPredictionForFeature('http://localhost:8000', vehicle)
    ).resolves.toBeNull()

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fetches stop prediction rows using latitude longitude and radius', async () => {
    const now = new Date('2026-06-06T12:00:00-04:00').getTime()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'prediction-stop-1',
              type: 'prediction',
              attributes: {
                arrival_time: '2026-06-06T12:06:00-04:00',
                direction_id: 1
              },
              relationships: {
                route: { data: { type: 'route', id: 'Green-B' } },
                stop: { data: { type: 'stop', id: '70503' } },
                trip: { data: { type: 'trip', id: 'green-trip' } }
              }
            }
          ]
        })
      }))
    )

    const rows = await fetchPredictionViewsForStop(
      'http://localhost:8000',
      {
        id: 'place-pktrm',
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
        headsignsByTripId: {
          'green-trip': 'Boston College'
        }
      },
      0.02,
      now
    )

    expect(fetch).toHaveBeenCalledWith(
      'http://localhost:8000/predictions?latitude=42.356&longitude=-71.062&radius=0.02'
    )
    expect(rows).toEqual([
      {
        id: 'prediction-stop-1',
        route: 'Green-B',
        headsign: 'Boston College',
        stop: 'Park Street',
        eta: '6 min',
        source: 'prediction',
        detail: '12:06:00 PM',
        updatedTime: '',
        context: 'stop'
      }
    ])
  })

  it('filters stop prediction rows to the derived stop routes', async () => {
    const now = new Date('2026-06-06T12:00:00-04:00').getTime()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'green-prediction',
              type: 'prediction',
              attributes: {
                arrival_time: '2026-06-06T12:06:00-04:00',
                direction_id: 1
              },
              relationships: {
                route: { data: { type: 'route', id: 'Green-B' } },
                stop: { data: { type: 'stop', id: '70503' } },
                trip: { data: { type: 'trip', id: 'green-trip' } }
              }
            },
            {
              id: 'red-prediction',
              type: 'prediction',
              attributes: {
                arrival_time: '2026-06-06T12:03:00-04:00',
                direction_id: 0
              },
              relationships: {
                route: { data: { type: 'route', id: 'Red' } },
                stop: { data: { type: 'stop', id: 'place-pktrm' } }
              }
            }
          ]
        })
      }))
    )

    const rows = await fetchPredictionViewsForStop(
      'http://localhost:8000',
      {
        id: 'place-pktrm',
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
        headsignsByTripId: {
          'green-trip': 'Boston College'
        }
      },
      0.02,
      now
    )

    expect(rows.map((row) => row.id)).toEqual(['green-prediction'])
  })
})
