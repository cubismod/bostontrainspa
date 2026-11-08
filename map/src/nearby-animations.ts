import { prefersReducedMotion } from './accessibility'

interface RowSnapshot {
  top: number
  values: Map<string, string>
}

/** Animate actual rendered changes after Alpine updates its keyed rows. */
export function initNearbyAnimations(root: HTMLElement): {
  start: () => void
  stop: () => void
} {
  const list = root.querySelector('#nearby-list')
  let previous = new Map<string, RowSnapshot>()
  let frame: number | undefined
  const animations = new Map<HTMLElement, Animation>()
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')

  function cancelAnimations(): void {
    for (const animation of animations.values()) animation.cancel()
    animations.clear()
  }

  function play(
    element: HTMLElement,
    frames: Keyframe[],
    duration: number
  ): void {
    // Let quick successive updates finish without restarting the fade.
    if (animations.has(element)) return
    const animation = element.animate(frames, {
      duration,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)'
    })
    animations.set(element, animation)
    void animation.finished
      .catch(() => {})
      .finally(() => {
        if (animations.get(element) === animation) animations.delete(element)
      })
  }

  function refresh(animate: boolean): void {
    if (!animate) cancelAnimations()
    for (const [element, animation] of animations) {
      if (!element.isConnected) {
        animation.cancel()
        animations.delete(element)
      }
    }
    const next = new Map<string, RowSnapshot>()
    const rows = list?.querySelectorAll<HTMLElement>('[data-vehicle-key]') || []
    for (const row of rows) {
      const id = row.dataset.vehicleKey || ''
      const top = row.offsetTop
      const old = previous.get(id)
      const values = new Map<string, string>()
      for (const field of row.querySelectorAll<HTMLElement>(
        '[data-nearby-field]'
      )) {
        const name = field.dataset.nearbyField || ''
        const value = field.dataset.nearbyValue || ''
        values.set(name, value)
        if (
          animate &&
          name !== 'measures' &&
          old &&
          old.values.get(name) !== value &&
          field.getClientRects().length
        ) {
          play(field, [{ opacity: 0.85 }, { opacity: 1 }], 220)
        }
      }
      if (animate) {
        if (!old) {
          play(
            row,
            [
              { opacity: 0.75, transform: 'translateY(3px)' },
              { opacity: 1, transform: 'translateY(0)' }
            ],
            200
          )
        } else if (Math.abs(old.top - top) > 1) {
          play(
            row,
            [
              { transform: `translateY(${old.top - top}px)` },
              { transform: 'translateY(0)' }
            ],
            320
          )
        }
      }
      next.set(id, { top, values })
    }
    previous = next
  }

  const observer = new MutationObserver(() => {
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => {
      frame = undefined
      refresh(!prefersReducedMotion())
    })
  })
  const stop = (): void => {
    observer.disconnect()
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    cancelAnimations()
    previous.clear()
    motion?.removeEventListener('change', cancelAnimations)
  }

  return {
    start: () => {
      stop()
      if (!list || typeof HTMLElement.prototype.animate !== 'function') return
      refresh(false)
      observer.observe(list, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-nearby-value']
      })
      motion?.addEventListener('change', cancelAnimations)
    },
    stop
  }
}
