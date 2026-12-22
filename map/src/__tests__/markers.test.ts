import * as L from 'leaflet'
import { describe, expect, it, beforeEach, vi } from 'vitest'

import {
  clearIconCache,
  createIconForFeature,
  getVehicleIconMode,
  getVehicleRenderState,
  getIconName,
  isPrideVehicle,
  isHolidayVehicle,
  PRIDE_VEHICLE_POPUP_DESCRIPTION,
  buildVehiclePopupContent,
  setDynamicZoomIconSizing,
  setVehicleIconMode,
  setVehicleIconSizePreference,
  setVehicleIconZoom,
  withRouteAlignedBearing
} from '../markers'
import { DYNAMIC_ICON_BASE_ZOOM } from '../vehicle-icon-size'
import type { VehicleFeature } from '../types'
import { getShapesLayerGroupForRoute } from '../layer-groups'

beforeEach(() => {
  setVehicleIconMode('vehicle')
  setVehicleIconSizePreference('large')
  setDynamicZoomIconSizing(false)
  setVehicleIconZoom(DYNAMIC_ICON_BASE_ZOOM)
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

  it('returns ferry for Boat routes', () => {
    expect(getIconName({ route: 'Boat-F2H' })).toBe('ferry')
    expect(getIconName({ route: 'Boat-F4' })).toBe('ferry')
    expect(getIconName({ route: 'Boat-EastBoston' })).toBe('ferry')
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

  it('does not scan Green Line geometry when bearing alignment is unused', () => {
    const scan = vi.spyOn(getShapesLayerGroupForRoute('Green-B'), 'eachLayer')
    const feature = createTestFeature({ route: 'Green-B' })
    getVehicleRenderState(feature, L.latLng(42.36, -71.06))
    expect(scan).not.toHaveBeenCalled()
    setVehicleIconMode('triangle')
    feature.properties.bearing = 90
    getVehicleRenderState(feature, L.latLng(42.36, -71.06))
    expect(scan).not.toHaveBeenCalled()
    scan.mockRestore()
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

  it('creates route-colored rounded rectangles using vehicle bearing', () => {
    setVehicleIconMode('rounded')
    const feature = createTestFeature({ bearing: 135 })

    const icon = createIconForFeature(feature) as L.DivIcon

    expect(getVehicleIconMode()).toBe('rounded')
    expect(icon.options.className).toBe('vehicle-rounded-icon')
    expect(String(icon.options.html)).toContain(
      'class="vehicle-rounded-icon__shape"'
    )
    expect(String(icon.options.html)).toContain(
      'class="vehicle-rounded-icon__fill"'
    )
    expect(String(icon.options.html)).toContain('--vehicle-icon-color: #FA2D27')
    expect(String(icon.options.html)).toContain(
      '--vehicle-icon-bearing: 135deg'
    )
  })

  it('uses #0066FF for ferry heading icons despite feed marker-color', () => {
    const ferry = createTestFeature({
      route: 'Boat-F2H',
      'marker-color': '#008EAA',
      'marker-symbol': 'ferry',
      bearing: 90
    })

    for (const mode of ['triangle', 'rounded'] as const) {
      setVehicleIconMode(mode)
      const icon = createIconForFeature(ferry) as L.DivIcon
      expect(String(icon.options.html)).toContain(
        '--vehicle-icon-color: #0066FF'
      )
    }
  })

  it('scales standard and heading markers by the selected vehicle size', () => {
    const feature = createTestFeature()

    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(28, 28)
    )
    setVehicleIconSizePreference('medium')
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(24, 24)
    )
    setVehicleIconSizePreference('small')
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(20, 20)
    )

    setVehicleIconMode('triangle')
    setVehicleIconSizePreference('large')
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(36, 36)
    )
    setVehicleIconSizePreference('small')
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(25, 25)
    )
  })

  it('scales standard and heading icons with zoom only when dynamic sizing is on', () => {
    const feature = createTestFeature()
    const fixed = createIconForFeature(feature)?.options.iconSize
    expect(fixed).toEqual(L.point(28, 28))

    expect(setVehicleIconZoom(16)).toBe(true)
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(fixed)

    setDynamicZoomIconSizing(true)
    const zoomedIn = createIconForFeature(feature)
    expect(zoomedIn?.options.iconSize).toEqual(L.point(38, 38))
    expect(zoomedIn).not.toBe(fixed)

    // Same quantized zoom bucket reuses the cached icon.
    expect(setVehicleIconZoom(16.2)).toBe(false)
    expect(createIconForFeature(feature)).toBe(zoomedIn)

    expect(setVehicleIconZoom(11)).toBe(true)
    const zoomedOut = createIconForFeature(feature)
    expect(zoomedOut?.options.iconSize).toEqual(L.point(21, 21))
    expect(zoomedOut).not.toBe(zoomedIn)

    setVehicleIconMode('triangle')
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(27, 27)
    )
    expect(setVehicleIconZoom(DYNAMIC_ICON_BASE_ZOOM)).toBe(true)
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(36, 36)
    )

    setDynamicZoomIconSizing(false)
    expect(setVehicleIconZoom(16)).toBe(true)
    expect(createIconForFeature(feature)?.options.iconSize).toEqual(
      L.point(36, 36)
    )
  })

  it('compensates rounded bearings that point opposite the next stop', () => {
    setVehicleIconMode('rounded')
    const feature = createTestFeature({
      bearing: 270,
      'stop-coordinates': [-71.0499, 42.3601]
    })

    const icon = createIconForFeature(feature) as L.DivIcon

    expect(String(icon.options.html)).toContain('--vehicle-icon-bearing: 90deg')
  })

  it('aligns rounded rectangles to route geometry when no bearing is present', () => {
    setVehicleIconMode('rounded')
    const group = getShapesLayerGroupForRoute('Green-B')
    const shape = L.polyline([
      [42.36, -71.0605],
      [42.36, -71.0585]
    ]).addTo(group)
    const feature: VehicleFeature = {
      ...createTestFeature({ route: 'Green-B', bearing: undefined }),
      geometry: {
        type: 'Point',
        coordinates: [-71.0599, 42.36]
      }
    }

    try {
      const state = getVehicleRenderState(feature, L.latLng(42.36, -71.0599))

      expect(state.feature.properties.bearing).toBeCloseTo(90, 0)
    } finally {
      shape.remove()
    }
  })

  it('detects Pride vehicles from carriage ids', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15T12:00:00-04:00'))
    try {
      expect(
        isPrideVehicle(
          createTestFeature({
            carriages: ['3706', '3865']
          })
        )
      ).toBe(true)

      expect(
        isPrideVehicle(
          createTestFeature({
            carriages: ['3904', '3920']
          })
        )
      ).toBe(false)

      expect(isPrideVehicle(createTestFeature({ carriages: null }))).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('limits Pride vehicle theming to June through August in Boston time', () => {
    const feature = createTestFeature({ carriages: ['3706'] })
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-03-01T12:00:00-05:00'))
      expect(isPrideVehicle(feature)).toBe(false)

      vi.setSystemTime(new Date('2026-06-01T00:00:00-04:00'))
      expect(isPrideVehicle(feature)).toBe(true)

      vi.setSystemTime(new Date('2026-08-31T23:59:59-04:00'))
      expect(isPrideVehicle(feature)).toBe(true)

      vi.setSystemTime(new Date('2026-09-01T00:00:00-04:00'))
      expect(isPrideVehicle(feature)).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('detects the supplied holiday train consists and bus IDs before expiry', () => {
    const beforeExpiry = Date.parse('2026-12-31T16:00:00-05:00')

    expect(
      isHolidayVehicle(
        createTestFeature({
          carriages: ['700', '701', '714', '715', '762', '763']
        }),
        beforeExpiry
      )
    ).toBe(true)
    expect(
      isHolidayVehicle(
        {
          ...createTestFeature({ 'marker-symbol': 'bus' }),
          id: '2027'
        },
        beforeExpiry
      )
    ).toBe(true)
    expect(
      isHolidayVehicle(
        createTestFeature({ carriages: ['700', '701'] }),
        Date.parse('2027-01-01T00:00:00-05:00')
      )
    ).toBe(false)
    expect(
      isHolidayVehicle(
        createTestFeature({ carriages: ['3904', '3920'] }),
        beforeExpiry
      )
    ).toBe(false)
  })

  it.each([
    '700',
    '701',
    '714',
    '715',
    '762',
    '763',
    '1462',
    '1463',
    '1502',
    '1503',
    '1410',
    '1411',
    '1962',
    '1963',
    '1938',
    '1939',
    '1940',
    '1941',
    '3875',
    '3704'
  ])('matches holiday train carriage %s', (carriage) => {
    expect(
      isHolidayVehicle(
        createTestFeature({ carriages: [carriage] }),
        Date.parse('2026-12-31T23:59:59.999-05:00')
      )
    ).toBe(true)
  })

  it.each([
    { id: '1800', route: 'CR-Providence' },
    { id: '1801', route: 'CR-Lowell' },
    { id: '1800', route: 'CR-Lowell' },
    { id: '1801', route: 'CR-Providence' },
    { id: '1800', route: 'CR-Fitchburg' },
    { id: '1801', route: 'CR-Newburyport' }
  ])(
    'matches holiday commuter rail cab car $id on $route in December',
    ({ id, route }: { id: string; route: string }) => {
      const feature = { ...createTestFeature({ route }), id }
      expect(
        isHolidayVehicle(feature, Date.parse('2026-12-01T00:00:00-05:00'))
      ).toBe(true)
      expect(
        isHolidayVehicle(feature, Date.parse('2026-12-31T23:59:59.999-05:00'))
      ).toBe(true)
    }
  )

  it('does not flag holiday cab cars outside December or outside commuter rail', () => {
    const cabCar = {
      ...createTestFeature({ route: 'CR-Providence' }),
      id: '1800'
    }
    expect(
      isHolidayVehicle(cabCar, Date.parse('2026-11-30T23:59:59.999-05:00'))
    ).toBe(false)
    expect(
      isHolidayVehicle(cabCar, Date.parse('2027-01-01T00:00:00-05:00'))
    ).toBe(false)
    expect(
      isHolidayVehicle(
        { ...createTestFeature({ route: 'Red' }), id: '1800' },
        Date.parse('2026-12-15T12:00:00-05:00')
      )
    ).toBe(false)
    expect(
      isHolidayVehicle(
        { ...createTestFeature({ route: 'Boat-F2H' }), id: '1801' },
        Date.parse('2026-12-15T12:00:00-05:00')
      )
    ).toBe(false)
  })

  it('does not match a locomotive number the feed never publishes', () => {
    expect(
      isHolidayVehicle(
        { ...createTestFeature({ route: 'CR-Providence' }), id: '1060' },
        Date.parse('2026-12-15T12:00:00-05:00')
      )
    ).toBe(false)
  })

  it('does not treat an ordinary commuter rail consist as a holiday train', () => {
    expect(
      isHolidayVehicle(
        {
          ...createTestFeature({
            route: 'CR-Providence',
            carriages: ['loco-1055', 'cab-1705']
          }),
          id: '1826'
        },
        Date.parse('2026-12-31T23:59:59.999-05:00')
      )
    ).toBe(false)
  })

  it.each(['2027', '1981'])('matches holiday bus %s', (id) => {
    expect(
      isHolidayVehicle(
        { ...createTestFeature({ 'marker-symbol': 'bus' }), id },
        Date.parse('2026-12-31T23:59:59.999-05:00')
      )
    ).toBe(true)
  })

  it('wraps Pride vehicle icons with a rainbow outline class', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15T12:00:00-04:00'))
    try {
      const prideFeature = createTestFeature({
        carriages: ['3706', '3865']
      })

      const icon = createIconForFeature(prideFeature) as L.DivIcon

      expect(icon.options.className).toBe('vehicle-pride-icon')
      expect(String(icon.options.html)).toContain('vehicle-pride-icon__ring')
      expect(String(icon.options.html)).toContain(
        '/images/icons/rail-metro-red.svg'
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds decorative lights around a holiday train marker', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-31T16:00:00-05:00'))
    try {
      const feature = createTestFeature({ carriages: ['700', '701'] })
      const icon = createIconForFeature(feature) as L.DivIcon

      expect(icon.options.className).toBe('vehicle-holiday-icon')
      expect(String(icon.options.html)).toContain('vehicle-holiday-icon__ring')
      expect(String(icon.options.html)).toContain(
        'class="holiday-marker-lights" aria-hidden="true"'
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds a Pride class to matching triangle icons', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15T12:00:00-04:00'))
    setVehicleIconMode('triangle')
    try {
      const prideFeature = createTestFeature({
        bearing: 135,
        carriages: ['3706']
      })

      const icon = createIconForFeature(prideFeature) as L.DivIcon

      expect(icon.options.className).toBe(
        'vehicle-triangle-icon vehicle-triangle-icon--pride'
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds a holiday class to matching triangle icons', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-31T16:00:00-05:00'))
    setVehicleIconMode('triangle')
    try {
      const feature = createTestFeature({
        bearing: 135,
        carriages: ['3875', '3704']
      })
      const icon = createIconForFeature(feature) as L.DivIcon

      expect(icon.options.className).toBe(
        'vehicle-triangle-icon vehicle-triangle-icon--holiday'
      )
      expect(String(icon.options.html)).toContain(
        'class="holiday-marker-lights" aria-hidden="true"'
      )
    } finally {
      vi.useRealTimers()
    }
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

  it('adds campaign classes and lights to matching rounded icons', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-06-15T12:00:00-04:00'))
      setVehicleIconMode('rounded')
      const prideIcon = createIconForFeature(
        createTestFeature({ bearing: 135, carriages: ['3706'] })
      ) as L.DivIcon
      expect(prideIcon.options.className).toBe(
        'vehicle-rounded-icon vehicle-rounded-icon--pride'
      )

      vi.setSystemTime(new Date('2026-12-31T16:00:00-05:00'))
      const holidayIcon = createIconForFeature(
        createTestFeature({ bearing: 135, carriages: ['3875', '3704'] })
      ) as L.DivIcon
      expect(holidayIcon.options.className).toBe(
        'vehicle-rounded-icon vehicle-rounded-icon--holiday'
      )
      expect(String(holidayIcon.options.html)).toContain(
        'class="holiday-marker-lights" aria-hidden="true"'
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps explicit vehicle bearings instead of replacing them with route geometry', () => {
    const feature = createTestFeature({ bearing: 180 })

    const aligned = withRouteAlignedBearing(feature, L.latLng(42.3601, -71.06))

    expect(aligned.properties.bearing).toBe(180)
  })

  describe('icon cache key bearing quantization', () => {
    beforeEach(() => {
      setVehicleIconMode('triangle')
    })

    it('shares icon cache entry for bearings within the same 5-degree bucket', () => {
      const feature1 = createTestFeature({ bearing: 133 })
      const feature2 = createTestFeature({ bearing: 137 })

      const icon1 = createIconForFeature(feature1)
      const icon2 = createIconForFeature(feature2)

      expect(icon1).toBe(icon2)
    })

    it('uses different cache entries for bearings more than 5 degrees apart', () => {
      const feature1 = createTestFeature({ bearing: 132 })
      const feature2 = createTestFeature({ bearing: 138 })

      const icon1 = createIconForFeature(feature1)
      const icon2 = createIconForFeature(feature2)

      expect(icon1).not.toBe(icon2)
    })

    it('displays quantized bearing in triangle CSS', () => {
      const feature = createTestFeature({ bearing: 133 })
      const icon = createIconForFeature(feature) as L.DivIcon

      expect(String(icon.options.html)).toContain(
        '--vehicle-icon-bearing: 135deg'
      )
    })

    it('also quantizes rounded rectangle bearings', () => {
      setVehicleIconMode('rounded')
      const feature1 = createTestFeature({ bearing: 133 })
      const feature2 = createTestFeature({ bearing: 137 })

      expect(createIconForFeature(feature1)).toBe(
        createIconForFeature(feature2)
      )
      expect(
        String((createIconForFeature(feature1) as L.DivIcon).options.html)
      ).toContain('--vehicle-icon-bearing: 135deg')
    })

    it('preserves existing 5-degree-boundary bearings unchanged', () => {
      const feature = createTestFeature({ bearing: 135 })
      const icon = createIconForFeature(feature) as L.DivIcon

      expect(String(icon.options.html)).toContain(
        '--vehicle-icon-bearing: 135deg'
      )
    })
  })
})

describe('vehicle popup rendering', () => {
  function decodePopupState(html: string): Record<string, unknown> {
    const encoded = html.match(/__popupState\('([^']+)'\)/)?.[1]
    expect(encoded).toBeTruthy()
    return JSON.parse(decodeURIComponent(encoded!)) as Record<string, unknown>
  }

  it('shows a commuter line name in popup text and its badge', () => {
    const feature: VehicleFeature = {
      id: 'test-needham',
      geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
      properties: { route: 'CR-Needham' }
    }
    const state = decodePopupState(buildVehiclePopupContent(feature, [], false))

    expect(state.route).toBe('Needham Line')
    expect(state.routeBadge).toContain('Needham Line')
    expect(state.routeBadge).not.toContain('CR-Needham')
    expect(feature.properties.route).toBe('CR-Needham')
  })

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

    const container = document.createElement('div')
    container.innerHTML = html
    const shell = container.querySelector('.popup-content-shell')
    expect(shell?.querySelector('[data-action="track-vehicle"]')).not.toBeNull()
    expect(shell?.querySelector('[x-text="status"]')).not.toBeNull()

    expect(decodePopupState(html).destination).toBe('to Alewife')
    expect(html).toContain('x-data="window.__popupState(')
    expect(html).toContain('x-html="routeBadge"')
    expect(html).toContain('data-action="track-vehicle"')
    expect(html).toContain(':data-vehicle-id="id"')
    expect(shell?.querySelector('[data-action="track-vehicle"]')?.tagName).toBe(
      'BUTTON'
    )
    expect(html).not.toContain('ETA')
    expect(html).not.toContain('x-text="eta"')
    expect(decodePopupState(html)).not.toHaveProperty('eta')
  })

  it('only includes high-priority alerts for the vehicle route', () => {
    const feature: VehicleFeature = {
      id: '1234',
      geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
      properties: { route: 'Red' }
    }
    const alerts = [
      { severity: 6, route: 'Red', header: 'Medium priority notice' },
      { severity: 7, route: 'Red', header: 'High priority disruption' },
      { severity: 9, route: 'Red', header: 'Severe disruption' },
      { severity: 9, route: 'Blue', header: 'Other route disruption' }
    ].map(({ severity, route, header }, index) => ({
      id: String(index),
      attributes: {
        header,
        effect: 'SERVICE_CHANGE',
        severity,
        informed_entity: [{ route }]
      }
    }))
    const state = decodePopupState(buildVehiclePopupContent(feature, alerts))

    const html = buildVehiclePopupContent(feature, alerts)
    expect(html).toContain('data-action="toggle-alerts"')
    expect(html).not.toContain('x-on:click')
    expect(state.alertsCount).toBe(2)
    expect(state.alertsHtml).toContain('High priority disruption')
    expect(state.alertsHtml).toContain('Severe disruption')
    expect(state.alertsHtml).not.toContain('Medium priority notice')
    expect(state.alertsHtml).not.toContain('Other route disruption')

    const lowPriorityState = decodePopupState(
      buildVehiclePopupContent(feature, [alerts[0]])
    )
    expect(lowPriorityState.alertsCount).toBe(0)
    expect(lowPriorityState.alertsHtml).toBe('')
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

  it('sanitizes vehicle popup html and deferred x-html state', () => {
    const feature: VehicleFeature = {
      id: '1234',
      geometry: {
        type: 'Point',
        coordinates: [-71.0599, 42.3601]
      },
      properties: {
        route: 'Red"><img src=x onerror=alert(1)>',
        status: 'IN_TRANSIT_TO',
        stop: '<img src=x onerror=alert(2)>Park Street',
        headsign: '<script>alert(3)</script>Alewife',
        'stop-coordinates': [-71.0599, 42.3601],
        'marker-symbol': 'rail',
        'marker-color': '#FA2D27'
      }
    }
    const alerts = [
      {
        id: 'unsafe-alert',
        attributes: {
          header: '<img src=x onerror=alert(4)>Service change',
          effect: 'SERVICE_CHANGE',
          severity: 8,
          informed_entity: [{ route: feature.properties.route }]
        }
      }
    ]

    const html = buildVehiclePopupContent(feature, alerts, false)
    const state = decodePopupState(html)

    expect(html).not.toContain('<script')
    expect(String(state.stopHtml)).toContain('Park Street')
    expect(String(state.stopHtml)).not.toContain('onerror')
    expect(String(state.alertsHtml)).toContain('Service change')
    expect(String(state.alertsHtml)).not.toContain('onerror')
    expect(String(state.routeBadge)).toContain('&gt;')
    expect(String(state.routeBadge)).toContain('onerror')
  })

  it('themes Pride vehicle popups from carriage ids during the campaign', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-15T12:00:00-04:00'))
    try {
      const feature: VehicleFeature = {
        id: 'G-10000',
        geometry: {
          type: 'Point',
          coordinates: [-71.0599, 42.3601]
        },
        properties: {
          route: 'Green-B',
          status: 'IN_TRANSIT_TO',
          stop: 'Park Street',
          headsign: 'Government Center',
          carriages: ['3706', '3865'],
          'marker-symbol': 'rail',
          'marker-color': '#008150'
        }
      }

      const html = buildVehiclePopupContent(feature, [], false)
      const state = decodePopupState(html)

      expect(html).toContain('popup-content-shell--pride')
      expect(html).toContain('popup-pride-badge')
      expect(html).toContain('popup-pride-row')
      expect(state.prideVehicle).toBe(true)
      expect(state.prideDescription).toBe(PRIDE_VEHICLE_POPUP_DESCRIPTION)
      expect(JSON.stringify(state)).not.toContain('3706')
      expect(JSON.stringify(state)).not.toContain('3865')
    } finally {
      vi.useRealTimers()
    }
  })

  it('labels and decorates a holiday popup during the campaign', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-31T16:00:00-05:00'))
    try {
      const feature: VehicleFeature = {
        id: 'R-10000',
        geometry: { type: 'Point', coordinates: [-71.0599, 42.3601] },
        properties: {
          route: 'Red',
          status: 'IN_TRANSIT_TO',
          carriages: ['1962', '1963', '1938', '1939', '1940', '1941'],
          'marker-symbol': 'rail',
          'marker-color': '#FA2D27'
        }
      }

      const html = buildVehiclePopupContent(feature, [], false)
      const state = decodePopupState(html)

      expect(html).not.toContain('popup-holiday-badge')
      expect(html).toContain('popup-holiday-row')
      expect(html).toContain('holiday-emblem" aria-hidden="true">ac_unit')
      expect(html).toContain('popup-content-shell popup-content-shell--holiday')
      expect(state.holidayVehicle).toBe(true)
      expect(
        buildVehiclePopupContent(
          { ...feature, properties: { ...feature.properties, carriages: [] } },
          [],
          false
        )
      ).not.toContain('popup-content-shell--holiday')

      vi.setSystemTime(new Date('2027-01-01T00:00:00-05:00'))
      expect(buildVehiclePopupContent(feature, [], false)).not.toContain(
        'popup-content-shell--holiday'
      )
    } finally {
      vi.useRealTimers()
    }
  })
})
