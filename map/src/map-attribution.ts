import type { Layer, Map } from 'leaflet'

// leaflet-maptilersdk adds this credit in onAdd but does not remove it in
// onRemove. Match its string exactly so Leaflet's attribution count balances.
const MAPTILER_SDK_ATTRIBUTION =
  '<a href="https://www.maptiler.com/copyright/" target="_blank">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">&copy; OpenStreetMap contributors</a>'

/** Balance the SDK's manually added credit when switching base maps. */
export function balanceMapTilerAttribution(layer: Layer, map: Map): void {
  layer.on('remove', () => {
    map.attributionControl.removeAttribution(MAPTILER_SDK_ATTRIBUTION)
  })
}
