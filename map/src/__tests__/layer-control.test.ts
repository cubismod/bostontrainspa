import { describe, expect, it, beforeEach } from 'vitest'

import {
  checkAllVehicleLayersHidden,
  getLayerKeyFromDisplayName,
  updateLayersWarning
} from '../layer-control'

describe('layer-control helpers', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>'
  })

  it('maps overlay labels to internal keys', () => {
    expect(getLayerKeyFromDisplayName('🟥 Red Line')).toBe('vehicles-red')
    expect(getLayerKeyFromDisplayName('🟣 Commuter Rail Routes')).toBe(
      'routes-commuter'
    )
    expect(getLayerKeyFromDisplayName('Unknown')).toBeUndefined()
  })

  it('detects when all vehicle layers are hidden', () => {
    expect(
      checkAllVehicleLayersHidden({
        'vehicles-red': false,
        'vehicles-blue': false,
        'vehicles-green': false,
        'vehicles-orange': false,
        'vehicles-silver': false,
        'vehicles-commuter': false,
        'vehicles-amtrak': false
      })
    ).toBe(true)

    expect(checkAllVehicleLayersHidden({ 'vehicles-red': true })).toBe(false)
  })

  it('creates and removes the hidden layers warning', () => {
    const allHidden = {
      'vehicles-red': false,
      'vehicles-blue': false,
      'vehicles-green': false,
      'vehicles-orange': false,
      'vehicles-silver': false,
      'vehicles-commuter': false,
      'vehicles-amtrak': false
    }

    updateLayersWarning(allHidden)
    expect(document.getElementById('layers-hidden-warning')).not.toBeNull()

    updateLayersWarning({ 'vehicles-red': true })
    expect(document.getElementById('layers-hidden-warning')).toBeNull()
  })
})
