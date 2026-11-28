import * as L from 'leaflet'
import type { MapStylePreference } from './map-preferences'

export function mapTilerStyle(
  style: MapStylePreference,
  dark: boolean
): string {
  if (style === 'hybrid') return 'hybrid-v4'
  if (style === 'outdoor') return 'outdoor-v4'
  if (style === 'streets') return dark ? 'streets-v2-dark' : 'streets-v2'
  return dark ? 'basic-v2-dark' : 'basic-v2'
}

export function createOpenStreetMapLayer(): L.TileLayer {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  })
}
