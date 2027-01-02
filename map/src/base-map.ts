import * as L from 'leaflet'
import type { MapStylePreference } from './map-preferences'

type StadiaStyle = Exclude<MapStylePreference, 'openstreetmap'>

const STADIA_TILE_URLS: Record<StadiaStyle, { light: string; dark?: string }> =
  {
    basic: {
      light:
        'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png',
      dark: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png'
    },
    streets: {
      light: 'https://tiles.stadiamaps.com/tiles/osm_bright/{z}/{x}/{y}{r}.png'
    },
    outdoor: {
      light: 'https://tiles.stadiamaps.com/tiles/outdoors/{z}/{x}/{y}{r}.png'
    }
  }

const STADIA_ATTRIBUTION =
  '&copy; <a href="https://stadiamaps.com/attribution/" target="_blank">Stadia Maps</a> &copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'

export function stadiaTileUrl(
  style: StadiaStyle,
  dark: boolean,
  apiKey = ''
): string {
  const urls = STADIA_TILE_URLS[style]
  const url = (dark && urls.dark) || urls.light
  const key = apiKey.trim()
  return key ? `${url}?api_key=${encodeURIComponent(key)}` : url
}

export function createStadiaLayer(
  style: StadiaStyle,
  options: { dark: boolean; apiKey?: string }
): L.TileLayer {
  return L.tileLayer(stadiaTileUrl(style, options.dark, options.apiKey), {
    attribution: STADIA_ATTRIBUTION,
    maxZoom: 20
  })
}

export function createOpenStreetMapLayer(): L.TileLayer {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  })
}
