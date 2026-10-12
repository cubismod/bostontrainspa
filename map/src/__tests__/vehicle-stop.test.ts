import { describe, expect, it } from 'vitest'
import type { VehicleFeature } from '../types'
import { applyDelta } from '../vehicle-delta'
import {
  retainLastStop,
  vehicleLastStop,
  vehicleStopPrefix
} from '../vehicle-stop'
import { buildVehiclePopupContent } from '../markers'
import { createNearbyView } from '../nearby-view'
import { getUiStoreState } from '../ui-store'

const vehicle = (stop: string, status = 'IN_TRANSIT_TO'): VehicleFeature => ({
  id: 'vehicle-1',
  geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
  properties: { route: 'Red', direction: 0, stop, status }
})

describe('previous vehicle stop', () => {
  it('retains the departure stop through transit and arrival, then advances it', () => {
    const state = new Map<string, VehicleFeature>()
    const update = (feature: VehicleFeature): VehicleFeature =>
      applyDelta(state, { updated: { 'vehicle-1': feature }, removed: [] })[0]
    expect(
      vehicleLastStop(update(vehicle('Downtown Crossing', 'STOPPED_AT')))
    ).toBe('')
    expect(vehicleLastStop(update(vehicle('Park Street')))).toBe(
      'Downtown Crossing'
    )
    expect(vehicleLastStop(update(vehicle('Park Street', 'INCOMING_AT')))).toBe(
      'Downtown Crossing'
    )
    expect(vehicleLastStop(update(vehicle('Park Street', 'STOPPED_AT')))).toBe(
      ''
    )
    expect(vehicleLastStop(update(vehicle('Charles/MGH')))).toBe('Park Street')
    applyDelta(state, { updated: {}, removed: ['vehicle-1'] })
    expect(vehicleLastStop(update(vehicle('Charles/MGH')))).toBe('')
  })

  it('resets history on a route or direction change', () => {
    const previous = retainLastStop(
      vehicle('Park Street'),
      vehicle('Downtown Crossing')
    )
    for (const change of [{ route: 'Orange' }, { direction: 1 }]) {
      const next = vehicle('Charles/MGH')
      Object.assign(next.properties, change)
      expect(vehicleLastStop(retainLastStop(next, previous))).toBe('')
    }
  })

  it.each(['IN_TRANSIT_TO', 'INCOMING_AT'])(
    'provides the same previous stop to nearby and popup views for %s',
    (status) => {
      const feature = retainLastStop(
        vehicle('Park Street', status),
        vehicle('Downtown Crossing')
      )
      const view = createNearbyView(document.createElement('div'), () => [
        feature
      ])
      view.start({ lat: 42.36, lng: -71.06 })
      view.stop()
      expect(getUiStoreState().nearbyVehicles[0]).toMatchObject({
        stop: 'Park Street',
        stopPrefix: vehicleStopPrefix(status),
        lastStop: 'Downtown Crossing'
      })
      const popup = buildVehiclePopupContent(feature, [], false)
      const encoded = popup.match(/__popupState\('([^']+)'\)/)?.[1]
      expect(encoded).toBeTruthy()
      expect(JSON.parse(decodeURIComponent(encoded!))).toMatchObject({
        stopLabel: vehicleStopPrefix(status),
        lastStop: 'Downtown Crossing'
      })
    }
  )
})
