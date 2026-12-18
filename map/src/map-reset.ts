import type { Map as LeafletMap } from 'leaflet'

import { DEFAULT_MAP_POSITION, saveMapPosition } from './map-position'

/** Returns the map to the standard Boston view and persists it as the saved view. */
export function resetMapView(
  map: LeafletMap,
  motionArgs: [] | [{ animate: false }] = []
): void {
  map.setView(
    DEFAULT_MAP_POSITION.center,
    DEFAULT_MAP_POSITION.zoom,
    ...motionArgs
  )
  saveMapPosition(DEFAULT_MAP_POSITION)
}

export interface MapResetOptions {
  map: LeafletMap
  getMotionArgs: () => [] | [{ animate: false }]
  stopTracking: () => void
  isFollowingLocation: () => boolean
  stopFollowingLocation: () => void
}

/** Binds the header's Reset view button. Returns a listener teardown. */
export function initMapReset(options: MapResetOptions): () => void {
  const button = document.getElementById('reset-view-button')
  if (!button) return () => {}

  const onClick = (): void => {
    options.stopTracking()
    if (options.isFollowingLocation()) {
      options.stopFollowingLocation()
    }
    resetMapView(options.map, options.getMotionArgs())
  }
  button.addEventListener('click', onClick)

  return () => button.removeEventListener('click', onClick)
}
