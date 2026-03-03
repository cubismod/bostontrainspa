import { describe, expect, it } from 'vitest'

import { getPopupSourceMarker } from '../popup-events'

describe('getPopupSourceMarker', () => {
  it('returns popup source marker from map popupopen event', () => {
    const marker = {
      getLatLng: () => ({ lat: 42, lng: -71 }),
      setPopupContent: () => {}
    }

    const result = getPopupSourceMarker({
      popup: {
        _source: marker
      }
    })

    expect(result).toBe(marker)
  })

  it('falls back to layer marker shape when available', () => {
    const marker = {
      getLatLng: () => ({ lat: 42, lng: -71 }),
      setPopupContent: () => {}
    }

    const result = getPopupSourceMarker({ layer: marker })
    expect(result).toBe(marker)
  })

  it('returns null for popup object without marker source', () => {
    const popupLike = {
      getLatLng: () => ({ lat: 42, lng: -71 })
    }

    const result = getPopupSourceMarker({ layer: popupLike })
    expect(result).toBeNull()
  })
})
