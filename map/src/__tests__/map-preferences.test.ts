import { beforeEach, describe, expect, it } from 'vitest'

import {
  getSavedAppTheme,
  getSavedBeta,
  getSavedClustering,
  getSavedColorMode,
  getSavedCustomAppThemeColor,
  getSavedDynamicZoomSizing,
  getSavedMapStyle,
  getSavedVehicleIconMode,
  getSavedVehicleIconSize,
  saveAppTheme,
  saveBeta,
  saveClustering,
  saveColorMode,
  saveCustomAppThemeColor,
  saveDynamicZoomSizing,
  saveMapStyle,
  saveVehicleIconMode,
  saveVehicleIconSize
} from '../map-preferences'

describe('map preferences cookie helpers', () => {
  beforeEach(() => {
    document.cookie = ''
  })

  it('returns null when map style cookie is missing or invalid', () => {
    expect(getSavedMapStyle()).toBeNull()
    document.cookie = 'map-style=invalid'
    expect(getSavedMapStyle()).toBeNull()
  })

  it('reads valid map style cookie values', () => {
    document.cookie = 'map-style=basic'
    expect(getSavedMapStyle()).toBe('basic')

    document.cookie = 'map-style=streets'
    expect(getSavedMapStyle()).toBe('streets')

    document.cookie = 'map-style=openstreetmap'
    expect(getSavedMapStyle()).toBe('openstreetmap')

    document.cookie = 'map-style=hybrid'
    expect(getSavedMapStyle()).toBe('hybrid')

    document.cookie = 'map-style=outdoor'
    expect(getSavedMapStyle()).toBe('outdoor')
  })

  it('returns null when color mode cookie is missing or invalid', () => {
    expect(getSavedColorMode()).toBeNull()
    document.cookie = 'map-color-mode=invalid'
    expect(getSavedColorMode()).toBeNull()
  })

  it('reads valid color mode cookie values', () => {
    document.cookie = 'map-color-mode=light'
    expect(getSavedColorMode()).toBe('light')

    document.cookie = 'map-color-mode=dark'
    expect(getSavedColorMode()).toBe('dark')
  })

  it('writes map style and color mode cookies', () => {
    saveMapStyle('streets')
    expect(document.cookie).toContain('map-style=streets')

    saveMapStyle('openstreetmap')
    expect(document.cookie).toContain('map-style=openstreetmap')

    saveMapStyle('hybrid')
    expect(document.cookie).toContain('map-style=hybrid')

    saveMapStyle('outdoor')
    expect(document.cookie).toContain('map-style=outdoor')

    saveColorMode('dark')
    expect(document.cookie).toContain('map-color-mode=dark')
  })

  it('reads and writes vehicle icon mode cookies', () => {
    expect(getSavedVehicleIconMode()).toBeNull()

    document.cookie = 'vehicle-icon-mode=invalid'
    expect(getSavedVehicleIconMode()).toBeNull()

    saveVehicleIconMode('triangle')
    expect(document.cookie).toContain('vehicle-icon-mode=triangle')
    expect(getSavedVehicleIconMode()).toBe('triangle')

    saveVehicleIconMode('vehicle')
    expect(document.cookie).toContain('vehicle-icon-mode=vehicle')
    expect(getSavedVehicleIconMode()).toBe('vehicle')

    saveVehicleIconMode('rounded')
    expect(document.cookie).toContain('vehicle-icon-mode=rounded')
    expect(getSavedVehicleIconMode()).toBe('rounded')
  })

  it('reads and writes vehicle icon size cookies', () => {
    expect(getSavedVehicleIconSize()).toBeNull()

    document.cookie = 'vehicle-icon-size=huge'
    expect(getSavedVehicleIconSize()).toBeNull()

    saveVehicleIconSize('small')
    expect(document.cookie).toContain('vehicle-icon-size=small')
    expect(getSavedVehicleIconSize()).toBe('small')

    saveVehicleIconSize('medium')
    expect(getSavedVehicleIconSize()).toBe('medium')

    saveVehicleIconSize('large')
    expect(document.cookie).toContain('vehicle-icon-size=large')
    expect(getSavedVehicleIconSize()).toBe('large')
  })

  it('reads and writes dynamic zoom sizing cookies', () => {
    expect(getSavedDynamicZoomSizing()).toBe(false)

    document.cookie = 'vehicle-zoom-sizing=invalid'
    expect(getSavedDynamicZoomSizing()).toBe(false)

    saveDynamicZoomSizing(true)
    expect(document.cookie).toContain('vehicle-zoom-sizing=enabled')
    expect(getSavedDynamicZoomSizing()).toBe(true)

    saveDynamicZoomSizing(false)
    expect(document.cookie).toContain('vehicle-zoom-sizing=disabled')
    expect(getSavedDynamicZoomSizing()).toBe(false)
  })

  it('reads and writes clustering cookies', () => {
    expect(getSavedClustering()).toBeNull()

    document.cookie = 'map-clustering=invalid'
    expect(getSavedClustering()).toBeNull()

    saveClustering('disabled')
    expect(document.cookie).toContain('map-clustering=disabled')
    expect(getSavedClustering()).toBe('disabled')

    saveClustering('enabled')
    expect(document.cookie).toContain('map-clustering=enabled')
    expect(getSavedClustering()).toBe('enabled')
  })

  it('reads and writes app theme cookies', () => {
    expect(getSavedAppTheme()).toBeNull()

    document.cookie = 'app-theme=invalid'
    expect(getSavedAppTheme()).toBeNull()

    saveAppTheme({ mode: 'preset', preset: 'commuter_rail' })
    expect(document.cookie).toContain('app-theme=preset:commuter_rail')
    expect(getSavedAppTheme()).toEqual({
      mode: 'preset',
      preset: 'commuter_rail'
    })

    saveAppTheme({ mode: 'custom' })
    expect(document.cookie).toContain('app-theme=custom')
    expect(getSavedAppTheme()).toEqual({ mode: 'custom' })
  })

  it('reads and writes normalized custom app theme colors', () => {
    expect(getSavedCustomAppThemeColor()).toBeNull()

    document.cookie = 'app-theme-custom-color=invalid'
    expect(getSavedCustomAppThemeColor()).toBeNull()

    saveCustomAppThemeColor('#abc')
    expect(document.cookie).toContain('app-theme-custom-color=#AABBCC')
    expect(getSavedCustomAppThemeColor()).toBe('#AABBCC')
  })

  it('reads and writes beta cookies', () => {
    expect(getSavedBeta()).toBeNull()

    document.cookie = 'beta=invalid'
    expect(getSavedBeta()).toBeNull()

    saveBeta(true)
    expect(document.cookie).toContain('beta=true')
    expect(getSavedBeta()).toBe('true')

    saveBeta(false)
    expect(document.cookie).toContain('beta=false')
    expect(getSavedBeta()).toBe('false')
  })
})
