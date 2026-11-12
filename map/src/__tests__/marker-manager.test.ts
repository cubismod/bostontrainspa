import * as L from 'leaflet'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { shapesLayerGroups } from '../layer-groups'
import { setVehicleIconMode } from '../markers'
import {
  currentMarkers,
  handleMarkerPopupOpen,
  updateMarkers
} from '../marker-manager'
import type { VehicleFeature } from '../types'

beforeEach(() => {
  updateMarkers([])
  setVehicleIconMode('vehicle')
})

afterEach(() => {
  vi.restoreAllMocks()
  shapesLayerGroups.red.clearLayers()
})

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

describe('marker position updates', () => {
  it('does not emit move events for an unchanged fleet snapshot', () => {
    const fleet = Array.from({ length: 1000 }, (_, id) => ({
      ...feature(),
      id: String(id)
    }))
    updateMarkers(fleet)
    const onMove = vi.fn()
    for (const marker of currentMarkers.values()) marker.on('move', onMove)

    updateMarkers(fleet.map((vehicle) => ({ ...vehicle })))

    expect(currentMarkers.size).toBe(1000)
    expect(onMove).not.toHaveBeenCalled()
  })

  it('moves only the vehicle whose coordinates changed', () => {
    const stationary = { ...feature(), id: 'stationary' }
    updateMarkers([feature(), stationary])
    const movingMarker = currentMarkers.get('veh-1')!
    const onMove = vi.fn()
    const onStationaryMove = vi.fn()
    movingMarker.on('move', onMove)
    currentMarkers.get('stationary')!.on('move', onStationaryMove)
    const moved = feature()
    moved.geometry.coordinates = [-71.06, 42.37]

    updateMarkers([moved, stationary])

    expect(movingMarker.getLatLng()).toEqual(L.latLng(42.37, -71.06))
    expect(onMove).toHaveBeenCalledTimes(1)
    expect(onStationaryMove).not.toHaveBeenCalled()
  })

  it('catches up a frozen popup marker even when the feed position is unchanged', () => {
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!
    const onMove = vi.fn()
    marker.on('move', onMove)
    const moved = feature({ speed: 30 })
    moved.geometry.coordinates = [-71.06, 42.37]

    updateMarkers([moved], 'veh-1')
    expect(onMove).not.toHaveBeenCalled()
    handleMarkerPopupOpen(marker)
    expect(
      decodeURIComponent(String(marker.getPopup()?.getContent()))
    ).toContain('30 mph')

    updateMarkers([moved])

    expect(marker.getLatLng()).toEqual(L.latLng(42.37, -71.06))
    expect(onMove).toHaveBeenCalledTimes(1)
  })
})

describe('marker bearing work', () => {
  it('skips route geometry for vehicle icons', () => {
    const scan = vi.spyOn(shapesLayerGroups.red, 'eachLayer')

    updateMarkers([feature()])
    updateMarkers([feature({ speed: 30 })])

    expect(scan).not.toHaveBeenCalled()
  })

  it('skips route geometry for arrows with a supplied bearing', () => {
    setVehicleIconMode('triangle')
    const scan = vi.spyOn(shapesLayerGroups.red, 'eachLayer')

    updateMarkers([feature({ bearing: 135 })])

    expect(scan).not.toHaveBeenCalled()
    const icon = currentMarkers.get('veh-1')!.getIcon() as L.DivIcon
    expect(icon.options.html).toContain('--vehicle-icon-bearing: 135deg')
  })

  it('aligns arrows without a supplied bearing when switching icon modes', () => {
    shapesLayerGroups.red.addLayer(
      L.polyline([
        [42.3601, -71.07],
        [42.3601, -71.05]
      ])
    )
    updateMarkers([feature()])
    const marker = currentMarkers.get('veh-1')!
    const onMove = vi.fn()
    marker.on('move', onMove)
    const scan = vi.spyOn(shapesLayerGroups.red, 'eachLayer')

    setVehicleIconMode('triangle')
    updateMarkers([feature()])

    expect(scan).toHaveBeenCalledTimes(1)
    expect((marker.getIcon() as L.DivIcon).options.html).toContain(
      '--vehicle-icon-bearing: 90deg'
    )
    expect(onMove).not.toHaveBeenCalled()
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
