export interface CategoryZoomOptions {
  plugins: {
    zoom: {
      pan: { enabled: boolean; mode: 'x'; modifierKey?: 'ctrl' }
      zoom: {
        drag: { enabled: boolean }
        pinch: { enabled: boolean }
        mode: 'x'
        onZoomComplete?: (args: { chart: unknown }) => void
      }
      limits?: { x: { min: 'original'; max: 'original' } }
    }
  }
}

function isTouchDevice(): boolean {
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 0
    )
  } catch {
    return false
  }
}

export function getCategoryZoomOptions(
  onZoomComplete?: CategoryZoomOptions['plugins']['zoom']['zoom']['onZoomComplete']
): CategoryZoomOptions {
  const touch = isTouchDevice()
  return {
    plugins: {
      zoom: {
        pan: {
          enabled: true,
          mode: 'x',
          ...(touch ? {} : { modifierKey: 'ctrl' as const })
        },
        zoom: {
          drag: { enabled: true },
          pinch: { enabled: true },
          mode: 'x',
          ...(onZoomComplete ? { onZoomComplete } : {})
        },
        limits: { x: { min: 'original', max: 'original' } }
      }
    }
  }
}
