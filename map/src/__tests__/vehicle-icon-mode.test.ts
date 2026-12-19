import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VEHICLE_ICON_MODE,
  isVehicleHeadingMode,
  nextVehicleIconMode,
  vehicleIconToggleLabelFor,
  vehicleIconToggleTextFor
} from '../vehicle-icon-mode'

describe('vehicle icon mode cycle', () => {
  it('starts on standard vehicle icons', () => {
    expect(DEFAULT_VEHICLE_ICON_MODE).toBe('vehicle')
  })

  it('cycles from icons to arrows to rounded rectangles and back', () => {
    expect(nextVehicleIconMode('vehicle')).toBe('triangle')
    expect(nextVehicleIconMode('triangle')).toBe('rounded')
    expect(nextVehicleIconMode('rounded')).toBe('vehicle')
  })

  it('names the next style in the toggle label and button text', () => {
    expect(vehicleIconToggleLabelFor('vehicle')).toBe('Use Direction Arrows')
    expect(vehicleIconToggleTextFor('vehicle')).toBe('Arrows')
    expect(vehicleIconToggleLabelFor('triangle')).toBe('Use Rounded Rectangles')
    expect(vehicleIconToggleTextFor('triangle')).toBe('Rounded')
    expect(vehicleIconToggleLabelFor('rounded')).toBe('Use Vehicle Icons')
    expect(vehicleIconToggleTextFor('rounded')).toBe('Icons')
  })

  it('treats arrows and rounded rectangles as heading-aware styles', () => {
    expect(isVehicleHeadingMode('vehicle')).toBe(false)
    expect(isVehicleHeadingMode('triangle')).toBe(true)
    expect(isVehicleHeadingMode('rounded')).toBe(true)
  })
})
