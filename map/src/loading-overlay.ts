import {
  setMapLoadingLabel,
  setMapLoadingOverlayVisible,
  type UiStoreState
} from './ui-store'

export const LOADING_OVERLAY_REMOVE_DELAY_MS = 350
export const VEHICLES_LOADING_LABEL = 'Finding trains'
export const VEHICLES_LOADING_TIMEOUT_MS = 30000

type LoadingPhase = 'map' | 'vehicles' | 'done'

export function revealMap(mapElement: HTMLElement | null): void {
  if (!mapElement) return
  mapElement.classList.remove('opacity-0')
  mapElement.classList.add('opacity-100')
}

export function hideMapLoadingOverlay(
  loadingOverlay: HTMLElement | null,
  state: UiStoreState
): void {
  if (!loadingOverlay) return
  loadingOverlay.classList.add('opacity-0', 'pointer-events-none')
  window.setTimeout(() => {
    setMapLoadingOverlayVisible(state, false)
  }, LOADING_OVERLAY_REMOVE_DELAY_MS)
}

export interface LoadingSequenceDeps {
  mapEl: HTMLElement | null
  overlay: HTMLElement | null
  state: UiStoreState
  timeoutMs?: number
}

export interface LoadingSequence {
  tilesLoaded: () => void
  vehiclesLoaded: () => void
}

/**
 * Two-phase loading sequence: the overlay starts on the "Loading map" phase
 * until base tiles are ready, then switches to "Finding trains" until the
 * first vehicle payload arrives (or a timeout reveals the map as a fallback).
 */
export function createLoadingSequence(
  deps: LoadingSequenceDeps
): LoadingSequence {
  const { mapEl, overlay, state } = deps
  const timeoutMs = deps.timeoutMs ?? VEHICLES_LOADING_TIMEOUT_MS
  let phase: LoadingPhase = 'map'
  let fallbackTimer: number | null = null

  function finish(): void {
    if (phase === 'done') return
    phase = 'done'
    if (fallbackTimer !== null) {
      window.clearTimeout(fallbackTimer)
      fallbackTimer = null
    }
    revealMap(mapEl)
    hideMapLoadingOverlay(overlay, state)
  }

  return {
    tilesLoaded(): void {
      if (phase !== 'map') return
      phase = 'vehicles'
      setMapLoadingLabel(state, VEHICLES_LOADING_LABEL)
      fallbackTimer = window.setTimeout(finish, timeoutMs)
    },
    vehiclesLoaded: finish
  }
}
