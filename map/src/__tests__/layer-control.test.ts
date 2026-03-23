import { describe, expect, it, beforeEach, vi, afterEach } from 'vitest'

import {
  checkAllVehicleLayersHidden,
  getLayerKeyFromDisplayName,
  isOffHours,
  shouldShowLayersWarning,
  shouldShowOffHoursWarning,
  updateLayersWarning,
  updateOffHoursWarning
} from '../layer-control'

describe('layer-control helpers', () => {
  beforeEach(() => {
    document.body.innerHTML =
      '<div id="map"></div><div id="layers-hidden-warning" class="hidden"></div>'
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
    expect(
      document
        .getElementById('layers-hidden-warning')
        ?.classList.contains('hidden')
    ).toBe(false)

    updateLayersWarning({ 'vehicles-red': true })
    expect(
      document
        .getElementById('layers-hidden-warning')
        ?.classList.contains('hidden')
    ).toBe(true)
  })

  it('computes warning visibility flags without DOM access', () => {
    expect(
      shouldShowLayersWarning({
        'vehicles-red': false,
        'vehicles-blue': false,
        'vehicles-green': false,
        'vehicles-orange': false,
        'vehicles-silver': false,
        'vehicles-commuter': false,
        'vehicles-amtrak': false
      })
    ).toBe(true)
    expect(shouldShowLayersWarning({ 'vehicles-red': true })).toBe(false)
  })
})

describe('isOffHours', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  // EST = UTC-5. Off-hours window is 01:30–05:00 ET, i.e. 06:30–10:00 UTC in winter.
  it('returns true between 1:30am and 5:00am Eastern Time', () => {
    const cases = [
      '2026-01-15T06:30:00Z', // 01:30 EST
      '2026-01-15T07:00:00Z', // 02:00 EST
      '2026-01-15T08:45:00Z', // 03:45 EST
      '2026-01-15T09:59:00Z' // 04:59 EST
    ]
    for (const iso of cases) {
      vi.setSystemTime(new Date(iso))
      expect(isOffHours(), `expected off-hours at ${iso}`).toBe(true)
    }
  })

  it('returns false outside off-hours window in Eastern Time', () => {
    const cases = [
      '2026-01-15T06:29:00Z', // 01:29 EST — just before window
      '2026-01-15T10:00:00Z', // 05:00 EST — boundary (exclusive)
      '2026-01-15T17:00:00Z', // 12:00 EST
      '2026-01-16T04:59:00Z', // 23:59 EST
      '2026-01-15T05:00:00Z' // 00:00 EST
    ]
    for (const iso of cases) {
      vi.setSystemTime(new Date(iso))
      expect(isOffHours(), `expected on-hours at ${iso}`).toBe(false)
    }
  })

  it('handles EDT (UTC-4) offset correctly in summer', () => {
    // EDT = UTC-4. 03:00 EDT = 07:00 UTC — should be off-hours
    vi.setSystemTime(new Date('2026-07-15T07:00:00Z'))
    expect(isOffHours()).toBe(true)

    // 05:00 EDT = 09:00 UTC — should be on-hours (boundary exclusive)
    vi.setSystemTime(new Date('2026-07-15T09:00:00Z'))
    expect(isOffHours()).toBe(false)
  })
})

describe('updateOffHoursWarning', () => {
  beforeEach(() => {
    document.body.innerHTML =
      '<div id="map"></div><div id="off-hours-warning" class="hidden"></div>'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the banner when 0 vehicles and off-hours', () => {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z')) // 03:00 EST
    updateOffHoursWarning(0)
    expect(
      document.getElementById('off-hours-warning')?.classList.contains('hidden')
    ).toBe(false)
  })

  it('computes off-hours warning visibility from input state', () => {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z'))
    expect(shouldShowOffHoursWarning(0)).toBe(true)
    expect(shouldShowOffHoursWarning(3)).toBe(false)
  })

  it('does not show when vehicles present even during off-hours', () => {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z')) // 03:00 EST
    updateOffHoursWarning(5)
    expect(
      document.getElementById('off-hours-warning')?.classList.contains('hidden')
    ).toBe(true)
  })

  it('does not show when 0 vehicles but outside off-hours', () => {
    vi.setSystemTime(new Date('2026-01-15T15:00:00Z')) // 10:00 EST
    updateOffHoursWarning(0)
    expect(
      document.getElementById('off-hours-warning')?.classList.contains('hidden')
    ).toBe(true)
  })

  it('removes an existing banner when vehicles appear', () => {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z')) // 03:00 EST
    updateOffHoursWarning(0)
    expect(
      document.getElementById('off-hours-warning')?.classList.contains('hidden')
    ).toBe(false)

    updateOffHoursWarning(3)
    expect(
      document.getElementById('off-hours-warning')?.classList.contains('hidden')
    ).toBe(true)
  })
})
