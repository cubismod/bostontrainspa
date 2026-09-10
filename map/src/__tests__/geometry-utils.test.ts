import * as L from 'leaflet'
import { describe, expect, it } from 'vitest'

import {
  getRouteAlignedBearing,
  getShapesFromLayerGroup
} from '../geometry-utils'

describe('getShapesFromLayerGroup', () => {
  it('should extract polylines from a layer group', () => {
    const layerGroup = L.layerGroup()
    const polyline1 = L.polyline([
      [42.3601, -71.0589],
      [42.3611, -71.0599]
    ])
    const polyline2 = L.polyline([
      [42.3621, -71.0609],
      [42.3631, -71.0619]
    ])

    layerGroup.addLayer(polyline1)
    layerGroup.addLayer(polyline2)

    const shapes = getShapesFromLayerGroup(layerGroup)
    expect(shapes).toHaveLength(2)
    expect(shapes[0]).toBe(polyline1)
    expect(shapes[1]).toBe(polyline2)
  })

  it('should return empty array for empty layer group', () => {
    const layerGroup = L.layerGroup()
    const shapes = getShapesFromLayerGroup(layerGroup)
    expect(shapes).toHaveLength(0)
  })

  it('should only include polylines and ignore other layer types', () => {
    const layerGroup = L.layerGroup()
    const polyline = L.polyline([
      [42.3601, -71.0589],
      [42.3611, -71.0599]
    ])
    const marker = L.marker([42.3601, -71.0589])
    const circle = L.circle([42.3601, -71.0589], { radius: 100 })

    layerGroup.addLayer(polyline)
    layerGroup.addLayer(marker)
    layerGroup.addLayer(circle)

    const shapes = getShapesFromLayerGroup(layerGroup)
    expect(shapes).toHaveLength(1)
    expect(shapes[0]).toBe(polyline)
  })
})

describe('getRouteAlignedBearing', () => {
  it('returns the nearest route segment bearing when the vehicle is close to the route', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const northboundPolyline = L.polyline([
      [42.36, -71.06],
      [42.37, -71.06]
    ])

    const bearing = getRouteAlignedBearing(
      vehicleLatLng,
      [northboundPolyline],
      'IN_TRANSIT_TO',
      'Red',
      0
    )

    expect(bearing).not.toBeNull()
    expect(bearing as number).toBeGreaterThanOrEqual(0)
    expect(bearing as number).toBeLessThan(5)
  })

  it('returns null when the vehicle is too far from route geometry', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const distantPolyline = L.polyline([
      [42.46, -71.16],
      [42.47, -71.16]
    ])

    const bearing = getRouteAlignedBearing(
      vehicleLatLng,
      [distantPolyline],
      'IN_TRANSIT_TO',
      'Red',
      0
    )

    expect(bearing).toBeNull()
  })

  it('filters route bearings by explicit shape direction metadata', () => {
    const vehicleLatLng = L.latLng(42.365, -71.06)
    const northboundPolyline = L.polyline([
      [42.36, -71.06],
      [42.37, -71.06]
    ])
    const southboundPolyline = L.polyline([
      [42.37, -71.06],
      [42.36, -71.06]
    ])
    ;(
      northboundPolyline as L.Polyline & {
        feature: GeoJSON.Feature
      }
    ).feature = {
      type: 'Feature',
      properties: { direction_id: 0 },
      geometry: { type: 'LineString', coordinates: [] }
    }
    ;(
      southboundPolyline as L.Polyline & {
        feature: GeoJSON.Feature
      }
    ).feature = {
      type: 'Feature',
      properties: { direction_id: 1 },
      geometry: { type: 'LineString', coordinates: [] }
    }

    const bearing = getRouteAlignedBearing(
      vehicleLatLng,
      [northboundPolyline, southboundPolyline],
      'IN_TRANSIT_TO',
      'Red',
      1
    )

    expect(bearing).not.toBeNull()
    expect(bearing as number).toBeGreaterThan(175)
    expect(bearing as number).toBeLessThan(185)
  })
})
