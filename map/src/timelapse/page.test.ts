import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as L from 'leaflet'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initTimelapsePage } from './page'
import { HOUR_MS, HISTORY_CHUNK_MS, type Snapshot } from './history'

const api = vi.hoisted(() => ({
  bounds: null as { earliest: number; latest: number } | null,
  initialize: vi.fn(),
  windowAt: vi.fn(),
  nextWindowAt: vi.fn(),
  hasChunk: vi.fn(),
  hasHistory: vi.fn(),
  cachedWindow: vi.fn(),
  loadChunk: vi.fn(),
  refreshLatest: vi.fn()
}))
vi.mock('./stream', async (original) => ({
  ...(await original<typeof import('./stream')>()),
  HistoryStream: vi.fn(function () {
    return api
  })
}))
vi.mock('../config', () => ({
  getConfig: () => ({ timelapseUrl: 'http://localhost:8000', mtKey: '' })
}))

const first = Date.parse('2026-11-25T12:00:00Z')
const frames: Snapshot[] = [
  {
    timestamp: first,
    vehicles: [
      {
        id: 'r1',
        geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
        properties: { route: 'Red', speed: 0 }
      },
      {
        id: 'g1',
        geometry: { type: 'Point', coordinates: [-71.06, 42.37] },
        properties: { route: 'Green-E' }
      }
    ]
  },
  {
    timestamp: first + 600_000,
    vehicles: [
      {
        id: 'r1',
        geometry: { type: 'Point', coordinates: [-71.04, 42.35] },
        properties: { route: 'Red', speed: 20 }
      }
    ]
  },
  { timestamp: first + 1_800_000, vehicles: [] }
]
let observations: Snapshot[]
const windowFor = (timestamp = first) => ({
  start: Math.floor(timestamp / HISTORY_CHUNK_MS) * HISTORY_CHUNK_MS,
  end:
    Math.floor(timestamp / HISTORY_CHUNK_MS) * HISTORY_CHUNK_MS +
    HISTORY_CHUNK_MS,
  snapshots: observations
})
const node = <T extends HTMLElement>(id: string) =>
  document.getElementById(`timelapse-${id}`) as T
const button = (id: string) => node<HTMLButtonElement>(id)
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}
let dispose: (() => void) | undefined
let tick: FrameRequestCallback

beforeEach(() => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }))
  )
  document.body.innerHTML = readFileSync(
    resolve(process.cwd(), '../layouts/_default/timelapse.html'),
    'utf8'
  )
  observations = frames
  api.bounds = { earliest: first, latest: frames[2].timestamp }
  api.initialize.mockReset().mockImplementation(async () => api.bounds)
  api.windowAt
    .mockReset()
    .mockImplementation(async (timestamp: number) => windowFor(timestamp))
  api.nextWindowAt.mockReset().mockResolvedValue(null)
  api.hasChunk.mockReset().mockReturnValue(true)
  api.hasHistory.mockReset().mockReturnValue(true)
  api.cachedWindow.mockReset().mockImplementation(windowFor)
  api.loadChunk.mockReset().mockResolvedValue(frames)
  api.refreshLatest.mockReset().mockResolvedValue(false)
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ type: 'FeatureCollection', features: [] })
    })
  )
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn((callback: FrameRequestCallback) => {
      tick = callback
      return 1
    })
  )
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.spyOn(performance, 'now').mockReturnValue(0)
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.innerHTML = ''
  document.documentElement.classList.remove('a11y-reduce-motion')
})

