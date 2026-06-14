import * as L from 'leaflet'
import { describe, expect, it, beforeEach } from 'vitest'

import {
  clearIconCache,
  createIconForFeature,
  getVehicleIconMode,
  getIconName,
  buildVehiclePopupContent,
  setVehicleIconMode,
  withRouteAlignedBearing
} from '../markers'
import type { VehicleFeature } from '../types'

beforeEach(() => {
  setVehicleIconMode('vehicle')
  clearIconCache()
})

describe('getIconName', () => {
  it('returns rail-metro-red for red marker color', () => {
    expect(getIconName({ 'marker-color': '#FA2D27' })).toBe('rail-metro-red')
  })

  it('returns rail-metro-blue for blue marker color', () => {
    expect(getIconName({ 'marker-color': '#2F5DA6' })).toBe('rail-metro-blue')
  })

  it('returns rail-light for green marker color', () => {
    expect(getIconName({ 'marker-color': '#008150' })).toBe('rail-light')
  })

  it('returns rail-metro-orange for orange marker color', () => {
    expect(getIconName({ 'marker-color': '#FD8A03' })).toBe('rail-metro-orange')
  })

  it('returns rail for commuter rail marker color', () => {
    expect(getIconName({ 'marker-color': '#7B388C' })).toBe('rail')
  })

  it('returns rail-amtrak for Amtrak routes', () => {
    expect(getIconName({ route: 'Amtrak' })).toBe('rail-amtrak')
    expect(getIconName({ route: 'Acela Express' })).toBe('rail-amtrak')
    expect(getIconName({ route: 'Northeast Regional' })).toBe('rail-amtrak')
  })

  it('returns bus-silver for Silver Line', () => {
    expect(getIconName({ route: 'SL1' })).toBe('bus-silver')
  })

  it('returns bus-yellow as default', () => {
    expect(getIconName({})).toBe('bus-yellow')
  })
})

