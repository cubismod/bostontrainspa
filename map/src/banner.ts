import { getCookie, setCookie } from './utils'
import { getUiStoreState } from './ui-store'

export interface ShutdownEvent {
  id: string
  message: string
  start: string
  end: string
  link?: string
}

interface ShutdownData {
  shutdowns: ShutdownEvent[]
}

/** Returns valid shutdowns currently in progress. */
export function getOngoingShutdowns(
  events: ShutdownEvent[],
  now = Date.now()
): ShutdownEvent[] {
  return events
    .filter((event) => {
      const start = Date.parse(event.start)
      const end = Date.parse(event.end)
      return (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start <= now &&
        end > now
      )
    })
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

/** Fetches ongoing shutdowns, failing soft when unavailable. */
export async function fetchOngoingShutdowns(
  now = Date.now()
): Promise<ShutdownEvent[]> {
  try {
    const response = await fetch(SHUTDOWNS_URL)
    if (!response.ok) return []
    const data = (await response.json()) as ShutdownData
    return getOngoingShutdowns(
      Array.isArray(data.shutdowns) ? data.shutdowns : [],
      now
    )
  } catch {
    return []
  }
}

const DISMISS_COOKIE = 'news-ticker-dismissed'
const SHUTDOWNS_URL = '/data/shutdowns.json'

function isActive(event: ShutdownEvent): boolean {
  const now = Date.now()
  return (
    new Date(event.start).getTime() <= now &&
    new Date(event.end).getTime() > now
  )
}

export function hasUndismissedShutdowns(
  events: ShutdownEvent[],
  dismissedCookie: string | null
): boolean {
  const dismissedIds = new Set(
    (dismissedCookie || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
  )
  return events.some((event) => !dismissedIds.has(event.id))
}

function escapeHtml(text: string): string {
  const div = document.createElement('div')
  div.appendChild(document.createTextNode(text))
  return div.innerHTML
}

function buildSliderHtml(events: ShutdownEvent[]): string {
  const items = events
    .map((event) => {
      const text = escapeHtml(event.message)
      if (event.link) {
        const href = escapeHtml(event.link)
        return `<span class="app-banner-msg"><a class="app-banner-link" href="${href}" target="_blank" rel="noopener">${text}</a></span>`
      }
      return `<span class="app-banner-msg">${text}</span>`
    })
    .join('')
  return `<div class="app-banner-slider" id="banner-slider"><div class="app-banner-items">${items}</div></div>`
}

function configureTicker(track: HTMLElement): void {
  const slider = track.querySelector<HTMLElement>('.app-banner-slider')!
  const items = slider.querySelector<HTMLElement>('.app-banner-items')!
  const repeat = items.cloneNode(true) as HTMLElement
  repeat.classList.add('app-banner-repeat')
  repeat.setAttribute('aria-hidden', 'true')
  repeat.setAttribute('inert', '')
  slider.appendChild(repeat)

  const update = (): void => {
    const padding = parseFloat(getComputedStyle(items).paddingRight) || 0
    const scrolling = items.scrollWidth - padding > track.clientWidth
    track.classList.toggle('is-scrolling', scrolling)
    slider.style.setProperty(
      '--banner-duration',
      `${Math.max(20, items.scrollWidth / 35)}s`
    )
  }
  const observer = new ResizeObserver(update)
  observer.observe(track)
  observer.observe(items)
  update()
}

export async function initBanner(): Promise<void> {
  const state = getUiStoreState()
  const shutdowns = await fetchOngoingShutdowns()
  state.banner.shutdowns = shutdowns
  const active = shutdowns.filter(isActive)
  if (active.length === 0) return

  const messages = active.map((s) => s.message)

  state.banner.messages = messages
  state.banner.hasActive = true

  const track = document.getElementById('banner-track')
  if (track) {
    track.innerHTML = buildSliderHtml(active)
    track.tabIndex = 0
    track.setAttribute('role', 'region')
    track.setAttribute('aria-label', 'Service alerts')
    configureTicker(track)
  }

  const dismissed = getCookie(DISMISS_COOKIE)
  state.banner.visible = hasUndismissedShutdowns(active, dismissed)

  const closeBtn = document.getElementById('banner-close')

  closeBtn?.addEventListener('click', () => {
    state.banner.visible = false
    setCookie(DISMISS_COOKIE, active.map((event) => event.id).join(','))
  })

  const toggle = (): void => {
    state.banner.visible = !state.banner.visible
    if (state.banner.visible) {
      setCookie(DISMISS_COOKIE, '', -1)
    } else {
      setCookie(DISMISS_COOKIE, active.map((event) => event.id).join(','))
    }
  }
  for (const id of ['banner-toggle', 'mobile-banner-toggle']) {
    document.getElementById(id)?.addEventListener('click', toggle)
  }
}
