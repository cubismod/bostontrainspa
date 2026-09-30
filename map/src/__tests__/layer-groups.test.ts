import { describe, expect, it, vi } from 'vitest'

import {
  createClusterLayerGroup,
  createPlainVehicleLayerGroups,
  getLayerGroupForRoute,
  getShapesLayerGroupForRoute,
  layerGroups,
  resolveMarkerClusterFactory,
  shapesLayerGroups
} from '../layer-groups'

describe('layer-groups clustering safety', () => {
  it('resolves markerClusterGroup from leaflet module when available', () => {
    const factory = vi.fn()
    const resolved = resolveMarkerClusterFactory(
      { markerClusterGroup: factory },
      null
    )

    expect(resolved).toBe(factory)
  })

  it('falls back to global leaflet markerClusterGroup when module is missing it', () => {
    const globalFactory = vi.fn()
    const resolved = resolveMarkerClusterFactory(
      {},
      { markerClusterGroup: globalFactory }
    )

    expect(resolved).toBe(globalFactory)
  })

  it('returns null when no markerClusterGroup function is available', () => {
    const resolved = resolveMarkerClusterFactory({}, null)
    expect(resolved).toBeNull()
  })

  it('returns plain layer group when clustering factory is unavailable', () => {
    const group = createClusterLayerGroup('red', 30, null)
    expect(group).toBeTruthy()
    expect(typeof group.addLayer).toBe('function')
  })

  it('creates plain vehicle layer groups for every vehicle category', () => {
    const groups = createPlainVehicleLayerGroups()

    expect(Object.keys(groups).sort()).toEqual([
      'amtrak',
      'blue',
      'boat',
      'commuter',
      'green',
      'orange',
      'red',
      'silver'
    ])
    expect(typeof groups.red.addLayer).toBe('function')
  })

  it('routes ferry vehicles to their own layer group', () => {
    expect(getLayerGroupForRoute('Boat-F2H')).toBe(layerGroups.boat)
    expect(getShapesLayerGroupForRoute('Boat-F2H')).toBe(shapesLayerGroups.boat)
  })
})
