import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  currentMarkers,
  handleMarkerPopupOpen,
  updateMarkers
} from '../marker-manager'
import type { VehicleFeature } from '../types'

const feature = (
  overrides: Partial<VehicleFeature['properties']> = {}
): VehicleFeature => ({
  id: 'veh-1',
  geometry: {
    type: 'Point',
    coordinates: [-71.0599, 42.3601]
  },
  properties: {
    route: 'Red',
    'marker-symbol': 'default',
    'marker-color': '#FA2D27',
    headsign: 'Alewife',
    status: 'IN_TRANSIT_TO',
    speed: 20,
    ...overrides
  }
})

describe('marker popup refresh', () => {
  beforeEach(() => {
    currentMarkers.clear()
  })

  it('refreshes an existing popup when its previous stop changes', () => {
    updateMarkers([
      feature({ stop: 'Park Street', last_stop: 'Downtown Crossing' })
    ])
    const marker = currentMarkers.get('veh-1')!
    handleMarkerPopupOpen(marker)
    updateMarkers([feature({ stop: 'Park Street', last_stop: 'Charles/MGH' })])
    handleMarkerPopupOpen(marker)
    const popup = decodeURIComponent(
      String(marker.getPopup()?.getContent() || '')
    )
    expect(popup).toContain('Charles/MGH')
    expect(popup).not.toContain('Downtown Crossing')
  })

  it('refreshes popup content for a newly created marker', () => {
    updateMarkers([feature()])

    const marker = currentMarkers.get('veh-1')
    expect(marker).toBeTruthy()
    marker?.setPopupContent('stale')

    handleMarkerPopupOpen(marker as any)

    const popupHtml = String(marker?.getPopup()?.getContent() || '')
    expect(popupHtml).toContain('window.__popupState(')
    expect(decodeURIComponent(popupHtml)).toContain('In Transit')
    expect(decodeURIComponent(popupHtml)).toContain('20 mph')
  })
})

describe('marker icon update optimization', () => {
  beforeEach(() => {
    currentMarkers.clear()
  })

  it('does not call setIcon when icon is unchanged', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!
    const spy = vi.spyOn(marker, 'setIcon')

    updateMarkers([feature()])

    expect(spy).not.toHaveBeenCalled()
  })

  it('does not emit marker moves for unchanged positions but moves updated coordinates', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!
    const move = vi.spyOn(marker, 'setLatLng')
    updateMarkers([feature({ speed: 21 })])
    expect(move).not.toHaveBeenCalled()
    const changed = feature()
    changed.geometry.coordinates = [-71.06, 42.361]
    updateMarkers([changed])
    expect(move).toHaveBeenCalledTimes(1)
  })

  it('calls setIcon when marker color changes', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!
    const spy = vi.spyOn(marker, 'setIcon')

    updateMarkers([feature({ 'marker-color': '#008150' })])

    expect(spy).toHaveBeenCalled()
  })
})

describe('popup content update optimization', () => {
  beforeEach(() => {
    currentMarkers.clear()
  })

  it('does not call setPopupContent when feature is unchanged', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!

    handleMarkerPopupOpen(marker)
    const spy = vi.spyOn(marker, 'setPopupContent')
    handleMarkerPopupOpen(marker)

    expect(spy).not.toHaveBeenCalled()
  })

  it('calls setPopupContent when feature status changes', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!

    handleMarkerPopupOpen(marker)
    updateMarkers([feature({ status: 'STOPPED_AT' })])

    const spy = vi.spyOn(marker, 'setPopupContent')
    handleMarkerPopupOpen(marker)

    expect(spy).toHaveBeenCalled()
  })
})
