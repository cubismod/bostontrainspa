import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  HOUR_MS,
  HISTORY_CHUNK_MS,
  historyRanges,
  loadEarliestTimestamp,
  loadLatestTimestamp,
  loadHistory,
  localDateTime,
  snapshotIndexAt
} from './history'

const start = Date.parse('2026-11-25T12:00:00Z')
const vehicle = (overrides = {}) => ({
  type: 'Feature',
  geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
  properties: {
    route: 'Red',
    'marker-symbol': 'rail',
    speed: 0,
    stop_eta: 'live prediction'
  },
  ...overrides
})

afterEach(() => vi.unstubAllGlobals())

describe('earliest history timestamp', () => {
  it('reads the uncached earliest endpoint and accepts fractional seconds and empty history', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        earliest_timestamp: '2026-11-25T12:00:45.731596Z'
      })
    })
    vi.stubGlobal('fetch', fetcher)
    await expect(
      loadEarliestTimestamp(
        'http://localhost:8000/',
        new AbortController().signal
      )
    ).resolves.toBe(start + 45_731)
    expect(fetcher).toHaveBeenCalledWith(
      'http://localhost:8000/historical/vehicles/earliest',
      expect.objectContaining({
        cache: 'no-store',
        signal: expect.any(AbortSignal)
      })
    )
    fetcher.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ earliest_timestamp: null })
    })
    await expect(
      loadEarliestTimestamp(
        'http://localhost:8000',
        new AbortController().signal
      )
    ).resolves.toBeNull()
  })

  it('reports endpoint and malformed response errors', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    vi.stubGlobal('fetch', fetcher)
    await expect(
      loadEarliestTimestamp(
        'http://localhost:8000',
        new AbortController().signal
      )
    ).rejects.toThrow('500')
    fetcher.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ earliest_timestamp: 'invalid' })
    })
    await expect(
      loadEarliestTimestamp(
        'http://localhost:8000',
        new AbortController().signal
      )
    ).rejects.toThrow('invalid earliest timestamp')
  })
})

it('reads the uncached latest endpoint with fractional seconds and supports empty history', async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ latest_timestamp: '2026-11-25T12:01:45.852008Z' })
  })
  vi.stubGlobal('fetch', fetcher)
  await expect(
    loadLatestTimestamp('http://localhost:8000/', new AbortController().signal)
  ).resolves.toBe(start + 105_852)
  expect(fetcher).toHaveBeenCalledWith(
    'http://localhost:8000/historical/vehicles/latest',
    expect.objectContaining({ cache: 'no-store' })
  )
  fetcher.mockResolvedValueOnce({
    ok: true,
    json: async () => ({ latest_timestamp: null })
  })
  await expect(
    loadLatestTimestamp('http://localhost:8000', new AbortController().signal)
  ).resolves.toBeNull()
})

describe('90-minute history requests', () => {
  it('splits a partial multi-hour range into adjacent inclusive/exclusive intervals', () => {
    expect(historyRanges(start, start + 2.5 * HOUR_MS)).toEqual([
      [start, start + HISTORY_CHUNK_MS],
      [start + HISTORY_CHUNK_MS, start + 2.5 * HOUR_MS]
    ])
    expect(() => historyRanges(start, start)).toThrow()
    expect(() => historyRanges(NaN, start)).toThrow()
    expect(() => historyRanges(start, start + 121 * HOUR_MS)).toThrow()
  })

  it('sorts snapshots, enforces boundaries, preserves empty frames and drops invalid points', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          snapshots: [
            {
              timestamp: new Date(start + 600_000).toISOString(),
              vehicles: { v1: vehicle() }
            },
            { timestamp: new Date(start).toISOString(), vehicles: {} },
            {
              timestamp: new Date(start + HISTORY_CHUNK_MS).toISOString(),
              vehicles: { boundary: vehicle() }
            },
            { timestamp: 'bad', vehicles: {} }
          ]
        })
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          snapshots: [
            {
              timestamp: new Date(start + HISTORY_CHUNK_MS).toISOString(),
              vehicles: {
                v1: vehicle({ properties: { route: 'Red', speed: null } }),
                invalid: vehicle({
                  geometry: { type: 'Point', coordinates: [0, 100] }
                }),
                building: vehicle({
                  properties: { route: 'Red', 'marker-symbol': 'building' }
                })
              }
            }
          ]
        })
      })
    vi.stubGlobal('fetch', fetcher)
    const progress = vi.fn()
    const result = await loadHistory(
      'http://localhost:8000/',
      start,
      start + 2 * HOUR_MS,
      new AbortController().signal,
      progress
    )
    expect(fetcher).toHaveBeenCalledTimes(2)
    const urls = fetcher.mock.calls.map(([url]) => url as URL)
    expect(urls[0].pathname).toBe('/historical/vehicles')
    expect(urls[0].searchParams.get('start')).toBe('2026-11-25T12:00:00.000Z')
    expect(urls[0].searchParams.get('end')).toBe('2026-11-25T13:30:00.000Z')
    expect(urls[0].searchParams.get('end')).toBe(
      urls[1].searchParams.get('start')
    )
    expect(result.map((frame) => frame.timestamp)).toEqual([
      start,
      start + 600_000,
      start + HISTORY_CHUNK_MS
    ])
    expect(result[0].vehicles).toEqual([])
    expect(result[1].vehicles[0].properties.speed).toBe(0)
    expect(result[1].vehicles[0].properties).not.toHaveProperty('stop_eta')
    expect(result[2].vehicles.map((v) => v.id)).toEqual(['v1'])
    expect(result[2].vehicles[0].properties).not.toHaveProperty('speed')
    expect(progress).toHaveBeenLastCalledWith(2, 2)
  })

  it('fails on an chunk error rather than returning a partial timelapse', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 422 })
    )
    await expect(
      loadHistory(
        'http://localhost:8000',
        start,
        start + HOUR_MS,
        new AbortController().signal
      )
    ).rejects.toThrow('422')
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    )
    await expect(
      loadHistory(
        'http://localhost:8000',
        start,
        start + HOUR_MS,
        new AbortController().signal
      )
    ).rejects.toThrow('invalid history')
  })

  it('does not issue requests after cancellation', async () => {
    const controller = new AbortController()
    const fetcher = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ snapshots: [] }) })
    vi.stubGlobal('fetch', fetcher)
    await expect(
      loadHistory(
        'http://localhost:8000',
        start,
        start + 3 * HOUR_MS,
        controller.signal,
        () => controller.abort()
      )
    ).rejects.toThrow()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

it('selects the actual observation at or before a seek time, including irregular gaps', () => {
  const snapshots = [start, start + 600_000, start + HOUR_MS].map(
    (timestamp) => ({ timestamp, vehicles: [] })
  )
  expect(snapshotIndexAt([], start)).toBe(-1)
  expect(snapshotIndexAt(snapshots, start - 1)).toBe(-1)
  expect(snapshotIndexAt(snapshots, start)).toBe(0)
  expect(snapshotIndexAt(snapshots, start + 3_000_000)).toBe(1)
  expect(snapshotIndexAt(snapshots, start + HOUR_MS)).toBe(2)
})

it('round trips a local datetime value at minute precision', () => {
  expect(new Date(localDateTime(start)).getTime()).toBe(start)
})
