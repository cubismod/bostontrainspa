import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest'

import {
  checkAllVehicleLayersHidden,
  getLayerKeyFromDisplayName,
  isOffHours,
  updateLayersWarning,
  updateOffHoursWarning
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

describe('isOffHours', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns true between 1:30am and 5:00am', () => {
    const cases = ['01:30', '02:00', '03:45', '04:59']
    for (const time of cases) {
      const [h, m] = time.split(':').map(Number)
      const date = new Date()
      date.setHours(h, m, 0, 0)
      vi.setSystemTime(date)
      expect(isOffHours(), `expected off-hours at ${time}`).toBe(true)
    }
  })

  it('returns false outside off-hours window', () => {
    const cases = ['01:29', '05:00', '12:00', '23:59', '00:00']
    for (const time of cases) {
      const [h, m] = time.split(':').map(Number)
      const date = new Date()
      date.setHours(h, m, 0, 0)
      vi.setSystemTime(date)
      expect(isOffHours(), `expected on-hours at ${time}`).toBe(false)
    }
  })
})

describe('updateOffHoursWarning', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="map"></div>'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the banner when 0 vehicles and off-hours', () => {
    const date = new Date()
    date.setHours(3, 0, 0, 0)
    vi.setSystemTime(date)

    updateOffHoursWarning(0)
    expect(document.getElementById('off-hours-warning')).not.toBeNull()
  })

  it('does not show when vehicles present even during off-hours', () => {
    const date = new Date()
    date.setHours(3, 0, 0, 0)
    vi.setSystemTime(date)

    updateOffHoursWarning(5)
    expect(document.getElementById('off-hours-warning')).toBeNull()
  })

  it('does not show when 0 vehicles but outside off-hours', () => {
    const date = new Date()
    date.setHours(10, 0, 0, 0)
    vi.setSystemTime(date)

    updateOffHoursWarning(0)
    expect(document.getElementById('off-hours-warning')).toBeNull()
  })

  it('removes an existing banner when vehicles appear', () => {
    const date = new Date()
    date.setHours(3, 0, 0, 0)
    vi.setSystemTime(date)

    updateOffHoursWarning(0)
    expect(document.getElementById('off-hours-warning')).not.toBeNull()

    updateOffHoursWarning(3)
    expect(document.getElementById('off-hours-warning')).toBeNull()
  })
})
