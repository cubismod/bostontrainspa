export const DESKTOP_MAP_QUERY = '(min-width: 1024px)'
const LEAFLET_BOTTOM_OFFSET_VAR = '--leaflet-bottom-offset'
const DEFAULT_LEAFLET_BOTTOM_OFFSET_PX = 56

/** Read the shared CSS offset, including the measured dock override. */
export function getLeafletBottomOffset(): number {
  const offset = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      LEAFLET_BOTTOM_OFFSET_VAR
    )
  )
  return Number.isFinite(offset) && offset >= 0
    ? offset
    : DEFAULT_LEAFLET_BOTTOM_OFFSET_PX
}

function getBottomMenuHeight(): number {
  if (window.matchMedia?.(DESKTOP_MAP_QUERY).matches) return 0
  const bottomMenu = document.getElementById('bottom-menu')
  if (!bottomMenu) return DEFAULT_LEAFLET_BOTTOM_OFFSET_PX

  const { height } = bottomMenu.getBoundingClientRect()
  if (!Number.isFinite(height) || height <= 0)
    return DEFAULT_LEAFLET_BOTTOM_OFFSET_PX

  const bottom = Number.parseFloat(getComputedStyle(bottomMenu).bottom) || 0
  return Math.ceil(height + Math.max(0, bottom))
}

export function syncLeafletBottomOffset(): void {
  const offset = `${getBottomMenuHeight()}px`

  document.documentElement.style.setProperty(LEAFLET_BOTTOM_OFFSET_VAR, offset)

  document.querySelectorAll<HTMLElement>('.leaflet-bottom').forEach((el) => {
    el.style.setProperty('bottom', offset, 'important')
  })
}

export function initLeafletBottomOffset(): void {
  syncLeafletBottomOffset()

  let rafId = 0
  const scheduleSync = (): void => {
    if (rafId !== 0) return
    rafId = requestAnimationFrame(() => {
      rafId = 0
      syncLeafletBottomOffset()
    })
  }

  window.addEventListener('resize', scheduleSync, { passive: true })
  window.addEventListener('orientationchange', scheduleSync)

  if (typeof ResizeObserver !== 'undefined') {
    const bottomMenu = document.getElementById('bottom-menu')
    if (bottomMenu) {
      const observer = new ResizeObserver(scheduleSync)
      observer.observe(bottomMenu)
    }
  }
}