describe('streaming timelapse controls', () => {
  it.each([false, true])(
    'frames downtown train clusters while respecting reduced motion (%s)',
    async (reduced) => {
      vi.mocked(window.matchMedia).mockImplementation(
        (query: string) =>
          ({
            matches: reduced && query === '(prefers-reduced-motion: reduce)',
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
          }) as unknown as MediaQueryList
      )
      observations = [
        {
          timestamp: first,
          vehicles: [
            {
              ...frames[0].vehicles[0],
              geometry: { type: 'Point', coordinates: [-71.0618, 42.3565] }
            },
            {
              ...frames[0].vehicles[1],
              geometry: { type: 'Point', coordinates: [-71.062, 42.357] }
            }
          ]
        },
        frames[2]
      ]
      dispose = initTimelapsePage()
      await settle()
      vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
        L.point(600, 400)
      )
      const view = vi
        .spyOn(L.Map.prototype, 'setView')
        .mockImplementation(function (this: L.Map) {
          return this
        })
      const pan = vi
        .spyOn(L.Map.prototype, 'panTo')
        .mockImplementation(function (this: L.Map) {
          return this
        })
      document
        .querySelector<HTMLElement>(
          '.timelapse-vehicle-marker[title*="Vehicle r1"]'
        )!
        .click()
      if (reduced) {
        expect(view).not.toHaveBeenCalled()
        expect(pan.mock.lastCall![1]).toMatchObject({ animate: false })
      } else {
        expect(view.mock.lastCall![1]).toBe(15.5)
        expect(view.mock.lastCall![2]).toMatchObject({ animate: false })
      }
    }
  )

  it('resumes Jump tracking after an empty overnight recording', async () => {
    observations = [
      frames[0],
      { timestamp: first + 600_000, vehicles: [] },
      { ...frames[1], timestamp: first + 1_200_000 },
      frames[2]
    ]
    dispose = initTimelapsePage()
    await settle()
    button('jump').click()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle g1"]'
      )!
      .click()
    button('play').click()
    tick(1000)
    expect(document.querySelector('.timelapse-popup')).toBeNull()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    tick(2000)
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle r1'
    )
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
  })

  it('resumes waiting playback when metadata extends the recording range', async () => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'Date'
      ]
    })
    vi.spyOn(performance, 'now').mockReturnValue(0)
    observations = [frames[0], { timestamp: first + 60_000, vehicles: [] }]
    api.bounds!.latest = first + 60_000
    dispose = initTimelapsePage()
    await settle()
    button('jump').click()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle g1"]'
      )!
      .click()
    button('play').click()
    tick(100)
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    api.refreshLatest.mockImplementationOnce(async () => {
      api.bounds!.latest = first + 180_000
      observations = [
        ...observations,
        { ...frames[1], timestamp: first + 60_001 }
      ]
      return true
    })
    await vi.advanceTimersByTimeAsync(60_000)
    await settle()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle r1'
    )
  })

  it.each([false, true])(
    'switches after 30 real playback seconds only with Jump enabled (%s)',
    async (enabled) => {
      observations = [
        frames[0],
        { ...frames[0], timestamp: first + HISTORY_CHUNK_MS }
      ]
      api.bounds!.latest = first + 3 * HISTORY_CHUNK_MS
      dispose = initTimelapsePage()
      await settle()
      node<HTMLSelectElement>('speed').value = '75'
      if (enabled) button('jump').click()
      document
        .querySelector<HTMLElement>(
          '.timelapse-vehicle-marker[title*="Vehicle r1"]'
        )!
        .click()
      button('play').click()
      tick(29_999)
      expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
        'Vehicle r1'
      )
      tick(30_000)
      expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
        enabled ? 'Vehicle g1' : 'Vehicle r1'
      )
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
    }
  )

  it('excludes paused time from the 30-second Jump interval', async () => {
    observations = [
      frames[0],
      { ...frames[0], timestamp: first + HISTORY_CHUNK_MS }
    ]
    api.bounds!.latest = first + 3 * HISTORY_CHUNK_MS
    dispose = initTimelapsePage()
    await settle()
    node<HTMLSelectElement>('speed').value = '75'
    button('jump').click()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle r1"]'
      )!
      .click()
    button('play').click()
    tick(15_000)
    button('play').click()
    vi.spyOn(performance, 'now').mockReturnValue(60_000)
    button('play').click()
    tick(74_999)
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle r1'
    )
    tick(75_000)
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle g1'
    )
  })

  it('keeps Jump off by default and toggles it without starting playback or selecting a vehicle', async () => {
    dispose = initTimelapsePage()
    await settle()
    expect(button('jump').getAttribute('aria-pressed')).toBe('false')
    button('jump').click()
    expect(button('jump').getAttribute('aria-pressed')).toBe('true')
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(document.querySelector('.timelapse-popup')).toBeNull()
    button('jump').click()
    expect(button('jump').getAttribute('aria-pressed')).toBe('false')
  })

  it.each(['cinematic', 'loose', 'reduced-motion'])(
    'continues playback with another vehicle when Jump is enabled in %s mode',
    async (mode) => {
      if (mode === 'reduced-motion') {
        vi.mocked(window.matchMedia).mockImplementation(
          (query: string) =>
            ({
              matches: query === '(prefers-reduced-motion: reduce)',
              addEventListener: vi.fn(),
              removeEventListener: vi.fn()
            }) as unknown as MediaQueryList
        )
      }
      dispose = initTimelapsePage()
      await settle()
      if (mode === 'loose') button('cinematic').click()
      const pan = vi
        .spyOn(L.Map.prototype, 'panTo')
        .mockImplementation(function (this: L.Map) {
          return this
        })
      button('jump').click()
      document
        .querySelector<HTMLElement>(
          '.timelapse-vehicle-marker[title*="Vehicle g1"]'
        )!
        .click()
      pan.mockClear()
      button('play').click()
      tick(1000)
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
      expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
        'Vehicle r1'
      )
      expect(
        document.querySelector('[data-notification-id="timelapse-tracking"]')
          ?.textContent
      ).toContain('Now tracking vehicle r1.')
      if (mode !== 'cinematic')
        expect(pan.mock.lastCall![1]).toMatchObject({ animate: false })
    }
  )

  it.each([
    [0, 'a'],
    [0.99, 'b']
  ] as const)(
    'chooses randomly from the new active vehicles after removing every stale marker (%s)',
    async (random, expected) => {
      observations = [
        frames[0],
        {
          timestamp: first + 600_000,
          vehicles: [
            { ...frames[1].vehicles[0], id: 'a' },
            { ...frames[1].vehicles[0], id: 'b' }
          ]
        },
        frames[2]
      ]
      vi.spyOn(Math, 'random').mockReturnValue(random)
      dispose = initTimelapsePage()
      await settle()
      button('jump').click()
      document
        .querySelector<HTMLElement>(
          '.timelapse-vehicle-marker[title*="Vehicle g1"]'
        )!
        .click()
      button('play').click()
      tick(1000)
      expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
        `Vehicle ${expected}`
      )
      expect(
        document.querySelectorAll('.timelapse-vehicle-marker')
      ).toHaveLength(2)
      expect(document.querySelector('[title*="Vehicle r1"]')).toBeNull()
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
    }
  )

  it('can jump repeatedly, and still hands off inactive vehicles with Jump off', async () => {
    const next = (timestamp: number, id: string): Snapshot => ({
      timestamp,
      vehicles: [{ ...frames[1].vehicles[0], id }]
    })
    observations = [
      frames[0],
      next(first + 600_000, 'a'),
      next(first + 1_200_000, 'b'),
      next(first + 1_800_000, 'c')
    ]
    api.bounds!.latest = first + 2_400_000
    dispose = initTimelapsePage()
    await settle()
    button('jump').click()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle g1"]'
      )!
      .click()
    button('play').click()
    tick(1000)
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle a'
    )
    tick(2000)
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle b'
    )
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    button('jump').click()
    tick(3000)
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Vehicle c'
    )
    expect(
      document.querySelector('[data-notification-id="timelapse-tracking"]')
        ?.textContent
    ).toContain('Now tracking vehicle c.')
  })

  it('keeps playing while waiting for another active vehicle without Jump', async () => {
    api.bounds!.latest = first + 3_600_000
    dispose = initTimelapsePage()
    await settle()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle r1"]'
      )!
      .click()
    button('play').click()
    tick(3000)
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(document.querySelector('.timelapse-popup')).toBeNull()
    expect(
      document.querySelector('[data-notification-id="timelapse-tracking"]')
        ?.textContent
    ).toContain('Waiting for another active vehicle; playback will continue.')
  })

  it('does not jump when seeking while paused or when the popup is closed manually', async () => {
    dispose = initTimelapsePage()
    await settle()
    button('jump').click()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle g1"]'
      )!
      .click()
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 600_000)
    scrubber.dispatchEvent(new Event('change'))
    expect(document.querySelector('.timelapse-popup')).toBeNull()
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    scrubber.value = String(first)
    scrubber.dispatchEvent(new Event('change'))
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle g1"]'
      )!
      .click()
    document.querySelector<HTMLElement>('.leaflet-popup-close-button')!.click()
    button('play').click()
    tick(1000)
    expect(document.querySelector('.timelapse-popup')).toBeNull()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
  })

  it('jumps to the first available recording when the initial window starts with a gap', async () => {
    observations = [{ ...frames[1], timestamp: first + 60_000 }, frames[2]]
    api.nextWindowAt.mockResolvedValueOnce({
      timestamp: first + 60_000,
      window: windowFor()
    })
    dispose = initTimelapsePage()
    await settle()
    expect(api.nextWindowAt).toHaveBeenCalledOnce()
    expect(node<HTMLInputElement>('scrubber').value).toBe(
      String(first + 60_000)
    )
    expect(node('count').textContent).toBe('1 vehicles')
    expect(node('notice').hidden).toBe(true)
    expect(button('play').getAttribute('aria-label')).toBe('Play')
  })

  it('keeps the selected marker while searching forward, then resumes at the next recording', async () => {
    api.bounds!.latest = first + 4 * HISTORY_CHUNK_MS
    api.hasChunk.mockImplementation(
      (timestamp: number) => timestamp < first + HISTORY_CHUNK_MS
    )
    dispose = initTimelapsePage()
    await settle()
    button('jump').click()
    const marker = document.querySelector<HTMLElement>(
      '.timelapse-vehicle-marker[title*="Vehicle r1"]'
    )!
    marker.click()
    api.windowAt.mockResolvedValueOnce({
      ...windowFor(first + HISTORY_CHUNK_MS),
      snapshots: []
    })
    let finish!: (value: {
      timestamp: number
      window: ReturnType<typeof windowFor>
    }) => void
    api.nextWindowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    button('play').click()
    tick(9100)
    await settle()
    expect(node('status').textContent).toBe('Looking for recorded positions…')
    expect(document.querySelector('.timelapse-popup')).not.toBeNull()
    expect(marker.isConnected).toBe(true)
    const timestamp = first + 2 * HISTORY_CHUNK_MS + 60_000
    api.hasChunk.mockReturnValue(true)
    finish({
      timestamp,
      window: {
        ...windowFor(timestamp),
        snapshots: [{ ...frames[1], timestamp }]
      }
    })
    await settle()
    expect(node<HTMLInputElement>('scrubber').value).toBe(String(timestamp))
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(node('notice').hidden).toBe(true)
    expect(document.querySelector('.timelapse-vehicle-marker')).toBe(marker)
    expect(document.querySelector('.timelapse-popup')).not.toBeNull()
    expect(
      document.querySelector('[data-notification-id="timelapse-tracking"]')
    ).toBeNull()
  })

  it('applies the latest seek when the scrubber changes within an active gap search', async () => {
    api.bounds!.latest = first + 4 * HISTORY_CHUNK_MS
    dispose = initTimelapsePage()
    await settle()
    api.hasHistory.mockReturnValue(false)
    const target = first + HISTORY_CHUNK_MS + 60_000
    api.windowAt.mockResolvedValueOnce({ ...windowFor(target), snapshots: [] })
    let finish!: (value: null) => void
    api.nextWindowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(target)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    const active = api.nextWindowAt.mock.lastCall![1] as AbortSignal
    const latest = target + 60_000
    api.windowAt.mockResolvedValueOnce({
      ...windowFor(latest),
      snapshots: [{ ...frames[1], timestamp: latest }]
    })
    scrubber.value = String(latest)
    scrubber.dispatchEvent(new Event('change'))
    expect(active.aborted).toBe(false)
    finish(null)
    await settle()
    expect(scrubber.value).toBe(String(latest))
    expect(node('notice').hidden).toBe(true)
    expect(button('play').getAttribute('aria-label')).toBe('Play')
  })

  it('aborts a gap search when seeking elsewhere and ignores its delayed result', async () => {
    api.bounds!.latest = first + 4 * HISTORY_CHUNK_MS
    dispose = initTimelapsePage()
    await settle()
    api.hasHistory.mockReturnValue(false)
    const target = first + HISTORY_CHUNK_MS
    api.windowAt.mockResolvedValueOnce({ ...windowFor(target), snapshots: [] })
    let finish!: (value: {
      timestamp: number
      window: ReturnType<typeof windowFor>
    }) => void
    api.nextWindowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(target)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    const active = api.nextWindowAt.mock.lastCall![1] as AbortSignal
    const latest = first + 2 * HISTORY_CHUNK_MS
    api.windowAt.mockResolvedValueOnce({
      ...windowFor(latest),
      snapshots: [{ ...frames[1], timestamp: latest }]
    })
    scrubber.value = String(latest)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    expect(active.aborted).toBe(true)
    finish({
      timestamp: target + 60_000,
      window: { ...windowFor(target), snapshots: [] }
    })
    await settle()
    expect(scrubber.value).toBe(String(latest))
    expect(node('count').textContent).toBe('1 vehicles')
    expect(node('notice').hidden).toBe(true)
  })

  it('renders real zero-vehicle observations and keeps playback waiting for a vehicle', async () => {
    api.bounds!.latest = first + 3_600_000
    dispose = initTimelapsePage()
    await settle()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle r1"]'
      )!
      .click()
    button('play').click()
    tick(3000)
    expect(node('count').textContent).toBe('0 vehicles')
    expect(api.nextWindowAt).not.toHaveBeenCalled()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(
      document.querySelector('[data-notification-id="timelapse-tracking"]')
    ).not.toBeNull()
  })

  it('shows an empty-history message when metadata has no actual recordings', async () => {
    observations = []
    dispose = initTimelapsePage()
    await settle()
    expect(node('count').textContent).toBe('No recorded positions')
    expect(node('status').textContent).toBe(
      'No recorded positions are available in this range.'
    )
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(api.nextWindowAt).toHaveBeenCalledOnce()
  })

  it.each(['cinematic', 'loose', 'reduced-motion'])(
    'waits for and tracks the next vehicle after the selected one disappears during %s tracking',
    async (mode) => {
      observations = [
        frames[0],
        { timestamp: first + 600_000, vehicles: [] },
        {
          timestamp: first + 1_200_000,
          vehicles: [{ ...frames[1].vehicles[0], id: 'next' }]
        }
      ]
      api.bounds!.latest = first + 1_800_000
      if (mode === 'reduced-motion') {
        vi.mocked(window.matchMedia).mockImplementation(
          (query: string) =>
            ({
              matches: query === '(prefers-reduced-motion: reduce)',
              addEventListener: vi.fn(),
              removeEventListener: vi.fn()
            }) as unknown as MediaQueryList
        )
      }
      dispose = initTimelapsePage()
      await settle()
      if (mode === 'loose') button('cinematic').click()
      document
        .querySelector<HTMLElement>(
          '.timelapse-vehicle-marker[title*="Vehicle g1"]'
        )!
        .click()
      button('play').click()
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
      vi.mocked(requestAnimationFrame).mockClear()
      tick(1000)
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
      expect(node('play-icon').textContent).toBe('pause')
      const toast = document.querySelector<HTMLElement>(
        '[data-notification-id="timelapse-tracking"]'
      )!
      expect(toast).not.toBeNull()
      expect(toast.querySelector('[data-notice-message]')?.textContent).toBe(
        'Vehicle g1 is no longer active. Waiting for another active vehicle; playback will continue.'
      )
      expect(toast.dataset.kind).toBe('info')
      expect(node('notice').hidden).toBe(true)
      expect(button('retry').hidden).toBe(true)
      expect(document.querySelector('.timelapse-popup')).toBeNull()
      expect(requestAnimationFrame).toHaveBeenCalled()
      const waitingAt = node<HTMLInputElement>('scrubber').value
      tick(2000)
      expect(button('play').getAttribute('aria-label')).toBe('Pause')
      expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
        'Vehicle next'
      )
      expect(Number(node<HTMLInputElement>('scrubber').value)).toBeGreaterThan(
        Number(waitingAt)
      )
      expect(
        document.querySelector('[data-notification-id="timelapse-tracking"]')
          ?.textContent
      ).toContain('Now tracking vehicle next.')
    }
  )

  it('keeps playing when an unselected vehicle disappears', async () => {
    dispose = initTimelapsePage()
    await settle()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle r1"]'
      )!
      .click()
    button('play').click()
    tick(1000)
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(document.querySelector('.timelapse-popup')).not.toBeNull()
    expect(node('notice').hidden).toBe(true)
  })

  it('keeps the last good map and pauses when a recording gap has no later snapshot', async () => {
    api.bounds!.latest = first + 2 * HISTORY_CHUNK_MS
    api.hasChunk.mockImplementation(
      (timestamp: number) => timestamp < first + HISTORY_CHUNK_MS
    )
    dispose = initTimelapsePage()
    await settle()
    document
      .querySelector<HTMLElement>(
        '.timelapse-vehicle-marker[title*="Vehicle r1"]'
      )!
      .click()
    api.windowAt.mockResolvedValueOnce({
      ...windowFor(first + HISTORY_CHUNK_MS),
      snapshots: []
    })
    button('play').click()
    tick(9100)
    expect(node('status').textContent).toBe('Buffering…')
    await settle()
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(node('count').textContent).toBe('2 vehicles')
    expect(document.querySelector('.timelapse-popup')).not.toBeNull()
    expect(node('status').textContent).toBe(
      'No later recorded positions are available.'
    )
    const toast = document.querySelector<HTMLElement>(
      '[data-notification-id="timelapse-tracking"]'
    )!
    expect(toast).toBeNull()
    const stoppedAt = node<HTMLInputElement>('scrubber').value
    tick(20_000)
    expect(node<HTMLInputElement>('scrubber').value).toBe(stoppedAt)
  })

  it('holds cinematic zoom during playback and stops following when the popup closes', async () => {
    observations = [
      frames[0],
      { ...frames[1], timestamp: first + 60_000 },
      { ...frames[1], timestamp: first + 120_000 }
    ]
    api.bounds!.latest = first + 120_000
    dispose = initTimelapsePage()
    await settle()
    vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
      L.point(600, 400)
    )
    vi.spyOn(L.Map.prototype, 'stop').mockImplementation(function (
      this: L.Map
    ) {
      return this
    })
    const view = vi
      .spyOn(L.Map.prototype, 'setView')
      .mockImplementation(function (this: L.Map) {
        return this
      })
    const cinematic = button('cinematic')
    expect(cinematic.getAttribute('aria-pressed')).toBe('true')
    expect(node('cinematic-icon').textContent).toBe('videocam')
    expect(view).not.toHaveBeenCalled()
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(view).toHaveBeenCalledOnce()
    const initialZoom = view.mock.lastCall![1]!
    expect(initialZoom).toBeGreaterThanOrEqual(13)
    vi.spyOn(L.Map.prototype, 'getZoom').mockReturnValue(initialZoom)
    expect(view.mock.lastCall![2]).toMatchObject({ animate: false })
    button('play').click()
    tick(100)
    expect(view).toHaveBeenCalledOnce()
    vi.spyOn(performance, 'now').mockReturnValue(1100)
    tick(1100)
    expect(view).toHaveBeenCalledOnce()
    button('play').click()
    view.mockClear()
    tick(1200)
    expect(view).not.toHaveBeenCalled()
    document.querySelector<HTMLElement>('.leaflet-popup-close-button')!.click()
    vi.spyOn(performance, 'now').mockReturnValue(2200)
    button('play').click()
    tick(1200)
    expect(view).not.toHaveBeenCalled()
    cinematic.click()
    expect(cinematic.getAttribute('aria-pressed')).toBe('false')
    expect(node('cinematic-icon').textContent).toBe('videocam_off')
    cinematic.click()
    expect(cinematic.getAttribute('aria-pressed')).toBe('true')
    expect(node('cinematic-icon').textContent).toBe('videocam')
  })

  it('leaves the camera still inside the safe area and damps panning without rezooming', async () => {
    dispose = initTimelapsePage()
    await settle()
    vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
      L.point(600, 400)
    )
    const view = vi.spyOn(L.Map.prototype, 'setView')
    let point = L.point(300, 200)
    vi.spyOn(L.Map.prototype, 'latLngToContainerPoint').mockImplementation(
      () => point
    )
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    const map = view.mock.contexts[0] as L.Map
    const zoom = map.getZoom()
    view.mockClear()
    const pan = vi.spyOn(L.Map.prototype, 'panBy').mockImplementation(function (
      this: L.Map
    ) {
      return this
    })
    button('play').click()
    vi.spyOn(performance, 'now').mockReturnValue(100)
    tick(100)
    expect(view).not.toHaveBeenCalled()
    expect(pan).not.toHaveBeenCalled()
    point = L.point(450, 200)
    vi.spyOn(performance, 'now').mockReturnValue(200)
    tick(200)
    expect(view).not.toHaveBeenCalled()
    expect(pan).toHaveBeenCalledOnce()
    expect(L.point(pan.mock.lastCall![0]).x).toBeCloseTo(
      30 * (1 - Math.exp(-100 / 250))
    )
    expect(pan.mock.lastCall![1]).toMatchObject({ animate: false })
    expect(map.getZoom()).toBe(zoom)
    point = L.point(540, 200)
    vi.spyOn(performance, 'now').mockReturnValue(250)
    tick(250)
    expect(L.point(pan.mock.lastCall![0]).x).toBe(120)
    expect(map.getZoom()).toBe(zoom)
    pan.mockClear()
    map.fire('dragstart')
    pan.mockClear()
    vi.spyOn(performance, 'now').mockReturnValue(300)
    tick(300)
    expect(pan).not.toHaveBeenCalled()
    map.fire('dragend')
    map.fire('zoomstart')
    vi.spyOn(performance, 'now').mockReturnValue(1500)
    tick(1500)
    expect(pan).not.toHaveBeenCalled()
    map.fire('zoomend')
  })

  it('uses fixed-zoom following when reduced motion is enabled', async () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          addEventListener: vi.fn(),
          removeEventListener: vi.fn()
        }) as unknown as MediaQueryList
    )
    dispose = initTimelapsePage()
    await settle()
    vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
      L.point(600, 400)
    )
    vi.spyOn(L.Map.prototype, 'stop').mockImplementation(function (
      this: L.Map
    ) {
      return this
    })
    const view = vi.spyOn(L.Map.prototype, 'setView')
    const pan = vi.spyOn(L.Map.prototype, 'panTo').mockImplementation(function (
      this: L.Map
    ) {
      return this
    })
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(view).not.toHaveBeenCalled()
    expect(pan.mock.lastCall![1]).toMatchObject({ animate: false })
  })

  it('loosely follows the open popup and stops following when it closes', async () => {
    observations = [
      frames[0],
      { ...frames[1], timestamp: first + 60_000 },
      { ...frames[2], timestamp: first + 120_000 }
    ]
    api.bounds!.latest = first + 120_000
    dispose = initTimelapsePage()
    await settle()
    button('cinematic').click()
    const pan = vi.spyOn(L.Map.prototype, 'panTo').mockImplementation(function (
      this: L.Map
    ) {
      return this
    })
    const nudge = vi.spyOn(L.Map.prototype, 'panBy')
    vi.spyOn(L.Map.prototype, 'getSize').mockImplementation(() =>
      L.point(600, 400)
    )
    vi.spyOn(L.Map.prototype, 'latLngToContainerPoint').mockImplementation(
      (position) => {
        const latLng = L.latLng(position)
        return L.point(
          300 + (latLng.lng + 71.05) * 10_000,
          200 + (42.36 - latLng.lat) * 10_000
        )
      }
    )
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(document.querySelector('#timelapse-tracking')).toBeNull()
    expect(document.querySelector('.timelapse-popup button')).toBeNull()
    expect((pan.mock.lastCall![0] as L.LatLng).lat).toBeCloseTo(42.36)
    node<HTMLSelectElement>('speed').value = '300'
    button('play').click()
    tick(100)
    expect(pan).toHaveBeenCalledTimes(1)
    expect(nudge).not.toHaveBeenCalled()
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 60_000)
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    scrubber.dispatchEvent(new Event('change'))
    expect(nudge).toHaveBeenCalledTimes(1)
    expect(L.point(nudge.mock.lastCall![0]).y).toBeCloseTo(28)
    expect(document.querySelector('.timelapse-popup')).not.toBeNull()
    document.querySelector<HTMLElement>('.leaflet-popup-close-button')!.click()
    nudge.mockClear()
    scrubber.value = String(first)
    scrubber.dispatchEvent(new Event('change'))
    button('play').click()
    tick(150)
    expect(nudge).not.toHaveBeenCalled()
  })

  it('buffers 90-minute chunks covering 90 minutes ahead and stops at that horizon', async () => {
    api.bounds!.latest = first + 4 * HISTORY_CHUNK_MS
    const cached = new Set([first])
    api.hasChunk.mockImplementation((timestamp: number) =>
      cached.has(Math.floor(timestamp / HISTORY_CHUNK_MS) * HISTORY_CHUNK_MS)
    )
    api.loadChunk.mockImplementation(async (timestamp: number) => {
      cached.add(timestamp)
      return []
    })
    api.cachedWindow.mockImplementation((timestamp = first) => ({
      ...windowFor(timestamp),
      snapshots: [
        ...frames,
        ...[1, 2]
          .filter((index) => cached.has(first + index * HISTORY_CHUNK_MS))
          .map((index) => ({
            ...frames[1],
            timestamp: first + index * HISTORY_CHUNK_MS
          }))
      ]
    }))
    dispose = initTimelapsePage()
    await settle()
    expect(api.loadChunk).not.toHaveBeenCalled()
    button('play').click()
    await settle()
    expect(api.loadChunk.mock.calls.map((call) => call[0])).toEqual([
      first + HISTORY_CHUNK_MS
    ])
    tick(9000) // Ninety recorded minutes at the default speed.
    await settle()
    expect(api.loadChunk.mock.calls.map((call) => call[0])).toEqual([
      first + HISTORY_CHUNK_MS,
      first + 2 * HISTORY_CHUNK_MS
    ])
  })

  it('changes hourly subdivisions and labels when the timeline width changes', async () => {
    api.bounds!.latest = first + 6 * HOUR_MS
    let width = 600
    Object.defineProperty(node('day-ticks'), 'clientWidth', {
      get: () => width
    })
    dispose = initTimelapsePage()
    await settle()
    const ticks = () => [
      ...document.querySelectorAll<HTMLElement>('.timelapse-time-tick')
    ]
    const wideTicks = ticks()
    expect(wideTicks).toHaveLength(11)
    expect(wideTicks[0].dataset.interval).toBe('0.5')
    expect(wideTicks.some((tick) => tick.textContent)).toBe(true)
    width = 120
    window.dispatchEvent(new Event('resize'))
    expect(ticks()).toHaveLength(5)
    expect(ticks()[0].dataset.interval).toBe('1')
    expect(ticks().filter((tick) => tick.textContent).length).toBeLessThan(
      wideTicks.filter((tick) => tick.textContent).length
    )
  })

  it('shows the available range and local midnight ticks while scrubbing, then dismisses the guide', async () => {
    vi.useFakeTimers()
    api.bounds!.latest = first + 3 * 24 * HOUR_MS
    dispose = initTimelapsePage()
    await settle()
    const guide = node('range-guide')
    expect(guide.getAttribute('aria-hidden')).toBe('true')
    expect(node<HTMLTimeElement>('range-start').dateTime).toBe(
      new Date(first).toISOString()
    )
    expect(node<HTMLTimeElement>('range-end').dateTime).toBe(
      new Date(api.bounds!.latest).toISOString()
    )
    const ticks = document.querySelectorAll<HTMLElement>('.timelapse-day-tick')
    expect(ticks.length).toBeGreaterThanOrEqual(2)
    const midnight = new Date(first)
    midnight.setHours(0, 0, 0, 0)
    midnight.setDate(midnight.getDate() + 1)
    expect(
      parseFloat(ticks[0].style.getPropertyValue('--tick-position'))
    ).toBeCloseTo(((midnight.getTime() - first) / (3 * 24 * HOUR_MS)) * 100)
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.dispatchEvent(new Event('pointerdown'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(guide.getAttribute('aria-hidden')).toBe('false')
    window.dispatchEvent(new Event('pointerup'))
    await vi.advanceTimersByTimeAsync(1400)
    expect(guide.getAttribute('aria-hidden')).toBe('true')
    scrubber.dispatchEvent(new Event('input'))
    expect(guide.getAttribute('aria-hidden')).toBe('false')
  })

  it('prefetches only one neighboring chunk while playing and does not load ahead while paused', async () => {
    api.bounds!.latest = first + 3 * HISTORY_CHUNK_MS
    api.hasChunk.mockImplementation(
      (timestamp: number) => timestamp < first + HISTORY_CHUNK_MS
    )
    let finishPrefetch!: (snapshots: Snapshot[]) => void
    api.loadChunk.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPrefetch = resolve
        })
    )
    dispose = initTimelapsePage()
    await settle()
    expect(api.loadChunk).not.toHaveBeenCalled()
    node<HTMLSelectElement>('speed').value = '1200'
    button('play').click()
    tick(100)
    tick(200)
    expect(api.loadChunk).toHaveBeenCalledOnce()
    expect(api.loadChunk.mock.calls[0][0]).toBe(first + HISTORY_CHUNK_MS)
    expect(api.loadChunk.mock.calls[0][2]).toEqual({ background: true })
    button('play').click()
    finishPrefetch([])
    await settle()
    expect(api.loadChunk).toHaveBeenCalledOnce()
  })

  it('extends the timeline with lightweight metadata while leaving idle vehicle data alone', async () => {
    vi.useFakeTimers()
    dispose = initTimelapsePage()
    await settle()
    api.refreshLatest.mockImplementationOnce(async () => {
      api.bounds!.latest = first + HOUR_MS
      return true
    })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(api.refreshLatest).toHaveBeenCalledOnce()
    expect(node<HTMLInputElement>('scrubber').max).toBe(String(first + HOUR_MS))
    expect(api.windowAt).toHaveBeenCalledOnce()
    expect(api.loadChunk).not.toHaveBeenCalled()
  })

  it('reloads an invalidated active chunk before playing refreshed history', async () => {
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'Date'
      ]
    })
    api.bounds!.latest = first + 30 * 60_000
    observations = [frames[0], { ...frames[2], timestamp: first + 20 * 60_000 }]
    dispose = initTimelapsePage()
    await settle()

    api.refreshLatest.mockImplementationOnce(async () => {
      api.bounds!.latest = first + 40 * 60_000
      observations = [
        frames[0],
        {
          ...frames[1],
          timestamp: first + 35 * 60_000,
          vehicles: [frames[1].vehicles[0]]
        }
      ]
      api.hasChunk.mockReturnValue(false)
      api.windowAt.mockImplementationOnce(async (timestamp: number) => {
        api.hasChunk.mockReturnValue(true)
        return windowFor(timestamp)
      })
      return true
    })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(api.windowAt).toHaveBeenCalledOnce()

    node<HTMLSelectElement>('speed').value = '300'
    button('play').click()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    tick(9000)
    await settle()

    expect(api.windowAt).toHaveBeenCalledTimes(2)
    expect(node<HTMLTimeElement>('time').dateTime).toBe(
      new Date(first + 40 * 60_000).toISOString()
    )
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      1
    )
  })

  it('keeps the bottom bar, covers all history and loads only the initial position', async () => {
    dispose = initTimelapsePage()
    await settle()
    expect(document.getElementById('timelapse-settings')).toBeNull()
    expect(document.getElementById('timelapse-duration')).toBeNull()
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(node<HTMLInputElement>('scrubber').min).toBe(String(first))
    expect(node<HTMLInputElement>('scrubber').max).toBe(
      String(api.bounds!.latest)
    )
    expect(api.windowAt).toHaveBeenCalledOnce()
    expect(api.windowAt.mock.calls[0][0]).toBe(first)
    expect(api.loadChunk).not.toHaveBeenCalled()
    expect(node('notice').hidden).toBe(true)
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      2
    )
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(
      document.querySelector('.timelapse-popup')?.textContent
    ).not.toContain('Speed:')
    document.querySelector<HTMLElement>('.leaflet-popup-close-button')!.click()
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 600_000)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      1
    )
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Speed: 20 mph'
    )
  })

  it('jumps to the beginning and end of history', async () => {
    dispose = initTimelapsePage()
    await settle()
    button('next').click()
    expect(node<HTMLInputElement>('scrubber').value).toBe(
      String(api.bounds!.latest)
    )
    button('previous').click()
    expect(node<HTMLInputElement>('scrubber').value).toBe(String(first))
  })

  it('renders cached history immediately while scrubbing and waits to request uncached history', async () => {
    dispose = initTimelapsePage()
    await settle()
    api.windowAt.mockClear()
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 60_000)
    scrubber.dispatchEvent(new Event('input'))
    tick(0)
    expect(api.cachedWindow).toHaveBeenCalledWith(first + 60_000)
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      2
    )
    expect(api.windowAt).not.toHaveBeenCalled()

    api.hasHistory.mockReturnValue(false)
    vi.useFakeTimers()
    scrubber.value = String(first + HOUR_MS + 60_000)
    scrubber.dispatchEvent(new Event('input'))
    expect(node('status').textContent).toBe('Loading positions…')
    expect(api.windowAt).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(75)
    await settle()
    expect(api.windowAt).toHaveBeenCalledOnce()
  })

  it('debounces dragging and reuses the active chunk for the latest selected time', async () => {
    api.hasHistory.mockReturnValue(false)
    vi.useFakeTimers()
    dispose = initTimelapsePage()
    await settle()
    let finishOld!: (value: ReturnType<typeof windowFor>) => void
    api.windowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve
        })
    )
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 60_000)
    scrubber.dispatchEvent(new Event('input'))
    scrubber.value = String(first + 120_000)
    scrubber.dispatchEvent(new Event('input'))
    expect(api.windowAt).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(api.windowAt).toHaveBeenCalledTimes(2)
    expect(api.windowAt.mock.calls[1][0]).toBe(first + 120_000)
    scrubber.value = String(first + 600_000)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    expect(api.windowAt.mock.calls[1][1].aborted).toBe(false)
    finishOld(windowFor())
    await settle()
    expect(node<HTMLTimeElement>('time').dateTime).toBe(
      new Date(first + 600_000).toISOString()
    )
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      1
    )
  })

  it('paints only the latest cached input per animation frame', async () => {
    dispose = initTimelapsePage()
    await settle()
    api.cachedWindow.mockClear()
    const scrubber = node<HTMLInputElement>('scrubber')
    for (const offset of [60_000, 120_000, 180_000]) {
      scrubber.value = String(first + offset)
      scrubber.dispatchEvent(new Event('input'))
    }
    expect(api.cachedWindow).not.toHaveBeenCalled()
    tick(16)
    expect(api.cachedWindow).toHaveBeenCalledOnce()
    expect(api.cachedWindow).toHaveBeenCalledWith(first + 180_000)
  })

  it('ignores a delayed download after seeking to another chunk', async () => {
    api.bounds!.latest = first + 3 * HOUR_MS
    dispose = initTimelapsePage()
    await settle()
    api.hasHistory.mockReturnValue(false)
    let finishOld!: (value: ReturnType<typeof windowFor>) => void
    api.windowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve
        })
    )
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 60_000)
    scrubber.dispatchEvent(new Event('change'))
    const oldSignal = api.windowAt.mock.lastCall![1] as AbortSignal
    const target = first + HISTORY_CHUNK_MS + 600_000
    api.windowAt.mockResolvedValueOnce({
      ...windowFor(target),
      snapshots: [{ ...frames[1], timestamp: target }]
    })
    scrubber.value = String(target)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    expect(oldSignal.aborted).toBe(true)
    finishOld({ ...windowFor(), snapshots: [] })
    await settle()
    expect(scrubber.value).toBe(String(target))
    expect(node<HTMLTimeElement>('time').dateTime).toBe(
      new Date(target).toISOString()
    )
  })

  it('buffers across an unloaded chunk and resumes without advancing during the wait', async () => {
    api.bounds!.latest = first + 2 * HISTORY_CHUNK_MS
    api.hasChunk.mockImplementation(
      (timestamp: number) => timestamp < first + HISTORY_CHUNK_MS
    )
    dispose = initTimelapsePage()
    await settle()
    let finishLoad!: (value: ReturnType<typeof windowFor>) => void
    api.windowAt.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishLoad = resolve
        })
    )
    button('play').click()
    tick(9100) // 91 minutes at 600×, beyond the loaded chunk.
    expect(node('status').textContent).toBe('Buffering…')
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    tick(20_000)
    api.hasChunk.mockReturnValue(true)
    finishLoad({
      start: first + HISTORY_CHUNK_MS,
      end: first + 2 * HISTORY_CHUNK_MS,
      snapshots: [{ ...frames[1], timestamp: first + HISTORY_CHUNK_MS }]
    })
    await settle()
    expect(node<HTMLTimeElement>('time').dateTime).toBe(
      new Date(first + 91 * 60_000).toISOString()
    )
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    expect(node('notice').hidden).toBe(true)
  })

  it('interpolates minute samples, pauses exactly and seeks back within the same pair', async () => {
    observations = [
      frames[0],
      { ...frames[1], timestamp: first + 60_000 },
      { ...frames[2], timestamp: first + 120_000 }
    ]
    api.bounds!.latest = first + 120_000
    dispose = initTimelapsePage()
    await settle()
    const originalMarker = document.querySelector('.timelapse-vehicle-marker')
    const positions = vi.spyOn(L.Marker.prototype, 'setLatLng')
    node<HTMLSelectElement>('speed').value = '300'
    button('play').click()
    tick(100)
    expect((positions.mock.lastCall![0] as L.LatLng).lat).toBeCloseTo(42.355)
    expect(document.querySelector('.timelapse-vehicle-marker')).toBe(
      originalMarker
    )
    button('play').click()
    positions.mockClear()
    tick(150)
    expect(positions).not.toHaveBeenCalled()
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first)
    scrubber.dispatchEvent(new Event('change'))
    await settle()
    expect(Number(scrubber.value)).toBe(first)
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    button('play').click()
    tick(400)
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      0
    )
  })

  it('keeps reduced-motion playback discrete', async () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: query === '(prefers-reduced-motion: reduce)',
          addEventListener: vi.fn(),
          removeEventListener: vi.fn()
        }) as unknown as MediaQueryList
    )
    observations = [frames[0], { ...frames[1], timestamp: first + 60_000 }]
    api.bounds!.latest = first + 60_000
    dispose = initTimelapsePage()
    await settle()
    const positions = vi.spyOn(L.Marker.prototype, 'setLatLng')
    node<HTMLSelectElement>('speed').value = '300'
    button('play').click()
    tick(100)
    expect(positions).not.toHaveBeenCalled()
    tick(200)
    expect(positions.mock.lastCall![0]).toEqual([42.35, -71.04])
  })

  it('allows retry after a failed chunk and never loads guessed ranges for empty bounds', async () => {
    api.initialize.mockResolvedValueOnce(null)
    dispose = initTimelapsePage()
    await settle()
    expect(api.windowAt).not.toHaveBeenCalled()
    expect(node('status').textContent).toContain('No vehicle history')
    api.windowAt.mockRejectedValueOnce(new Error('History unavailable'))
    button('retry').click()
    await settle()
    expect(node('status').textContent).toBe('History unavailable')
    button('retry').click()
    await settle()
    expect(node('notice').hidden).toBe(true)
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      2
    )
  })
})
