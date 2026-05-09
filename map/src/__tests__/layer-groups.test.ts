import { describe, expect, it, vi } from 'vitest'

import {
  buildClusterFactoryAvailabilityContext,
  createClusterLayerGroup,
  createPlainVehicleLayerGroups,
  resolveMarkerClusterFactory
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
      'commuter',
      'green',
      'orange',
      'red',
      'silver'
    ])
    expect(typeof groups.red.addLayer).toBe('function')
  })

  it('builds breadcrumb context for missing cluster factory', () => {
    const context = buildClusterFactoryAvailabilityContext({}, null)

    expect(context).toEqual({
      moduleHasFactory: false,
      globalHasFactory: false,
      hasWindowLeaflet: false
    })
  })
})
