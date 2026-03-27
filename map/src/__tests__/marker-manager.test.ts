import { beforeEach, describe, expect, it } from 'vitest'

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
