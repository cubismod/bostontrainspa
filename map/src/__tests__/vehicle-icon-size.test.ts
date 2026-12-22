import { describe, expect, it } from 'vitest'

import {
  DEFAULT_VEHICLE_ICON_SIZE,
  DYNAMIC_ICON_BASE_ZOOM,
  DYNAMIC_ICON_MAX_ZOOM,
  DYNAMIC_ICON_MIN_ZOOM,
  getDynamicZoomScale,
  quantizeIconZoom,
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

  describe('dynamic zoom sizing', () => {
    it('leaves sizes unchanged when disabled', () => {
      expect(
        scaleVehicleIconSize(28, 'large', { enabled: false, zoom: 18 })
      ).toBe(28)
      expect(scaleVehicleIconSize(28, 'large')).toBe(28)
    })

    it('matches the manual size at the default zoom and grows/shrinks with zoom', () => {
      const atBase = scaleVehicleIconSize(28, 'large', {
        enabled: true,
        zoom: DYNAMIC_ICON_BASE_ZOOM
      })
      const zoomedOut = scaleVehicleIconSize(28, 'large', {
        enabled: true,
        zoom: 11
      })
      const zoomedIn = scaleVehicleIconSize(28, 'large', {
        enabled: true,
        zoom: 16
      })

      expect(atBase).toBe(28)
      expect(zoomedOut).toBeLessThan(atBase)
      expect(zoomedIn).toBeGreaterThan(atBase)
    })

    it('clamps the zoom factor outside the supported zoom band', () => {
      expect(getDynamicZoomScale(DYNAMIC_ICON_MIN_ZOOM - 5)).toBe(
        getDynamicZoomScale(DYNAMIC_ICON_MIN_ZOOM)
      )
      expect(getDynamicZoomScale(DYNAMIC_ICON_MAX_ZOOM + 5)).toBe(
        getDynamicZoomScale(DYNAMIC_ICON_MAX_ZOOM)
      )
      expect(getDynamicZoomScale(Number.NaN)).toBe(1)
    })

    it('applies zoom scaling on top of the manually selected size', () => {
      const small = scaleVehicleIconSize(28, 'small', {
        enabled: true,
        zoom: 16
      })
      const large = scaleVehicleIconSize(28, 'large', {
        enabled: true,
        zoom: 16
      })
      const heading = scaleVehicleIconSize(36, 'large', {
        enabled: true,
        zoom: 16
      })

      expect(small).toBeLessThan(large)
      expect(heading).toBeGreaterThan(36)
      expect(
        scaleVehicleIconSize(28, 'small', {
          enabled: true,
          zoom: DYNAMIC_ICON_MIN_ZOOM - 3
        })
      ).toBeGreaterThanOrEqual(12)
      expect(
        scaleVehicleIconSize(36, 'large', {
          enabled: true,
          zoom: DYNAMIC_ICON_MAX_ZOOM + 3
        })
      ).toBeLessThanOrEqual(64)
    })

    it('quantizes zoom into half-level buckets and handles invalid values', () => {
      expect(quantizeIconZoom(13.2)).toBe(13)
      expect(quantizeIconZoom(13.3)).toBe(13.5)
      expect(quantizeIconZoom(Number.NaN)).toBe(DYNAMIC_ICON_BASE_ZOOM)
    })
  })
})
