import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import {
  LOADING_OVERLAY_REMOVE_DELAY_MS,
  VEHICLES_LOADING_LABEL,
  VEHICLES_LOADING_TIMEOUT_MS,
  createLoadingSequence,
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

describe('loading sequence', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function createSequence() {
    const map = document.createElement('div')
    map.className = 'opacity-0'
    const overlay = document.createElement('div')
    document.body.appendChild(overlay)
    const state = createUiStoreState()
    const sequence = createLoadingSequence({ mapEl: map, overlay, state })
    return { map, overlay, state, sequence }
  }

  it('starts in the map phase with the default label', () => {
    const { state } = createSequence()

    expect(state.mapLoadingLabel).toBe('Loading map')
    expect(state.mapLoadingOverlayVisible).toBe(true)
  })

  it('switches to the vehicles phase without hiding the overlay on tilesLoaded', () => {
    const { overlay, state, sequence } = createSequence()

    sequence.tilesLoaded()

    expect(state.mapLoadingLabel).toBe(VEHICLES_LOADING_LABEL)
    expect(state.mapLoadingOverlayVisible).toBe(true)
    expect(overlay.classList.contains('opacity-0')).toBe(false)
  })

  it('hides the overlay when vehiclesLoaded fires after tilesLoaded', () => {
    const { overlay, state, sequence } = createSequence()

    sequence.tilesLoaded()
    sequence.vehiclesLoaded()

    expect(overlay.classList.contains('opacity-0')).toBe(true)
    vi.advanceTimersByTime(LOADING_OVERLAY_REMOVE_DELAY_MS)
    expect(state.mapLoadingOverlayVisible).toBe(false)
  })

  it('falls back to revealing the map after the vehicle timeout', () => {
    const { overlay, state, sequence } = createSequence()

    sequence.tilesLoaded()
    vi.advanceTimersByTime(VEHICLES_LOADING_TIMEOUT_MS)

    expect(overlay.classList.contains('opacity-0')).toBe(true)
    vi.advanceTimersByTime(LOADING_OVERLAY_REMOVE_DELAY_MS)
    expect(state.mapLoadingOverlayVisible).toBe(false)
  })

  it('ends loading when vehiclesLoaded fires before tilesLoaded', () => {
    const { overlay, state, sequence } = createSequence()

    sequence.vehiclesLoaded()

    expect(overlay.classList.contains('opacity-0')).toBe(true)
    vi.advanceTimersByTime(LOADING_OVERLAY_REMOVE_DELAY_MS)
    expect(state.mapLoadingOverlayVisible).toBe(false)
  })

  it('is idempotent once done', () => {
    const { state, sequence } = createSequence()

    sequence.tilesLoaded()
    sequence.vehiclesLoaded()
    sequence.vehiclesLoaded()
    sequence.tilesLoaded()

    expect(state.mapLoadingLabel).toBe(VEHICLES_LOADING_LABEL)
    vi.advanceTimersByTime(VEHICLES_LOADING_TIMEOUT_MS)
    expect(state.mapLoadingOverlayVisible).toBe(false)
  })
})
