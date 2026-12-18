import type { Map as LeafletMap } from 'leaflet'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_MAP_POSITION, getSavedMapPosition } from '../map-position'
import { initMapReset, resetMapView } from '../map-reset'

const createMap = (): {
  map: LeafletMap
  setView: ReturnType<typeof vi.fn>
} => {
  const setView = vi.fn()
  return { map: { setView } as unknown as LeafletMap, setView }
}

describe('reset map view', () => {
  beforeEach(() => {
    document.cookie = ''
    document.body.replaceChildren()
  })

  it('returns the map to the default center and zoom', () => {
    const { map, setView } = createMap()

    resetMapView(map)

    expect(setView).toHaveBeenCalledWith(
      DEFAULT_MAP_POSITION.center,
      DEFAULT_MAP_POSITION.zoom
    )
  })

  it('remembers the default view as the new saved position', () => {
    resetMapView(createMap().map)

    expect(getSavedMapPosition()).toEqual(DEFAULT_MAP_POSITION)
  })

  it('honors reduced-motion options when resetting the view', () => {
    const { map, setView } = createMap()

    resetMapView(map, [{ animate: false }])

    expect(setView).toHaveBeenCalledWith(
      DEFAULT_MAP_POSITION.center,
      DEFAULT_MAP_POSITION.zoom,
      { animate: false }
    )
  })

  it('stops tracking and following when the header button is clicked', () => {
    document.body.innerHTML =
      '<button id="search-button"></button><button id="reset-view-button"></button>'
    const { map, setView } = createMap()
    const stopTracking = vi.fn()
    const stopFollowingLocation = vi.fn()
    initMapReset({
      map,
      getMotionArgs: () => [],
      stopTracking,
      isFollowingLocation: () => true,
      stopFollowingLocation
    })

    document.getElementById('reset-view-button')!.click()

    expect(stopTracking).toHaveBeenCalledOnce()
    expect(stopFollowingLocation).toHaveBeenCalledOnce()
    expect(setView).toHaveBeenCalledWith(
      DEFAULT_MAP_POSITION.center,
      DEFAULT_MAP_POSITION.zoom
    )
  })

  it('leaves location following alone when it is off', () => {
    document.body.innerHTML =
      '<button id="search-button"></button><button id="reset-view-button"></button>'
    const stopFollowingLocation = vi.fn()
    initMapReset({
      map: createMap().map,
      getMotionArgs: () => [],
      stopTracking: vi.fn(),
      isFollowingLocation: () => false,
      stopFollowingLocation
    })

    document.getElementById('reset-view-button')!.click()

    expect(stopFollowingLocation).not.toHaveBeenCalled()
  })

  it('removes its click listener on teardown', () => {
    document.body.innerHTML = '<button id="reset-view-button"></button>'
    const stopTracking = vi.fn()
    const teardown = initMapReset({
      map: createMap().map,
      getMotionArgs: () => [],
      stopTracking,
      isFollowingLocation: () => false,
      stopFollowingLocation: vi.fn()
    })

    teardown()
    document.getElementById('reset-view-button')!.click()

    expect(stopTracking).not.toHaveBeenCalled()
  })
})
