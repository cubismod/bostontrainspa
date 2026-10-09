import { describe, expect, it, vi, afterEach } from 'vitest'
import type * as L from 'leaflet'

import {
  checkAllVehicleLayerGroupsHidden,
  checkAllVehicleLayersHidden,
  createOverlayMaps,
  getLayerKeyFromDisplayName,
  getRouteLayerKeyForVehicleKey,
  getVehicleLayerKeyForRoute,
  isOffHours,
  shouldShowOffHoursWarning
} from '../layer-control'

describe('layer-control helpers', () => {
  it('maps overlay labels to internal keys', () => {
    expect(getLayerKeyFromDisplayName('🟥 Red Line')).toBe('vehicles-red')
    expect(getLayerKeyFromDisplayName('⛴️ Ferry')).toBe('vehicles-boat')
    expect(getLayerKeyFromDisplayName('🔴 Red Line Routes')).toBeUndefined()
    expect(
      getLayerKeyFromDisplayName('🟣 Commuter Rail Routes')
    ).toBeUndefined()
    expect(getLayerKeyFromDisplayName('Unknown')).toBeUndefined()
  })

  it('combines vehicle and shape toggles into single entries', () => {
    const layerGroups = {
      red: {} as L.LayerGroup,
      blue: {} as L.LayerGroup,
      green: {} as L.LayerGroup,
      orange: {} as L.LayerGroup,
      silver: {} as L.LayerGroup,
      boat: {} as L.LayerGroup,
      commuter: {} as L.LayerGroup,
      amtrak: {} as L.LayerGroup
    }
    const shapesLayerGroups = {
      red: {} as L.LayerGroup,
      blue: {} as L.LayerGroup,
      green: {} as L.LayerGroup,
      orange: {} as L.LayerGroup,
      silver: {} as L.LayerGroup,
      boat: {} as L.LayerGroup,
      commuter: {} as L.LayerGroup
    }
    const overlays = createOverlayMaps(layerGroups, shapesLayerGroups)
    expect(Object.keys(overlays)).toHaveLength(8)
    expect(Object.keys(overlays).some((k) => /Routes$/.test(k))).toBe(false)
    expect(
      Object.entries(overlays).find(
        ([label]) => getLayerKeyFromDisplayName(label) === 'vehicles-red'
      )?.[1]
    ).toBe(layerGroups.red)
    expect(
      Object.entries(overlays).find(
        ([label]) => getLayerKeyFromDisplayName(label) === 'vehicles-boat'
      )?.[1]
    ).toBe(layerGroups.boat)
    expect(Object.keys(overlays).map(getLayerKeyFromDisplayName)).toEqual([
      'vehicles-red',
      'vehicles-blue',
      'vehicles-green',
      'vehicles-orange',
      'vehicles-silver',
      'vehicles-boat',
      'vehicles-commuter',
      'vehicles-amtrak'
    ])
  })

  it('maps vehicle keys to their shapes keys', () => {
    expect(getRouteLayerKeyForVehicleKey('vehicles-red')).toBe('routes-red')
    expect(getRouteLayerKeyForVehicleKey('vehicles-boat')).toBe('routes-boat')
    expect(getRouteLayerKeyForVehicleKey('vehicles-commuter')).toBe(
      'routes-commuter'
    )
    expect(getRouteLayerKeyForVehicleKey('vehicles-amtrak')).toBeUndefined()
    expect(getRouteLayerKeyForVehicleKey('routes-red')).toBeUndefined()
  })

  it('maps tracked vehicle routes to vehicle layer keys', () => {
    expect(getVehicleLayerKeyForRoute('Red')).toBe('vehicles-red')
    expect(getVehicleLayerKeyForRoute('Green-D')).toBe('vehicles-green')
    expect(getVehicleLayerKeyForRoute('SL1')).toBe('vehicles-silver')
    expect(getVehicleLayerKeyForRoute('CR-Worcester')).toBe('vehicles-commuter')
    expect(getVehicleLayerKeyForRoute('Boat-F2H')).toBe('vehicles-boat')
    expect(getVehicleLayerKeyForRoute('Acela')).toBe('vehicles-amtrak')
  })

  it('detects when all vehicle layers are hidden', () => {
    expect(
      checkAllVehicleLayersHidden({
        'vehicles-red': false,
        'vehicles-blue': false,
        'vehicles-green': false,
        'vehicles-orange': false,
        'vehicles-silver': false,
        'vehicles-boat': false,
        'vehicles-commuter': false,
        'vehicles-amtrak': false
      })
    ).toBe(true)

    expect(checkAllVehicleLayersHidden({ 'vehicles-red': true })).toBe(false)
  })

  it('detects visible vehicle layers from the actual map state', () => {
    const visibleLayer = {} as L.LayerGroup
    const hiddenLayer = {} as L.LayerGroup
    const map = {
      hasLayer: vi.fn((layer: L.LayerGroup) => layer === visibleLayer)
    } as unknown as L.Map

    expect(
      checkAllVehicleLayerGroupsHidden(map, {
        red: hiddenLayer,
        blue: visibleLayer
      })
    ).toBe(false)

    expect(map.hasLayer).toHaveBeenCalledWith(visibleLayer)
  })

  it('detects when no vehicle layer groups are on the map', () => {
    const map = {
      hasLayer: vi.fn(() => false)
    } as unknown as L.Map

    expect(
      checkAllVehicleLayerGroupsHidden(map, {
        red: {} as L.LayerGroup,
        blue: {} as L.LayerGroup
      })
    ).toBe(true)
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

describe('off-hours warning visibility', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('computes off-hours warning visibility from input state', () => {
    vi.setSystemTime(new Date('2026-01-15T08:00:00Z'))
    expect(shouldShowOffHoursWarning(0)).toBe(true)
    expect(shouldShowOffHoursWarning(3)).toBe(false)
  })
})
