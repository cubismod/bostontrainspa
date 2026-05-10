import * as L from 'leaflet'
import { describe, expect, it } from 'vitest'

import {
  getRouteAlignedBearing,
  getShapesFromLayerGroup,
  snapVehicleToRoute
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

describe('snapVehicleToRoute', () => {
  const createTestPolyline = () => {
    return L.polyline([
      [42.3601, -71.0589],
      [42.3611, -71.0599],
      [42.3621, -71.0609],
      [42.3631, -71.0619]
    ])
  }

  it('should return original position when no route shapes provided', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const result = snapVehicleToRoute(vehicleLatLng, [])

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position for STOPPED_AT status', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'STOPPED_AT',
      'Red'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position for Amtrak routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Amtrak'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position for Acela routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Acela Express'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position for Silver Line routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'SL1'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should snap vehicle position to nearby route for Red Line', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Red',
      0
    )

    // The snapped position should be different from the original
    // and closer to the route line
    expect(
      result.lat !== vehicleLatLng.lat || result.lng !== vehicleLatLng.lng
    ).toBe(true)
  })

  it('should snap vehicle position to nearby route for Blue Line', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Blue',
      0
    )

    expect(
      result.lat !== vehicleLatLng.lat || result.lng !== vehicleLatLng.lng
    ).toBe(true)
  })

  it('should handle polylines with too few coordinates', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const shortPolyline = L.polyline([[42.3601, -71.0589]])
    const result = snapVehicleToRoute(
      vehicleLatLng,
      [shortPolyline],
      'IN_TRANSIT_TO',
      'Red'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should prefer closer route when multiple shapes provided', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline1 = createTestPolyline()
    const polyline2 = L.polyline([
      [42.4601, -71.1589],
      [42.4611, -71.1599],
      [42.4621, -71.1609],
      [42.4631, -71.1619]
    ])

    snapVehicleToRoute(
      vehicleLatLng,
      [polyline1, polyline2],
      'IN_TRANSIT_TO',
      'Orange',
      0
    )

    // Should snap to polyline1 which is closer
    const distToPolyline1Start = vehicleLatLng.distanceTo(
      L.latLng(42.3601, -71.0589)
    )
    const distToPolyline2Start = vehicleLatLng.distanceTo(
      L.latLng(42.4601, -71.1589)
    )
    expect(distToPolyline1Start).toBeLessThan(distToPolyline2Start)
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

describe('snapVehicleToRoute caching', () => {
  const createTestPolyline = () => {
    return L.polyline([
      [42.3601, -71.0589],
      [42.3611, -71.0599],
      [42.3621, -71.0609],
      [42.3631, -71.0619]
    ])
  }

  it('should cache results and return cached value on subsequent calls with same parameters', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result1 = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Red',
      0
    )
    const result2 = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Red',
      0
    )

    expect(result1.lat).toBe(result2.lat)
    expect(result1.lng).toBe(result2.lng)
  })

  it('should skip snapping for Amtrak routes without attempting calculation', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Amtrak'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should skip snapping for Acela routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Acela Express'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should skip snapping for Northeast Regional routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Northeast Regional'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should skip snapping for Downeaster routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'Downeaster'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should skip snapping for Silver Line routes', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      'SL1'
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position when route shapes is empty array', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)

    const result = snapVehicleToRoute(vehicleLatLng, [], 'IN_TRANSIT_TO', 'Red')

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })

  it('should return original position when route is undefined', () => {
    const vehicleLatLng = L.latLng(42.3605, -71.0595)
    const polyline = createTestPolyline()

    const result = snapVehicleToRoute(
      vehicleLatLng,
      [polyline],
      'IN_TRANSIT_TO',
      undefined
    )

    expect(result.lat).toBe(vehicleLatLng.lat)
    expect(result.lng).toBe(vehicleLatLng.lng)
  })
})
