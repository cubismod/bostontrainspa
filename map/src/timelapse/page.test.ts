import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initTimelapsePage } from './page'
import {
  loadEarliestTimestamp,
  loadHistory,
  HOUR_MS,
  type Snapshot
} from './history'

vi.mock('./history', async (original) => ({
  ...(await original<typeof import('./history')>()),
  loadEarliestTimestamp: vi.fn(),
  loadHistory: vi.fn()
}))
vi.mock('../config', () => ({
  getConfig: () => ({ timelapseUrl: 'http://localhost:8000', mtKey: '' })
}))

const history = vi.mocked(loadHistory)
const earliest = vi.mocked(loadEarliestTimestamp)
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
const node = <T extends HTMLElement>(id: string) =>
  document.getElementById(`timelapse-${id}`) as T
const button = (id: string) => node<HTMLButtonElement>(id)
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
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
  history.mockReset().mockResolvedValue(frames)
  earliest.mockReset().mockResolvedValue(first + 45_731)
  vi.spyOn(Date, 'now').mockReturnValue(first + 48 * HOUR_MS)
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
  document.body.innerHTML = ''
})

describe('timelapse playback', () => {
  it('starts paused, shows all vehicles and reconciles disappearing vehicles', async () => {
    dispose = initTimelapsePage()
    await settle()
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(node<HTMLDetailsElement>('settings').open).toBe(false)
    expect(node('status').hidden).toBe(true)
    expect(history.mock.calls[0][1]).toBe(first)
    expect(history.mock.calls[0][2]).toBe(first + 24 * HOUR_MS)
    expect(node<HTMLSelectElement>('duration').value).toBe('24')
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      2
    )
    expect(button('previous').disabled).toBe(true)
    expect(document.getElementById('timelapse-route')).toBeNull()
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(
      document.querySelector('.timelapse-popup')?.textContent
    ).not.toContain('Speed:')
    document.querySelector<HTMLElement>('.leaflet-popup-close-button')!.click()
    button('next').click()
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      1
    )
    document.querySelector<HTMLElement>('.timelapse-vehicle-marker')!.click()
    expect(document.querySelector('.timelapse-popup')?.textContent).toContain(
      'Speed: 20 mph'
    )
    expect(
      document.querySelector('.timelapse-popup')?.textContent
    ).not.toContain('prediction')
    button('next').click()
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      0
    )
    expect(button('next').disabled).toBe(true)
  })

  it('uses elapsed recorded time across unequal gaps, stops at the end, and replays', async () => {
    dispose = initTimelapsePage()
    await settle()
    button('play').click()
    expect(button('play').getAttribute('aria-label')).toBe('Pause')
    tick(1000) // 600 simulated seconds at 600×.
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 2 of 3'
    )
    tick(1500)
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 2 of 3'
    )
    tick(3000)
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 3 of 3'
    )
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    button('play').click()
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 1 of 3'
    )
    const scrubber = node<HTMLInputElement>('scrubber')
    scrubber.value = String(first + 900_000)
    scrubber.dispatchEvent(new Event('input'))
    expect(button('play').getAttribute('aria-label')).toBe('Play')
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 2 of 3'
    )
  })

  it('disables playback for empty and single-snapshot histories and allows retry after error', async () => {
    history.mockResolvedValueOnce([])
    dispose = initTimelapsePage()
    await settle()
    expect(node('status').textContent).toContain('No snapshots')
    expect(node<HTMLFieldSetElement>('playback').disabled).toBe(true)
    history.mockRejectedValueOnce(new Error('History unavailable'))
    button('recent').click()
    await settle()
    expect(node('status').textContent).toBe('History unavailable')
    expect(node('status').dataset.error).toBe('true')
    history.mockResolvedValueOnce([frames[0]])
    button('recent').click()
    await settle()
    expect(node('status').dataset.error).toBe('false')
    expect(button('play').disabled).toBe(true)
    expect(button('next').disabled).toBe(true)
    expect(document.querySelectorAll('.timelapse-vehicle-marker')).toHaveLength(
      2
    )
  })

  it('ignores an obsolete response when a new range is requested', async () => {
    let resolveOld!: (snapshots: Snapshot[]) => void
    history.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve
        })
    )
    dispose = initTimelapsePage()
    await settle()
    const oldSignal = history.mock.calls[0][3]
    button('recent').click()
    await settle()
    expect(oldSignal.aborted).toBe(true)
    resolveOld([])
    await settle()
    expect(node('status').textContent).toContain('3 recorded snapshots')
    expect(node('scrubber').getAttribute('aria-valuetext')).toContain(
      'snapshot 1 of 3'
    )
  })

  it('keeps an empty earliest response empty without requesting a guessed range', async () => {
    earliest.mockResolvedValueOnce(null)
    dispose = initTimelapsePage()
    await settle()
    expect(history).not.toHaveBeenCalled()
    expect(node('status').textContent).toContain('No vehicle history available')
    expect(node<HTMLFieldSetElement>('playback').disabled).toBe(true)
    button('recent').click()
    await settle()
    expect(history).toHaveBeenCalledOnce()
    expect(node<HTMLSelectElement>('duration').value).toBe('1')
  })

  it('does not replace a user-selected range when the earliest response arrives late', async () => {
    let resolveEarliest!: (timestamp: number) => void
    earliest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveEarliest = resolve
        })
    )
    dispose = initTimelapsePage()
    const startupSignal = earliest.mock.calls[0][1]
    button('recent').click()
    await settle()
    expect(startupSignal.aborted).toBe(true)
    resolveEarliest(first)
    await settle()
    expect(history).toHaveBeenCalledOnce()
    expect(node<HTMLSelectElement>('duration').value).toBe('1')
  })

  it('allows Latest hour recovery after an earliest endpoint failure', async () => {
    earliest.mockRejectedValueOnce(new Error('Earliest request failed'))
    dispose = initTimelapsePage()
    await settle()
    expect(node('status').dataset.error).toBe('true')
    expect(history).not.toHaveBeenCalled()
    button('recent').click()
    await settle()
    expect(history).toHaveBeenCalledOnce()
    expect(node('status').dataset.error).toBe('false')
  })
})
