import { describe, expect, it, vi } from 'vitest'

import {
  createClusterLayerGroup,
  createPlainVehicleLayerGroups,
  getLayerGroupForRoute,
  getShapesLayerGroupForRoute,
  layerGroups,
  resolveMarkerClusterFactory,
  runClusteringInitialization,
  shapesLayerGroups
} from '../layer-groups'
import { handleOverlayVisibilityChange } from '../layer-control'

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

  it('persists checkbox changes while clustering initialization is pending', async () => {
    let finishInitialization!: () => void
    const initializationPending = new Promise<void>((resolve) => {
      finishInitialization = resolve
    })
    let overlayEventsSuppressed = false
    const layerStates: Record<string, boolean> = {
      'vehicles-red': true,
      'routes-red': true
    }
    const persistedVisibility: Array<Record<string, boolean>> = []
    const handleCheckboxChange = (isVisible: boolean) => {
      handleOverlayVisibilityChange(
        '🟥 Red Line',
        isVisible,
        layerStates,
        overlayEventsSuppressed,
        (states) => persistedVisibility.push({ ...states })
      )
    }

    const clustering = runClusteringInitialization(
      () => initializationPending,
      () => handleCheckboxChange(true),
      (suppressed) => {
        overlayEventsSuppressed = suppressed
      }
    )

    // A real checkbox interaction must persist while the plugin is loading.
    handleCheckboxChange(false)
    expect(persistedVisibility).toEqual([
      { 'vehicles-red': false, 'routes-red': false }
    ])

    finishInitialization()
    await clustering

    // A programmatic overlay-add during group replacement must not overwrite
    // the user's persisted choice.
    expect(persistedVisibility).toEqual([
      { 'vehicles-red': false, 'routes-red': false }
    ])
    expect(layerStates).toEqual({ 'vehicles-red': false, 'routes-red': false })
    expect(overlayEventsSuppressed).toBe(false)
  })

  it('routes ferry vehicles to their own layer group', () => {
    expect(getLayerGroupForRoute('Boat-F2H')).toBe(layerGroups.boat)
    expect(getShapesLayerGroupForRoute('Boat-F2H')).toBe(shapesLayerGroups.boat)
  })
})
