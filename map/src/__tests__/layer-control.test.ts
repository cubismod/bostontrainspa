import { describe, expect, it } from 'vitest'
import type * as L from 'leaflet'

import {
  createOverlayMaps,
  getLayerKeyFromDisplayName,
  getRouteLayerKeyForVehicleKey,
  getVehicleLayerKeyForRoute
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
    const ferryLabel = Object.keys(overlays).find(
      (label) => getLayerKeyFromDisplayName(label) === 'vehicles-boat'
    )
    expect(ferryLabel).toContain('background-color: #0066FF')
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
})
