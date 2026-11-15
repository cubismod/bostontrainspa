import * as L from 'leaflet'
import { describe, expect, it } from 'vitest'
import { createStopPositioner, type StopRouteShape } from '../stop-position'

function track(route: string, coordinates: number[][]): StopRouteShape {
  return {
    properties: { route },
    geometry: { type: 'LineString', coordinates }
  }
}
const red = track('Red', [
  [-71.065, 42.36],
  [-71.055, 42.36]
])
const green = track('Green-B', [
  [-71.06, 42.355],
  [-71.06, 42.365]
])

describe('stop alignment with rendered routes', () => {
  it('projects onto the serving track without changing the raw station coordinates', () => {
    const raw = L.latLng(42.3603, -71.0604)
    const aligned = createStopPositioner([red, green])(raw, ['Red'])
    expect(aligned.lat).toBeCloseTo(42.36, 7)
    expect(aligned.lng).toBeCloseTo(raw.lng, 7)
    expect(raw.lat).toBe(42.3603)
  })

  it('places shared stations at the nearby track crossing', () => {
    const aligned = createStopPositioner([red, green])(
      L.latLng(42.3602, -71.0604),
      ['Red', 'Green-B']
    )
    expect(aligned.lat).toBeCloseTo(42.36, 7)
    expect(aligned.lng).toBeCloseTo(-71.06, 7)
  })

  it('ignores crossings with routes that do not serve the station', () => {
    const aligned = createStopPositioner([red, green])(
      L.latLng(42.3602, -71.0604),
      ['Red']
    )
    expect(aligned.lng).toBeCloseTo(-71.0604, 7)
  })

  it('keeps raw coordinates when shapes are missing or over 200 meters away', () => {
    const raw = L.latLng(42.37, -71.06)
    expect(createStopPositioner([])(raw, ['Red'])).toBe(raw)
    expect(createStopPositioner([red])(raw, ['Red'])).toBe(raw)
  })

  it('uses nearest track when shared routes are parallel or do not meet nearby', () => {
    const parallel = track('Orange', [
      [-71.065, 42.3605],
      [-71.055, 42.3605]
    ])
    const aligned = createStopPositioner([red, parallel])(
      L.latLng(42.3601, -71.06),
      ['Red', 'Orange']
    )
    expect(aligned.lat).toBeCloseTo(42.36, 7)
  })

  it('does not pull Green Line stops onto crossings of other Green branches', () => {
    const crossing = { ...green, properties: { route: 'Green-C' } }
    const horizontal = { ...red, properties: { route: 'Green-B' } }
    const aligned = createStopPositioner([crossing, horizontal])(
      L.latLng(42.3601, -71.0605),
      ['Green-B', 'Green-C']
    )
    expect(aligned.lat).toBeCloseTo(42.36, 7)
    expect(aligned.lng).toBeCloseTo(-71.0605, 7)
  })

  it('ignores invalid coordinates and zero-length segments safely', () => {
    const malformed = track('Red', [
      [NaN, 42.36],
      [-71.06, 42.36],
      [-71.06, 42.36]
    ])
    const aligned = createStopPositioner([malformed])(
      L.latLng(42.3601, -71.06),
      ['Red']
    )
    expect(aligned.lat).toBeCloseTo(42.36, 7)
  })
})
