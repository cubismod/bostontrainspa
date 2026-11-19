import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  fetchOngoingShutdowns,
  hasUndismissedShutdowns,
  initBanner,
  getOngoingShutdowns,
  type ShutdownEvent
} from '../banner'
import { getUiStoreState } from '../ui-store'
import { getCookie } from '../utils'

const shutdowns: ShutdownEvent[] = [
  {
    id: 'needham-line-aug14',
    message: 'Needham Line shutdown',
    start: '2026-08-14T23:00:00-04:00',
    end: '2026-08-18T03:00:00-04:00'
  }
]

describe('ongoing shutdowns', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps only ongoing changes, removes ended or invalid events, and sorts by start', () => {
    const active = {
      id: 'active',
      message: 'Active service change',
      start: '2026-11-07T00:00:00-05:00',
      end: '2026-11-16T03:00:00-05:00'
    }
    const activeLater = {
      id: 'active-later',
      message: 'Later active service change',
      start: '2026-11-07T06:00:00-05:00',
      end: '2026-11-16T03:00:00-05:00'
    }
    const future = {
      id: 'future',
      message: 'Future service change',
      start: '2026-11-20T00:00:00-05:00',
      end: '2026-11-23T03:00:00-05:00'
    }
    const ended = {
      id: 'ended',
      message: 'Ended service change',
      start: '2026-11-01T00:00:00-04:00',
      end: '2026-11-07T00:00:00-05:00'
    }
    const invalid = {
      id: 'invalid',
      message: 'Invalid service change',
      start: 'invalid',
      end: '2026-11-23T03:00:00-05:00'
    }

    expect(
      getOngoingShutdowns(
        [future, invalid, ended, activeLater, active] satisfies ShutdownEvent[],
        Date.parse('2026-11-07T12:00:00-05:00')
      )
    ).toEqual([active, activeLater])
  })

  it('loads the shutdown data endpoint and returns only ongoing items', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        shutdowns: [
          {
            id: 'ongoing',
            message: 'Ongoing service change',
            start: '2026-11-07T00:00:00-05:00',
            end: '2026-11-16T03:00:00-05:00'
          },
          {
            id: 'future',
            message: 'Future service change',
            start: '2026-11-20T00:00:00-05:00',
            end: '2026-11-23T03:00:00-05:00'
          },
          {
            id: 'past',
            message: 'Past service change',
            start: '2026-11-01T00:00:00-04:00',
            end: '2026-11-07T00:00:00-05:00'
          }
        ]
      })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      fetchOngoingShutdowns(Date.parse('2026-11-07T12:00:00-05:00'))
    ).resolves.toMatchObject([{ id: 'ongoing' }])
    expect(fetchMock).toHaveBeenCalledWith('/data/shutdowns.json')
  })
})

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
    document.cookie = ''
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

  it('shares dismissal and reopening between mobile and desktop notice controls', async () => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<button id="banner-toggle"></button><button id="mobile-banner-toggle"></button>'
    )
    await initBanner()
    const state = getUiStoreState()
    expect(state.banner.visible).toBe(true)

    document.getElementById('mobile-banner-toggle')!.click()
    expect(state.banner.visible).toBe(false)
    expect(getCookie('news-ticker-dismissed')).toBe(shutdowns[0].id)
    // A reload must respect the same dismissal on either form factor.
    await initBanner()
    expect(state.banner.visible).toBe(false)
  })

  it('clears the dismissal when the mobile notice control reopens the chip', async () => {
    document.cookie = `news-ticker-dismissed=${shutdowns[0].id}`
    document.body.insertAdjacentHTML(
      'beforeend',
      '<button id="mobile-banner-toggle"></button>'
    )
    await initBanner()
    const state = getUiStoreState()
    expect(state.banner.visible).toBe(false)
    document.getElementById('mobile-banner-toggle')!.click()
    expect(state.banner.visible).toBe(true)
    expect(getCookie('news-ticker-dismissed')).toBe('')
  })
})
