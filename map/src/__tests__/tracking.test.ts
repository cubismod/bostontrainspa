import { describe, expect, it } from 'vitest'
import * as L from 'leaflet'

import {
  buildTrackedVehicleDisplay,
  chooseRandomTrackableTrain,
  getTrackedSpeed,
  getTrackedSpeedTier,
  getTrackedStatus,
  getTrackedStatusType,
  isRandomTrackableTrain,
  isTrackedVehiclePresent,
  setTrackedDisplayFromFeature,
  speedTierFromMph,
  updateTrackedOverlays
} from '../tracking'
import type { VehicleFeature } from '../types'

describe('buildTrackedVehicleDisplay', () => {
  it('uses the commuter line name in the tracking card', () => {
    const feature = {
      properties: { route: 'CR-Needham', headsign: 'Needham Heights' }
    } as VehicleFeature

    expect(buildTrackedVehicleDisplay(feature)?.label).toBe(
      'Needham Line to Needham Heights'
    )
    expect(feature.properties.route).toBe('CR-Needham')
  })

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
      label: 'Red Line to Alewife',
      status: 'South Station',
      statusType: 'IN_TRANSIT_TO',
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

    expect(display?.status).toBe('South Station')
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

    expect(getTrackedStatus()).toBe('Park Street')
    expect(getTrackedStatusType()).toBe('IN_TRANSIT_TO')
    expect(getTrackedSpeed()).toBe('22 mph')
    expect(getTrackedSpeedTier()).toBe('moderate')

    setTrackedDisplayFromFeature({
      properties: {
        status: 'STOPPED_AT',
        stop: 'Kendall/MIT',
        speed: 0
      }
    } as VehicleFeature)

    expect(getTrackedStatusType()).toBe('STOPPED_AT')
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

describe('isTrackedVehiclePresent', () => {
  const features = [
    {
      id: 'red-1',
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: 'Red' }
    },
    {
      id: 42,
      geometry: { type: 'Point', coordinates: [-71, 42] },
      properties: { route: 'Orange' }
    }
  ] as VehicleFeature[]

  it('returns true when a feature matches the tracked id', () => {
    expect(isTrackedVehiclePresent(features, 'red-1')).toBe(true)
  })

  it('matches numeric ids regardless of type coercion', () => {
    expect(isTrackedVehiclePresent(features, 42)).toBe(true)
    expect(isTrackedVehiclePresent(features, '42')).toBe(true)
  })

  it('returns false when the tracked vehicle is absent', () => {
    expect(isTrackedVehiclePresent(features, 'green-1')).toBe(false)
  })

  it('returns false when nothing is tracked', () => {
    expect(isTrackedVehiclePresent(features, null)).toBe(false)
    expect(isTrackedVehiclePresent([], 'red-1')).toBe(false)
  })
})

describe('updateTrackedOverlays', () => {
  it('uses #0066FF for a ferry halo even when the feed supplies marker-color', () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const map = L.map(container).setView([42.36, -71.05], 13)
    const marker = L.marker([42.36, -71.05]).addTo(map)
    const ferry = {
      geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
      properties: { route: 'Boat-F2H', 'marker-color': '#008EAA' }
    } as VehicleFeature

    updateTrackedOverlays(map, marker, ferry)

    const halos = Object.values(
      (map as unknown as { _layers: Record<string, L.Layer> })._layers
    ).filter(
      (layer): layer is L.CircleMarker => layer instanceof L.CircleMarker
    )
    expect(halos).toHaveLength(1)
    expect(halos[0].options.color).toBe('#0066FF')
    map.remove()
  })
})
