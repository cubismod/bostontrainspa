import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VEHICLE_ICON_SIZE,
  scaleVehicleIconSize,
  VEHICLE_ICON_SIZE_STYLES
} from '../vehicle-icon-size'

describe('vehicle icon size preference', () => {
  it('defaults to the existing large marker size', () => {
    expect(DEFAULT_VEHICLE_ICON_SIZE).toBe('large')
    expect(scaleVehicleIconSize(28, 'large')).toBe(28)
  })

  it('offers three directly selectable sizes in order', () => {
    expect(VEHICLE_ICON_SIZE_STYLES.map((style) => style.size)).toEqual([
      'small',
      'medium',
      'large'
    ])
  })

  it('scales small and medium markers between the floor and the default', () => {
    const large = scaleVehicleIconSize(28, 'large')
    const medium = scaleVehicleIconSize(28, 'medium')
    const small = scaleVehicleIconSize(28, 'small')

    expect(small).toBeLessThan(medium)
    expect(medium).toBeLessThan(large)
    expect(small).toBeGreaterThan(0)
  })
})
