import type * as L from 'leaflet'
import { createOpenStreetMapLayer, createStadiaLayer } from './base-map'
import {
  getSavedMapStyle,
  getSavedColorMode,
  saveMapStyle,
  type MapStylePreference
} from './map-preferences'
import { syncMapStyleControls } from './map-style-controls'
import { getUiStoreState, setMapStyleToggleLabel } from './ui-store'

/** Shared basemap lifecycle and controls for the live map and historical replay. */
export function initMapSettings(
  map: L.Map,
  options: {
    stadiaKey?: string
    canUseStadia?: boolean
    onLoad?: () => void
    signal?: AbortSignal
  } = {}
): () => void {
  const canUseStadia = options.canUseStadia !== false
  let selected: MapStylePreference =
    getSavedMapStyle() || (canUseStadia ? 'basic' : 'openstreetmap')
  let active: L.TileLayer | null = null
  let loadNotified = false
  const lifetime = new AbortController()
  const signal = options.signal
    ? AbortSignal.any([lifetime.signal, options.signal])
    : lifetime.signal
  const refs = {
    toggleMapStyle: document.getElementById(
      'toggle-map-style'
    ) as HTMLButtonElement | null,
    useOpenStreetMap: document.getElementById(
      'use-openstreetmap'
    ) as HTMLButtonElement | null,
    useOutdoor: document.getElementById(
      'use-outdoor'
    ) as HTMLButtonElement | null
  }
  const isDark = () => {
    const color = getSavedColorMode()
    return (
      color === 'dark' ||
      (color !== 'light' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    )
  }
  const notifyLoad = () => {
    if (loadNotified) return
    loadNotified = true
    options.onLoad?.()
  }
  function createLayer(style: MapStylePreference): L.TileLayer {
    if (style === 'openstreetmap' || !canUseStadia) {
      return createOpenStreetMapLayer()
    }
    return createStadiaLayer(style, {
      dark: isDark(),
      apiKey: options.stadiaKey
    })
  }
  function apply(style: MapStylePreference, persist = true): void {
    selected = style
    setMapStyleToggleLabel(
      getUiStoreState(),
      selected === 'streets' ? 'Switch to Basic' : 'Switch to Streets'
    )
    syncMapStyleControls(selected, refs)
    if (persist) saveMapStyle(style)
    const layer = createLayer(style)
    active?.remove()
    active = layer
    layer.on('load', notifyLoad)
    layer.addTo(map)
  }
  refs.toggleMapStyle?.addEventListener(
    'click',
    () => {
      apply(selected === 'streets' ? 'basic' : 'streets')
    },
    { signal }
  )
  refs.useOpenStreetMap?.addEventListener(
    'click',
    () => {
      apply('openstreetmap')
    },
    { signal }
  )
  refs.useOutdoor?.addEventListener(
    'click',
    () => {
      apply('outdoor')
    },
    { signal }
  )
  apply(selected, false)
  return () => {
    lifetime.abort()
    active?.remove()
    active = null
  }
}
