import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  hasUndismissedShutdowns,
  initBanner,
  type ShutdownEvent
} from '../banner'

const shutdowns: ShutdownEvent[] = [
  {
    id: 'needham-line-aug14',
    message: 'Needham Line shutdown',
    start: '2026-08-14T23:00:00-04:00',
    end: '2026-08-18T03:00:00-04:00'
  }
]

describe('shutdown banner visibility', () => {
  it('shows an active shutdown when an old boolean dismissal cookie exists', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'true')).toBe(true)
  })

  it('keeps a shutdown hidden when its event id was dismissed', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'needham-line-aug14')).toBe(false)
  })

  it('shows a new shutdown when only another event was dismissed', () => {
    expect(hasUndismissedShutdowns(shutdowns, 'old-shutdown')).toBe(true)
  })
})

describe('shutdown ticker sizing', () => {
  let resize: () => void
  let track: HTMLElement
  let availableWidth: number
  let contentWidth: number

  beforeEach(() => {
    document.body.innerHTML = '<div id="banner-track"></div>'
    track = document.getElementById('banner-track')!
    availableWidth = 900
    contentWidth = 550
    Object.defineProperty(track, 'clientWidth', {
      get: () => availableWidth
    })
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resize = callback
        }
        observe(element: HTMLElement) {
          if (element.classList.contains('app-banner-items')) {
            Object.defineProperty(element, 'scrollWidth', {
              get: () =>
                contentWidth +
                (parseFloat(getComputedStyle(element).paddingRight) || 0)
            })
          }
        }
      }
    )
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          shutdowns: [
            {
              ...shutdowns[0],
              start: '2000-01-01',
              end: '2100-01-01',
              link: 'https://www.mbta.com/alerts'
            }
          ]
        })
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('keeps a single fitting alert stationary, then scrolls it on mobile', async () => {
    await initBanner()
    expect(track.classList.contains('is-scrolling')).toBe(false)

    availableWidth = 300
    resize()
    expect(track.classList.contains('is-scrolling')).toBe(true)

    // The loop spacing must not prevent an alert from fitting after resize.
    track.querySelector<HTMLElement>('.app-banner-items')!.style.paddingRight =
      '24px'
    availableWidth = 560
    resize()
    expect(track.classList.contains('is-scrolling')).toBe(false)
  })

  it('rechecks overflow when message dimensions change', async () => {
    await initBanner()
    contentWidth = 1000
    resize()
    expect(track.classList.contains('is-scrolling')).toBe(true)
  })

  it('keeps the repeated alert out of keyboard and screen reader navigation', async () => {
    availableWidth = 300
    await initBanner()
    const repeat = track.querySelector('.app-banner-repeat')!
    expect(repeat.getAttribute('aria-hidden')).toBe('true')
    expect(repeat.hasAttribute('inert')).toBe(true)
    expect(track.tabIndex).toBe(0)
  })
})
