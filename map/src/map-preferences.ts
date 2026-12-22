import { getCookie, setCookie } from './utils'
import type { VehicleIconMode } from './vehicle-icon-mode'
import type { VehicleIconSize } from './vehicle-icon-size'
import {
  isAppThemePresetKey,
  normalizeHexColor,
  type AppThemePresetKey
} from './app-theme'

export type MapStylePreference =
  'basic' | 'streets' | 'hybrid' | 'outdoor' | 'openstreetmap'
type ColorModePreference = 'light' | 'dark'
type VehicleIconPreference = VehicleIconMode
type VehicleIconSizePreference = VehicleIconSize
type ClusteringPreference = 'enabled' | 'disabled'
type BetaPreference = 'true' | 'false'
type AppThemePreference =
  { mode: 'preset'; preset: AppThemePresetKey } | { mode: 'custom' }

const MAP_STYLE_COOKIE = 'map-style'
const COLOR_MODE_COOKIE = 'map-color-mode'
const VEHICLE_ICON_COOKIE = 'vehicle-icon-mode'
const VEHICLE_ICON_SIZE_COOKIE = 'vehicle-icon-size'
const VEHICLE_ZOOM_SIZING_COOKIE = 'vehicle-zoom-sizing'
const CLUSTERING_COOKIE = 'map-clustering'
const STOPS_COOKIE = 'map-stops'
const APP_THEME_COOKIE = 'app-theme'
const APP_THEME_CUSTOM_COLOR_COOKIE = 'app-theme-custom-color'
const BETA_COOKIE = 'beta'

export function getSavedMapStyle(): MapStylePreference | null {
  const value = getCookie(MAP_STYLE_COOKIE)
  if (
    value === 'basic' ||
    value === 'streets' ||
    value === 'hybrid' ||
    value === 'outdoor' ||
    value === 'openstreetmap'
  ) {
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
  if (value === 'vehicle' || value === 'triangle' || value === 'rounded') {
    return value
  }
  return null
}

export function saveVehicleIconMode(mode: VehicleIconPreference): void {
  setCookie(VEHICLE_ICON_COOKIE, mode)
}

export function getSavedVehicleIconSize(): VehicleIconSizePreference | null {
  const value = getCookie(VEHICLE_ICON_SIZE_COOKIE)
  if (value === 'small' || value === 'medium' || value === 'large') {
    return value
  }
  return null
}

export function saveVehicleIconSize(size: VehicleIconSizePreference): void {
  setCookie(VEHICLE_ICON_SIZE_COOKIE, size)
}

export function getSavedDynamicZoomSizing(): boolean {
  return getCookie(VEHICLE_ZOOM_SIZING_COOKIE) === 'enabled'
}

export function saveDynamicZoomSizing(enabled: boolean): void {
  setCookie(VEHICLE_ZOOM_SIZING_COOKIE, enabled ? 'enabled' : 'disabled')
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

export function getSavedStops(): boolean {
  return getCookie(STOPS_COOKIE) === 'enabled'
}

export function saveStops(enabled: boolean): void {
  setCookie(STOPS_COOKIE, enabled ? 'enabled' : 'disabled')
}

export function getSavedBeta(): BetaPreference | null {
  const value = getCookie(BETA_COOKIE)
  if (value === 'true' || value === 'false') {
    return value
  }
  return null
}

export function saveBeta(enabled: boolean): void {
  setCookie(BETA_COOKIE, enabled ? 'true' : 'false')
}

export function getSavedAppTheme(): AppThemePreference | null {
  const value = getCookie(APP_THEME_COOKIE)
  if (value === 'custom') {
    return { mode: 'custom' }
  }

  const presetMatch = /^preset:(.+)$/.exec(value || '')
  const preset = presetMatch?.[1]
  if (preset && isAppThemePresetKey(preset)) {
    return { mode: 'preset', preset }
  }

  return null
}

export function saveAppTheme(theme: AppThemePreference): void {
  if (theme.mode === 'preset') {
    setCookie(APP_THEME_COOKIE, `preset:${theme.preset}`)
    return
  }
  setCookie(APP_THEME_COOKIE, 'custom')
}

export function getSavedCustomAppThemeColor(): string | null {
  const color = getCookie(APP_THEME_CUSTOM_COLOR_COOKIE)
  if (!color) return null
  return normalizeHexColor(color)
}

export function saveCustomAppThemeColor(color: string): void {
  const normalized = normalizeHexColor(color)
  if (!normalized) return
  setCookie(APP_THEME_CUSTOM_COLOR_COOKIE, normalized)
}
