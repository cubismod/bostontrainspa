import * as L from 'leaflet'
import { afterEach, expect, it, vi } from 'vitest'
import { initMapSettings } from '../map-settings'
import { initAppThemeControls } from '../app-theme-controls'
import {
  getSavedMapStyle,
  getSavedAppTheme,
  getSavedCustomAppThemeColor
} from '../map-preferences'
import { APP_THEME_PRESETS } from '../app-theme'
import { getUiStoreState } from '../ui-store'

const cookies = vi.hoisted(() => new Map<string, string>())
vi.mock('../utils', async (original) => ({
  ...(await original<typeof import('../utils')>()),
  getCookie: (name: string) => cookies.get(name) ?? null,
  setCookie: (name: string, value: string) => {
    cookies.set(name, value)
  }
}))

let dispose: (() => void) | undefined
let map: L.Map | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  map?.remove()
  map = undefined
  document.body.innerHTML = ''
  cookies.clear()
  vi.unstubAllGlobals()
})

const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve()
}

const baseMapHtml =
  '<div id="map"></div><button id="toggle-map-style"></button><button id="use-openstreetmap"></button><button id="use-outdoor"></button>'

function layers(target: L.Map): L.Layer[] {
  const result: L.Layer[] = []
  target.eachLayer((layer) => result.push(layer))
  return result
}

function tileUrl(layer: L.Layer): string {
  return (layer as L.TileLayer).getTileUrl({ x: 1, y: 2, z: 12 } as L.Coords)
}

it('switches Stadia basemap styles and OSM while keeping one tile layer', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = baseMapHtml
  map = L.map('map').setView([42.36, -71.05], 12)
  const onLoad = vi.fn()
  dispose = initMapSettings(map, { stadiaKey: 'test-key', onLoad })

  expect(layers(map)).toHaveLength(1)
  const initial = layers(map)[0]
  expect(initial).toBeInstanceOf(L.TileLayer)
  expect(tileUrl(initial)).toContain(
    'https://tiles.stadiamaps.com/tiles/alidade_smooth/'
  )
  expect(tileUrl(initial)).toContain('?api_key=test-key')
  ;(initial as L.TileLayer).fire('load')
  expect(onLoad).toHaveBeenCalledTimes(1)

  document.getElementById('use-openstreetmap')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('openstreetmap')
  expect(
    document.getElementById('use-openstreetmap')!.getAttribute('aria-pressed')
  ).toBe('true')
  expect(
    document.getElementById('toggle-map-style')!.getAttribute('aria-pressed')
  ).toBe('false')
  expect(layers(map)).toHaveLength(1)
  expect(tileUrl(layers(map)[0])).toContain('tile.openstreetmap.org')

  document.getElementById('use-outdoor')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('outdoor')
  expect(
    document.getElementById('use-outdoor')!.getAttribute('aria-pressed')
  ).toBe('true')
  expect(layers(map)).toHaveLength(1)
  expect(tileUrl(layers(map)[0])).toContain('/tiles/outdoors/')

  document.getElementById('toggle-map-style')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('streets')
  expect(getUiStoreState().mapStyleToggleLabel).toBe('Switch to Basic')
  expect(tileUrl(layers(map)[0])).toContain('/tiles/osm_bright/')

  document.getElementById('toggle-map-style')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('basic')
  expect(getUiStoreState().mapStyleToggleLabel).toBe('Switch to Streets')
  expect(tileUrl(layers(map)[0])).toContain('/tiles/alidade_smooth/')
  expect(layers(map)).toHaveLength(1)

  ;(layers(map)[0] as L.TileLayer).fire('load')
  expect(onLoad).toHaveBeenCalledTimes(1)
})

it('uses the dark Alidade style when the system prefers dark', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  document.body.innerHTML = baseMapHtml
  map = L.map('map').setView([42.36, -71.05], 12)
  dispose = initMapSettings(map)

  expect(tileUrl(layers(map)[0])).toContain('alidade_smooth_dark')
  expect(tileUrl(layers(map)[0])).not.toContain('api_key')
})

it('falls back to OpenStreetMap when Stadia is unavailable', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  cookies.set('map-style', 'basic')
  document.body.innerHTML = baseMapHtml
  map = L.map('map').setView([42.36, -71.05], 12)
  dispose = initMapSettings(map, { canUseStadia: false })

  expect(layers(map)).toHaveLength(1)
  expect(tileUrl(layers(map)[0])).toContain('tile.openstreetmap.org')
})

it('reuses theme presets and custom color validation, and restores the saved color', () => {
  document.body.innerHTML =
    '<div id="theme-modal"><input type="radio" name="app-theme-preset"></div><input id="theme-custom-color"><button id="theme-custom-apply"></button>'
  const active = new AbortController()
  initAppThemeControls(active.signal)
  const preset = document.querySelector<HTMLInputElement>(
    '[name="app-theme-preset"]'
  )!
  preset.value = APP_THEME_PRESETS[0].key
  preset.dispatchEvent(new Event('change', { bubbles: true }))
  expect(getSavedAppTheme()).toEqual({
    mode: 'preset',
    preset: APP_THEME_PRESETS[0].key
  })
  const custom = document.getElementById(
    'theme-custom-color'
  ) as HTMLInputElement
  custom.value = '#123456'
  document.getElementById('theme-custom-apply')!.click()
  expect(getSavedCustomAppThemeColor()).toBe('#123456')
  custom.value = 'invalid'
  document.getElementById('theme-custom-apply')!.click()
  expect(getUiStoreState().appTheme.customError).toBeTruthy()
  expect(getSavedCustomAppThemeColor()).toBe('#123456')
  active.abort()
  const restored = new AbortController()
  initAppThemeControls(restored.signal)
  expect(getUiStoreState().appTheme.activeColor).toBe('#123456')
  restored.abort()
})
