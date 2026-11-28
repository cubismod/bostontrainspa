const LEAFLET_BOTTOM_OFFSET_VAR = '--leaflet-bottom-offset'
const DEFAULT_LEAFLET_BOTTOM_OFFSET_PX = 56

/** Space occupied by floating controls, relative to the map's top edge. */
export function getLeafletTopOffset(): number {
  const mapTop =
    document.getElementById('map')?.getBoundingClientRect().top || 0
  let bottom = mapTop
  for (const selector of ['.app-top-chrome', '#service-change-chip']) {
    const element = document.querySelector<HTMLElement>(selector)
    if (!element) continue
    const style = getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    bottom = Math.max(bottom, element.getBoundingClientRect().bottom)
  }
  return Math.ceil(bottom - mapTop)
}

/** Map imagery below the visible viewport must also be excluded from popups. */
function getMapToolbarBleed(): number {
  const map = document.getElementById('map')
  const viewport = map?.closest('.app-map-viewport, .timelapse-page')
  if (!map || !viewport) return 0
  return Math.max(
    0,
    map.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom
  )
}

/** Read the dock offset and the area behind the browser toolbar. */
export function getLeafletBottomOffset(): number {
  const offset = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      LEAFLET_BOTTOM_OFFSET_VAR
    )
  )
  return (
    (Number.isFinite(offset) && offset >= 0
      ? offset
      : DEFAULT_LEAFLET_BOTTOM_OFFSET_PX) + getMapToolbarBleed()
  )
}

function getBottomMenuHeight(): number {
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
  document.documentElement.style.setProperty(
    '--leaflet-top-offset',
    `${getLeafletTopOffset()}px`
  )

  document.querySelectorAll<HTMLElement>('.leaflet-bottom').forEach((el) => {
    el.style.setProperty(
      'bottom',
      `calc(${offset} + var(--app-map-toolbar-bleed))`,
      'important'
    )
  })

  const attribution = document.querySelector<HTMLElement>(
    '.leaflet-control-attribution'
  )
  document.documentElement.style.setProperty(
    '--leaflet-attribution-height',
    `${Math.ceil(attribution?.getBoundingClientRect().height || 0)}px`
  )
  document.documentElement.style.setProperty(
    '--app-action-dock-height',
    `${Math.ceil(document.querySelector('.app-bottom-actions')?.getBoundingClientRect().height || 54)}px`
  )

  const zoom = document.querySelector<HTMLElement>('.leaflet-control-zoom')
  const zoomRect = zoom?.getBoundingClientRect()
  const crowded =
    !!zoomRect &&
    ['.app-top-chrome', '#service-change-chip', '.leaflet-control-layers'].some(
      (selector) => {
        const element = document.querySelector<HTMLElement>(selector)
        if (!element) return false
        const style = getComputedStyle(element)
        if (style.display === 'none' || style.visibility === 'hidden')
          return false
        const rect = element.getBoundingClientRect()
        return (
          rect.width > 0 &&
          rect.height > 0 &&
          zoomRect.left < rect.right + 8 &&
          zoomRect.right > rect.left - 8 &&
          zoomRect.top < rect.bottom + 8 &&
          zoomRect.bottom > rect.top - 8
        )
      }
    )
  document.documentElement.classList.toggle('map-controls-crowded', crowded)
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
    const observer = new ResizeObserver(scheduleSync)
    for (const element of document.querySelectorAll<HTMLElement>(
      '#bottom-menu, .app-bottom-actions, .leaflet-control-attribution, .app-top-chrome, #service-change-chip, .leaflet-control-layers'
    )) {
      observer.observe(element)
    }
  }
}
