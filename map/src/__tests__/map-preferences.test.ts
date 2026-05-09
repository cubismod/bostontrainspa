import { beforeEach, describe, expect, it } from 'vitest'

import {
  getSavedClustering,
  getSavedColorMode,
  getSavedMapStyle,
  getSavedVehicleIconMode,
  saveClustering,
  saveColorMode,
  saveMapStyle,
  saveVehicleIconMode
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
})
