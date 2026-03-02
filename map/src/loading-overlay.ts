export const LOADING_OVERLAY_REMOVE_DELAY_MS = 350

export function revealMap(mapElement: HTMLElement | null): void {
  if (!mapElement) return
  mapElement.classList.remove('opacity-0')
  mapElement.classList.add('opacity-100')
}

export function hideMapLoadingOverlay(
  loadingOverlay: HTMLElement | null
): void {
  if (!loadingOverlay) return
  loadingOverlay.classList.add('opacity-0', 'pointer-events-none')
  window.setTimeout(() => {
    loadingOverlay.remove()
  }, LOADING_OVERLAY_REMOVE_DELAY_MS)
}
