import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import {
  LOADING_OVERLAY_REMOVE_DELAY_MS,
  hideMapLoadingOverlay,
  revealMap
} from '../loading-overlay'
import { createUiStoreState, setMapLoadingOverlayVisible } from '../ui-store'

describe('loading overlay helpers', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('reveals the map by swapping opacity classes', () => {
    const map = document.createElement('div')
    map.className = 'opacity-0 select-none'

    revealMap(map)

    expect(map.classList.contains('opacity-0')).toBe(false)
    expect(map.classList.contains('opacity-100')).toBe(true)
  })

  it('fades the loading overlay and hides it after the delay', () => {
    const overlay = document.createElement('div')
    document.body.appendChild(overlay)
    const state = createUiStoreState()
    setMapLoadingOverlayVisible(state, true)

    hideMapLoadingOverlay(overlay, state)

    expect(overlay.classList.contains('opacity-0')).toBe(true)
    expect(overlay.classList.contains('pointer-events-none')).toBe(true)
    expect(document.body.contains(overlay)).toBe(true)

    vi.advanceTimersByTime(LOADING_OVERLAY_REMOVE_DELAY_MS)

    expect(document.body.contains(overlay)).toBe(true)
    expect(state.mapLoadingOverlayVisible).toBe(false)
  })
})
