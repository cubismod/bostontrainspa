type PopupSourceCandidate = {
  getLatLng?: unknown
  setPopupContent?: unknown
}

type PopupOpenEventCandidate = {
  popup?: {
    _source?: unknown
  }
  layer?: unknown
}

function isMarkerLike(value: unknown): value is PopupSourceCandidate {
  if (!value || typeof value !== 'object') return false
  const candidate = value as PopupSourceCandidate
  return (
    typeof candidate.getLatLng === 'function' &&
    typeof candidate.setPopupContent === 'function'
  )
}

/**
 * Extracts the Leaflet marker-like source object from popup-open events across
 * varying event shapes (`popup._source` vs `layer`) used by Leaflet plugins.
 *
 * @param event - Unknown popup open event payload.
 * @returns Marker-like source when present, otherwise null.
 */
export function getPopupSourceMarker(
  event: unknown
): PopupSourceCandidate | null {
  if (!event || typeof event !== 'object') return null

  const candidate = event as PopupOpenEventCandidate

  const popupSource = candidate.popup?._source
  if (isMarkerLike(popupSource)) return popupSource

  const layer = candidate.layer
  if (isMarkerLike(layer)) return layer

  return null
}
