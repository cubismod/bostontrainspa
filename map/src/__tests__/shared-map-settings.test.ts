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

vi.mock('@maptiler/leaflet-maptilersdk', async () => {
  const L = await import('leaflet')
  return {
    MaptilerLayer: class extends L.Layer {
      setStyle = vi.fn()
      onAdd() {
        return this
      }
      onRemove() {
        return this
      }
    }
  }
})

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

it('preserves the newest basemap choice while the SDK loads, and saves subsequent choices', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML =
    '<div id="map"></div><button id="toggle-map-style"></button><button id="use-openstreetmap"></button><button id="use-hybrid"></button><button id="use-outdoor"></button>'
  map = L.map('map').setView([42.36, -71.05], 12)
  dispose = initMapSettings(map, 'test-key')
  document.getElementById('use-openstreetmap')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('openstreetmap')
  const rasterLayers: L.Layer[] = []
  map.eachLayer((layer) => rasterLayers.push(layer))
  expect(rasterLayers).toHaveLength(1)
  expect(rasterLayers[0]).toBeInstanceOf(L.TileLayer)
  document.getElementById('use-hybrid')!.click()
  await settle()
  expect(getSavedMapStyle()).toBe('hybrid')
  expect(
    document.getElementById('use-hybrid')!.getAttribute('aria-pressed')
  ).toBe('true')
  expect(map.hasLayer(rasterLayers[0])).toBe(false)
  const styledLayers: L.Layer[] = []
  map.eachLayer((layer) => styledLayers.push(layer))
  expect(styledLayers).toHaveLength(1)
  expect(
    (styledLayers[0] as L.Layer & { setStyle: ReturnType<typeof vi.fn> })
      .setStyle
  ).toHaveBeenLastCalledWith('hybrid-v4')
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
