import { getCookie, setCookie } from './utils'

export type MapStylePreference = 'basic' | 'streets'
export type ColorModePreference = 'light' | 'dark'
export type VehicleIconPreference = 'vehicle' | 'triangle'
export type ClusteringPreference = 'enabled' | 'disabled'

const MAP_STYLE_COOKIE = 'map-style'
const COLOR_MODE_COOKIE = 'map-color-mode'
const VEHICLE_ICON_COOKIE = 'vehicle-icon-mode'
const CLUSTERING_COOKIE = 'map-clustering'

export function getSavedMapStyle(): MapStylePreference | null {
  const value = getCookie(MAP_STYLE_COOKIE)
  if (value === 'basic' || value === 'streets') {
    return value
  }
  return null
}

export function saveMapStyle(style: MapStylePreference): void {
  setCookie(MAP_STYLE_COOKIE, style)
}

export function getSavedColorMode(): ColorModePreference | null {
  const value = getCookie(COLOR_MODE_COOKIE)
  if (value === 'light' || value === 'dark') {
    return value
  }
  return null
}

export function saveColorMode(mode: ColorModePreference): void {
  setCookie(COLOR_MODE_COOKIE, mode)
}

export function getSavedVehicleIconMode(): VehicleIconPreference | null {
  const value = getCookie(VEHICLE_ICON_COOKIE)
  if (value === 'vehicle' || value === 'triangle') {
    return value
  }
  return null
}

export function saveVehicleIconMode(mode: VehicleIconPreference): void {
  setCookie(VEHICLE_ICON_COOKIE, mode)
}

export function getSavedClustering(): ClusteringPreference | null {
  const value = getCookie(CLUSTERING_COOKIE)
  if (value === 'enabled' || value === 'disabled') {
    return value
  }
  return null
}

export function saveClustering(mode: ClusteringPreference): void {
  setCookie(CLUSTERING_COOKIE, mode)
}
