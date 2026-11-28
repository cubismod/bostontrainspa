import type * as L from 'leaflet'
import { createOpenStreetMapLayer, mapTilerStyle } from './base-map'
import { balanceMapTilerAttribution } from './map-attribution'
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
  apiKey: string,
  options: {
    canUseMapTiler?: boolean
    onLoad?: () => void
    signal?: AbortSignal
  } = {}
): () => void {
  let disposed = false
  const canUseMapTiler = !!apiKey.trim() && options.canUseMapTiler !== false
  let selected =
    getSavedMapStyle() || (canUseMapTiler ? 'basic' : 'openstreetmap')
  type StyledLayer = L.Layer & { setStyle(style: string): void }
  let styled: StyledLayer | null = null
  let loading: Promise<StyledLayer | null> | null = null
  let loadTimer: ReturnType<typeof setTimeout> | undefined
  const raster = createOpenStreetMapLayer()
  if (options.onLoad) raster.on('load', options.onLoad)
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
    useHybrid: document.getElementById(
      'use-hybrid'
    ) as HTMLButtonElement | null,
    useOutdoor: document.getElementById(
      'use-outdoor'
    ) as HTMLButtonElement | null
  }
  const currentStyle = () => {
    const color = getSavedColorMode()
    return mapTilerStyle(
      selected,
      color === 'dark' ||
        (color !== 'light' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
    )
  }
  function showRaster(): void {
    styled?.remove()
    if (!map.hasLayer(raster)) raster.addTo(map)
  }
  async function apply(
    style: MapStylePreference,
    persist = true
  ): Promise<void> {
    selected = style
    setMapStyleToggleLabel(
      getUiStoreState(),
      selected === 'streets' ? 'Switch to Basic' : 'Switch to Streets'
    )
    syncMapStyleControls(selected, refs)
    if (persist) saveMapStyle(style)
    if (style === 'openstreetmap' || !canUseMapTiler) {
      showRaster()
      return
    }
    if (!loading) {
      loading = import('@maptiler/leaflet-maptilersdk')
        .then(({ MaptilerLayer }) => {
          if (disposed || signal.aborted) return null
          styled = new MaptilerLayer({ apiKey, style: currentStyle() })
          balanceMapTilerAttribution(styled, map)
          loadTimer = setTimeout(() => options.onLoad?.(), 800)
          return styled
        })
        .catch(() => null)
    }
    const layer = await loading
    if (disposed || signal.aborted || selected !== style) return
    if (!layer) {
      showRaster()
      return
    }
    if (!map.hasLayer(layer)) layer.addTo(map)
    layer.setStyle(currentStyle())
    raster.remove()
  }
  refs.toggleMapStyle?.addEventListener(
    'click',
    () => {
      void apply(selected === 'streets' ? 'basic' : 'streets')
    },
    { signal }
  )
  refs.useOpenStreetMap?.addEventListener(
    'click',
    () => {
      void apply('openstreetmap')
    },
    { signal }
  )
  refs.useHybrid?.addEventListener(
    'click',
    () => {
      void apply('hybrid')
    },
    { signal }
  )
  refs.useOutdoor?.addEventListener(
    'click',
    () => {
      void apply('outdoor')
    },
    { signal }
  )
  void apply(selected, false)
  return () => {
    disposed = true
    lifetime.abort()
    clearTimeout(loadTimer)
    styled?.remove()
    raster.remove()
  }
}
