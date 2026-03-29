import { getCookie, setCookie } from './utils'

export type MapStylePreference = 'basic' | 'streets'
export type ColorModePreference = 'light' | 'dark'

const MAP_STYLE_COOKIE = 'map-style'
const COLOR_MODE_COOKIE = 'map-color-mode'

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
