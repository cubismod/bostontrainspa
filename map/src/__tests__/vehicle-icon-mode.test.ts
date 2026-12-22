import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VEHICLE_ICON_MODE,
  isVehicleHeadingMode,
  VEHICLE_ICON_STYLES
} from '../vehicle-icon-mode'

describe('vehicle icon styles', () => {
  it('starts on standard vehicle icons', () => {
    expect(DEFAULT_VEHICLE_ICON_MODE).toBe('vehicle')
  })

  it('offers each style as a directly selectable tile', () => {
    expect(VEHICLE_ICON_STYLES).toEqual([
      {
        mode: 'vehicle',
        buttonId: 'use-vehicle-icons',
        label: 'Icons',
        name: 'Standard vehicle icons',
        symbol: 'directions_subway'
      },
      {
        mode: 'triangle',
        buttonId: 'use-direction-arrows',
        label: 'Arrows',
        name: 'Directional arrows',
        symbol: 'navigation'
      },
      {
        mode: 'rounded',
        buttonId: 'use-rounded-rectangles',
        label: 'Rounded',
        name: 'Rounded rectangles',
        symbol: 'crop_landscape'
      }
    ])
  })

  it('treats arrows and rounded rectangles as heading-aware styles', () => {
    expect(isVehicleHeadingMode('vehicle')).toBe(false)
    expect(isVehicleHeadingMode('triangle')).toBe(true)
    expect(isVehicleHeadingMode('rounded')).toBe(true)
  })
})