describe('createIconForFeature caching', () => {
  const createTestFeature = (
    overrides: Partial<VehicleFeature['properties']> = {}
  ): VehicleFeature => ({
    id: 'test-1',
    geometry: {
      type: 'Point',
      coordinates: [-71.0599, 42.3601]
    },
    properties: {
      route: 'Red',
      'marker-symbol': 'default',
      'marker-color': '#FA2D27',
      status: 'IN_TRANSIT_TO',
      stop: 'Park Street',
      ...overrides
    }
  })

  it('should return cached icon for same feature parameters', () => {
    const feature1 = createTestFeature()
    const feature2 = createTestFeature()

    const icon1 = createIconForFeature(feature1)
    const icon2 = createIconForFeature(feature2)

    expect(icon1).toBe(icon2)
  })

  it('should return different icons for different marker colors', () => {
    const redFeature = createTestFeature({
      'marker-color': '#FA2D27',
      route: 'Red'
    })
    const blueFeature = createTestFeature({
      'marker-color': '#2F5DA6',
      route: 'Blue'
    })

    const redIcon = createIconForFeature(redFeature)
    const blueIcon = createIconForFeature(blueFeature)

    expect(redIcon).not.toBe(blueIcon)
  })

  it('should return different icons for different marker symbols', () => {
    const busFeature = createTestFeature({ 'marker-symbol': 'bus' })
    const defaultFeature = createTestFeature({ 'marker-symbol': 'default' })

    const busIcon = createIconForFeature(busFeature)
    const defaultIcon = createIconForFeature(defaultFeature)

    expect(busIcon).not.toBe(defaultIcon)
  })

  it('should return null for building markers', () => {
    const buildingFeature = createTestFeature({ 'marker-symbol': 'building' })

    const icon = createIconForFeature(buildingFeature)

    expect(icon).toBeNull()
  })

  it('should return different icons for different routes', () => {
    const redFeature = createTestFeature({
      route: 'Red',
      'marker-color': '#FA2D27'
    })
    const greenFeature = createTestFeature({
      route: 'Green',
      'marker-color': '#008150'
    })

    const redIcon = createIconForFeature(redFeature)
    const greenIcon = createIconForFeature(greenFeature)

    expect(redIcon).not.toBe(greenIcon)
  })

  it('should return different icons for Amtrak routes', () => {
    const amtrakFeature = createTestFeature({ route: 'Amtrak' })
    const redFeature = createTestFeature({
      route: 'Red',
      'marker-color': '#FA2D27'
    })

    const amtrakIcon = createIconForFeature(amtrakFeature)
    const redIcon = createIconForFeature(redFeature)

    expect(amtrakIcon).not.toBe(redIcon)
  })

  it('should return different icons for Acela routes', () => {
    const aceaFeature = createTestFeature({ route: 'Acela Express' })
    const redFeature = createTestFeature({
      route: 'Red',
      'marker-color': '#FA2D27'
    })

    const aceaIcon = createIconForFeature(aceaFeature)
    const redIcon = createIconForFeature(redFeature)

    expect(aceaIcon).not.toBe(redIcon)
  })

  it('should return different icons for Northeast Regional routes', () => {
    const neFeature = createTestFeature({ route: 'Northeast Regional' })
    const redFeature = createTestFeature({
      route: 'Red',
      'marker-color': '#FA2D27'
    })

    const neIcon = createIconForFeature(neFeature)
    const redIcon = createIconForFeature(redFeature)

    expect(neIcon).not.toBe(redIcon)
  })

  it('should return different icons for Silver Line routes', () => {
    const slFeature = createTestFeature({ route: 'SL1' })
    const redFeature = createTestFeature({
      route: 'Red',
      'marker-color': '#FA2D27'
    })

    const slIcon = createIconForFeature(slFeature)
    const redIcon = createIconForFeature(redFeature)

    expect(slIcon).not.toBe(redIcon)
  })

  it('creates colored triangle icons using vehicle bearing', () => {
    setVehicleIconMode('triangle')
    const triangleFeature = createTestFeature({ bearing: 135 })

    const icon = createIconForFeature(triangleFeature) as L.DivIcon

    expect(getVehicleIconMode()).toBe('triangle')
    expect(icon.options.className).toBe('vehicle-triangle-icon')
    expect(String(icon.options.html)).toContain('--vehicle-icon-color: #FA2D27')
    expect(String(icon.options.html)).toContain(
      '--vehicle-icon-bearing: 135deg'
    )
  })

  it('flips triangle bearings that point opposite the next stop', () => {
    setVehicleIconMode('triangle')
    const triangleFeature = createTestFeature({
      bearing: 270,
      'stop-coordinates': [-71.0499, 42.3601]
    })

    const icon = createIconForFeature(triangleFeature) as L.DivIcon

    expect(String(icon.options.html)).toContain('--vehicle-icon-bearing: 90deg')
  })

  it('keeps triangle bearings when stop coordinates are null', () => {
    setVehicleIconMode('triangle')
    const triangleFeature = createTestFeature({
      bearing: 270,
      'stop-coordinates': null
    })

    const icon = createIconForFeature(triangleFeature) as L.DivIcon

    expect(String(icon.options.html)).toContain(
      '--vehicle-icon-bearing: 270deg'
    )
  })

  it('keeps explicit vehicle bearings instead of replacing them with route geometry', () => {
    const feature = createTestFeature({ bearing: 180 })

    const aligned = withRouteAlignedBearing(feature, L.latLng(42.3601, -71.06))

    expect(aligned.properties.bearing).toBe(180)
  })
})

describe('vehicle popup rendering', () => {
  it('renders Alpine-driven popup template with action hooks', () => {
    const feature: VehicleFeature = {
      id: '1234',
      geometry: {
        type: 'Point',
        coordinates: [-71.0599, 42.3601]
      },
      properties: {
        route: 'Red',
        status: 'IN_TRANSIT_TO',
        stop: 'Park Street',
        stop_eta: '3 min',
        headsign: 'Alewife',
        'marker-symbol': 'rail',
        'marker-color': '#FA2D27'
      }
    }

    const html = buildVehiclePopupContent(feature, [], false)

    expect(html).toContain('x-data="window.__popupState(')
    expect(html).toContain('x-html="routeBadge"')
    expect(html).toContain('data-action="track-vehicle"')
    expect(html).toContain(':data-vehicle-id="id"')
  })

  it('escapes apostrophes in encoded popup state', () => {
    const feature: VehicleFeature = {
      id: '1234',
      geometry: {
        type: 'Point',
        coordinates: [-71.0599, 42.3601]
      },
      properties: {
        route: 'Red',
        status: 'IN_TRANSIT_TO',
        stop: "O'Brien Station",
        headsign: "O'Brien",
        'marker-symbol': 'rail',
        'marker-color': '#FA2D27'
      }
    }

    const html = buildVehiclePopupContent(feature, [], false)

    expect(html).toContain('%27')
  })
})
