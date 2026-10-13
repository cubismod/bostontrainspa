import type { getDomRefs } from './dom-refs'
import type { MapStylePreference } from './map-preferences'

/** Mark exactly the tile representing the current map style as selected. */
export function syncMapStyleControls(
  style: MapStylePreference,
  refs: Pick<
    ReturnType<typeof getDomRefs>,
    'toggleMapStyle' | 'useOpenStreetMap' | 'useHybrid' | 'useOutdoor'
  >
): void {
  refs.toggleMapStyle?.setAttribute(
    'aria-pressed',
    String(style === 'basic' || style === 'streets')
  )
  refs.useOpenStreetMap?.setAttribute(
    'aria-pressed',
    String(style === 'openstreetmap')
  )
  refs.useHybrid?.setAttribute('aria-pressed', String(style === 'hybrid'))
  refs.useOutdoor?.setAttribute('aria-pressed', String(style === 'outdoor'))
}
