import type { Map as LeafletMap } from 'leaflet'

import { getCookie, setCookie } from './utils'

const MAP_POSITION_COOKIE = 'map-position'
const MAX_ZOOM = 50
const MAX_LATITUDE = 85.05112878

export const DEFAULT_MAP_POSITION: MapPosition = {
  center: [42.36565, -71.05236],
  zoom: 13
}

export interface MapPosition {
  center: [number, number]
  zoom: number
}

export function getSavedMapPosition(): MapPosition | null {
  const value = getCookie(MAP_POSITION_COOKIE)
  if (!value) return null

  const parts = value.split(',')
  if (parts.length !== 3 || parts.some((part) => part.trim() === '')) {
    return null
  }

  const [lat, lng, zoom] = parts.map(Number)
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    !Number.isInteger(zoom) ||
    Math.abs(lat) > MAX_LATITUDE ||
    Math.abs(lng) > 180 ||
    zoom < 0 ||
    zoom > MAX_ZOOM
  ) {
    return null
  }

  return { center: [lat, lng], zoom }
}

export function saveMapPosition(position: MapPosition): void {
  const [lat, lng] = position.center
  setCookie(
    MAP_POSITION_COOKIE,
    `${lat.toFixed(6)},${lng.toFixed(6)},${position.zoom}`
  )
}

export function getInitialMapPosition(): MapPosition {
  return getSavedMapPosition() ?? DEFAULT_MAP_POSITION
}

export function initMapPositionPersistence(map: LeafletMap): void {
  map.on('moveend', () => {
    const center = map.getCenter()
    saveMapPosition({ center: [center.lat, center.lng], zoom: map.getZoom() })
  })
}
