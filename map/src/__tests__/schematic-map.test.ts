import * as L from 'leaflet'
import { describe, expect, it } from 'vitest'

import {
  extractSchematicStops,
  getRapidRouteKey,
  getSchematicBearingForTest,
  getSchematicPosition,
  offsetOverlappingPositionsForTest
} from '../schematic-map'
import type { VehicleFeature } from '../types'

function feature(properties: VehicleFeature['properties']): VehicleFeature {
  return {
    id: 'vehicle-1',
    geometry: {
      type: 'Point',
      coordinates: [-71, 42]
    },
    properties
  }
}

describe('schematic map helpers', () => {
  it('extracts translated SVG stop points from route layers', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape">
      <g inkscape:label="red" transform="translate(10,-5)">
        <ellipse cx="20" cy="30" inkscape:label="place-pktrm" />
      </g>
    </svg>`

    const stops = extractSchematicStops(svg)

    expect(stops).toHaveLength(1)
    expect(stops[0]).toMatchObject({ id: 'place-pktrm', routeKey: 'red' })
    expect(stops[0].point.lat).toBe(-25)
    expect(stops[0].point.lng).toBe(30)
  })

  it('filters rapid transit routes only', () => {
    expect(getRapidRouteKey('Red')).toBe('red')
    expect(getRapidRouteKey('Mattapan Trolley')).toBe('red')
    expect(getRapidRouteKey('Green-D')).toBe('green')
    expect(getRapidRouteKey('SL1')).toBeNull()
    expect(getRapidRouteKey('CR-Needham')).toBeNull()
  })

  it('places stopped trains directly on their stop', () => {
    const lookup = new Map([
      [
        'red:place-pktrm',
        { id: 'place-pktrm', routeKey: 'red' as const, point: L.latLng(-10, 5) }
      ],
      [
        'red:place-dwnxg',
        { id: 'place-dwnxg', routeKey: 'red' as const, point: L.latLng(-20, 5) }
      ]
    ])

    const position = getSchematicPosition(
      feature({
        route: 'Red',
        stop: 'Park Street',
        status: 'STOPPED_AT',
        direction: 0,
        bearing: 270
      }),
      lookup
    )

    expect(position?.point.lat).toBe(-10)
    expect(position?.point.lng).toBe(5)
    expect(position?.bearing).toBe(180)
  })

  it('uses the primary stop segment instead of the destination suffix', () => {
    const lookup = new Map([
      [
        'green:place-balsq',
        {
          id: 'place-balsq',
          routeKey: 'green' as const,
          point: L.latLng(-20, 10)
        }
      ],
      [
        'green:place-mdftf',
        {
          id: 'place-mdftf',
          routeKey: 'green' as const,
          point: L.latLng(-10, 10)
        }
      ]
    ])

    const position = getSchematicPosition(
      feature({
        route: 'Green-E',
        stop: 'Ball Square - Green Line - (E) Medford/Tufts',
        status: 'STOPPED_AT',
        direction: 1,
        headsign: 'Medford/Tufts'
      }),
      lookup
    )

    expect(position?.point.lat).toBe(-20)
    expect(position?.point.lng).toBe(10)
  })

  it('prefers mbta_stop_id over destination-like stop text', () => {
    const lookup = new Map([
      [
        'green:place-balsq',
        {
          id: 'place-balsq',
          routeKey: 'green' as const,
          point: L.latLng(-20, 10)
        }
      ],
      [
        'green:place-mdftf',
        {
          id: 'place-mdftf',
          routeKey: 'green' as const,
          point: L.latLng(-10, 10)
        }
      ]
    ])

    const position = getSchematicPosition(
      feature({
        route: 'Green-E',
        mbta_stop_id: 'place-balsq',
        stop: 'Medford/Tufts - Green Line',
        status: 'STOPPED_AT',
        direction: 1,
        headsign: 'Medford/Tufts'
      }),
      lookup
    )

    expect(position?.point.lat).toBe(-20)
    expect(position?.point.lng).toBe(10)
  })

  it('places in-transit trains midway between the previous and next stops', () => {
    const lookup = new Map([
      [
        'red:place-chmnl',
        {
          id: 'place-chmnl',
          routeKey: 'red' as const,
          point: L.latLng(-20, 10)
        }
      ],
      [
        'red:place-pktrm',
        {
          id: 'place-pktrm',
          routeKey: 'red' as const,
          point: L.latLng(-10, 30)
        }
      ]
    ])

    const position = getSchematicPosition(
      feature({
        route: 'Red',
        stop: 'Park Street',
        status: 'IN_TRANSIT_TO',
        direction: 0
      }),
      lookup
    )

    expect(position?.point.lat).toBe(-15)
    expect(position?.point.lng).toBe(20)
    expect(position?.bearing).toBeGreaterThan(0)
  })

  it('uses screen-space bearings for schematic arrow orientation', () => {
    expect(
      getSchematicBearingForTest(L.latLng(-20, 10), L.latLng(-10, 10))
    ).toBe(0)
    expect(
      getSchematicBearingForTest(L.latLng(-10, 10), L.latLng(-20, 10))
    ).toBe(180)
    expect(
      getSchematicBearingForTest(L.latLng(-10, 10), L.latLng(-10, 20))
    ).toBe(90)
    expect(
      getSchematicBearingForTest(L.latLng(-10, 20), L.latLng(-10, 10))
    ).toBe(270)
  })

  it('fans out vehicles that resolve to the same schematic point', () => {
    const positions = offsetOverlappingPositionsForTest([
      { point: L.latLng(-10, 10), bearing: 0 },
      { point: L.latLng(-10, 10), bearing: 0 },
      { point: L.latLng(-10, 10), bearing: 0 }
    ])

    expect(positions.map((position) => position.point.lng)).toEqual([14, 10, 6])
    expect(positions.every((position) => position.point.lat === -10)).toBe(true)
    expect(positions.every((position) => position.bearing === 0)).toBe(true)
  })

  it('caps fan-out spread for large same-point groups', () => {
    const positions = offsetOverlappingPositionsForTest(
      Array.from({ length: 7 }, () => ({
        point: L.latLng(-10, 10),
        bearing: 0
      }))
    )
    const lngs = positions.map((position) => position.point.lng)

    expect(lngs[0]).toBeCloseTo(15)
    expect(lngs[3]).toBe(10)
    expect(lngs[6]).toBeCloseTo(5)
  })

  it('separates opposite-direction vehicles at the same schematic point', () => {
    const positions = offsetOverlappingPositionsForTest([
      { point: L.latLng(-10, 10), bearing: 45 },
      { point: L.latLng(-10, 10), bearing: 225 }
    ])

    expect(positions[0].point.equals(positions[1].point)).toBe(false)
    expect(positions[0].bearing).toBe(45)
    expect(positions[1].bearing).toBe(225)
  })
})
