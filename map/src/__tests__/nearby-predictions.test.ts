import { describe, expect, it } from 'vitest'

import { nearbyArrival, type PredictionResponse } from '../nearby-predictions'
import type { VehicleFeature } from '../types'

const now = Date.parse('2026-10-11T14:00:00-04:00')
const feature: VehicleFeature = {
  id: 'vehicle-1',
  geometry: { type: 'Point', coordinates: [-71, 42] },
  properties: { stop_id: 'stop-1', status: 'IN_TRANSIT_TO' }
}

function prediction(seconds: number, mode = 1): PredictionResponse {
  return {
    data: [
      {
        id: 'prediction-1',
        type: 'prediction',
        attributes: {
          arrival_time: new Date(now + seconds * 1000).toISOString(),
          departure_time: new Date(now + (seconds + 60) * 1000).toISOString()
        },
        relationships: {
          vehicle: { data: { id: 'vehicle-1' } },
          stop: { data: { id: 'stop-1' } },
          route: { data: { id: 'route-1' } }
        }
      }
    ],
    included: [
      { id: 'route-1', type: 'route', attributes: { type: mode } },
      { id: 'stop-1', type: 'stop', attributes: { platform_code: '7' } }
    ]
  }
}

describe('Nearby MBTA arrival display', () => {
  it('uses Now for buses and Arriving for subway through 30 seconds', () => {
    expect(nearbyArrival(feature, prediction(30, 3), now)).toBe('Now')
    expect(nearbyArrival(feature, prediction(30), now)).toBe('Arriving')
    expect(nearbyArrival(feature, prediction(31), now)).toBe('1 min')
  })

  it('rounds half minutes up', () => {
    expect(nearbyArrival(feature, prediction(89), now)).toBe('1 min')
    expect(nearbyArrival(feature, prediction(90), now)).toBe('2 min')
  })

  it.each([0, 1, 2, 3, 4])(
    'shows exactly ten minutes but hides longer predictions for route type %i',
    (mode) => {
      const response = prediction(600, mode)
      response.data[0].attributes.departure_time = new Date(
        now + 600000
      ).toISOString()
      expect(nearbyArrival(feature, response, now)).toBe(
        mode === 2 ? '2:10 PM · Track 7' : '10 min'
      )
      response.data[0].attributes.arrival_time = new Date(
        now + 601000
      ).toISOString()
      response.data[0].attributes.departure_time = new Date(
        now + 601000
      ).toISOString()
      expect(nearbyArrival(feature, response, now)).toBe('')
    }
  )

  it('also hides subway status messages when the known ETA exceeds ten minutes', () => {
    const response = prediction(601)
    response.data[0].attributes.status = 'Stopped 2 stops away'
    expect(nearbyArrival(feature, response, now)).toBe('')
  })

  it('shows Boarding only for stopped subway vehicles within 90 seconds', () => {
    const stopped = {
      ...feature,
      properties: { ...feature.properties, status: 'STOPPED_AT' }
    }
    expect(nearbyArrival(stopped, prediction(90), now)).toBe('Boarding')
    expect(nearbyArrival(stopped, prediction(91), now)).toBe('2 min')
    expect(nearbyArrival(stopped, prediction(30), now)).toBe('Arriving')
    expect(nearbyArrival(stopped, prediction(60, 3), now)).toBe('1 min')
  })

  it('shows subway prediction status ahead of countdown or departure checks', () => {
    const response = prediction(600)
    response.data[0].attributes.status = 'Stopped 2 stops away'
    response.data[0].attributes.departure_time = null
    expect(nearbyArrival(feature, response, now)).toBe('Stopped 2 stops away')
  })

  it('shows commuter rail departure in Eastern time with status and track', () => {
    const response = prediction(540, 2)
    response.data[0].attributes.status = 'Boarding'
    expect(nearbyArrival(feature, response, now)).toBe(
      '2:10 PM · Boarding · Track 7'
    )
  })

  it('omits absent, expired, cancelled and unboardable predictions', () => {
    expect(nearbyArrival(feature, { data: [] }, now)).toBe('')
    expect(nearbyArrival(feature, prediction(-1), now)).toBe('')
    const response = prediction(600)
    response.data[0].attributes.departure_time = null
    expect(nearbyArrival(feature, response, now)).toBe('')
    response.data[0].attributes.departure_time = new Date(
      now + 600000
    ).toISOString()
    response.data[0].attributes.schedule_relationship = 'CANCELLED'
    expect(nearbyArrival(feature, response, now)).toBe('')
  })

  it('matches the vehicle and its current stop instead of unrelated departures', () => {
    const response = prediction(600)
    response.data[0].relationships!.vehicle.data = { id: 'another-vehicle' }
    expect(nearbyArrival(feature, response, now)).toBe('')
    response.data[0].relationships!.vehicle.data = { id: 'vehicle-1' }
    response.data[0].relationships!.stop.data = { id: 'another-stop' }
    expect(nearbyArrival(feature, response, now)).toBe('')
  })

  it('accepts station predictions when the vehicle is at a child platform', () => {
    const platformFeature = {
      ...feature,
      properties: {
        ...feature.properties,
        parent_stop_id: 'station-1',
        status: 'STOPPED_AT'
      }
    }
    const response = prediction(60)
    response.data[0].relationships!.stop.data = { id: 'station-1' }
    expect(nearbyArrival(platformFeature, response, now)).toBe('Boarding')
  })
})
