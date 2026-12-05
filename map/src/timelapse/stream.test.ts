import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HISTORY_CHUNK_MS,
  loadEarliestTimestamp,
  loadLatestTimestamp,
  loadHistory,
  type Snapshot
} from './history'
import { HistoryStream, windowSnapshotIndex } from './stream'

vi.mock('./history', async (original) => ({
  ...(await original<typeof import('./history')>()),
  loadEarliestTimestamp: vi.fn(),
  loadLatestTimestamp: vi.fn(),
  loadHistory: vi.fn()
}))
const first = Date.parse('2026-11-25T12:00:00Z')
const lifetime = () => new AbortController().signal
const history = vi.mocked(loadHistory)
const latest = vi.mocked(loadLatestTimestamp)
const flush = async () => {
  for (let i = 0; i < 15; i++) await Promise.resolve()
}
const stream = () =>
  new HistoryStream('http://localhost:8000', lifetime(), {
    requestIntervalMs: 0,
    now: () => first + 10 * HISTORY_CHUNK_MS
  })

beforeEach(() => {
  vi.mocked(loadEarliestTimestamp)
    .mockReset()
    .mockResolvedValue(first + 0.731)
  latest
    .mockReset()
    .mockResolvedValue(first + 6 * HISTORY_CHUNK_MS - 1000 + 0.852)
  history
    .mockReset()
    .mockImplementation(async (_url, from, to) =>
      [0, 30 * 60_000, 59 * 60_000]
        .map((offset) => ({ timestamp: from + offset, vehicles: [] }))
        .filter((snapshot) => snapshot.timestamp < to)
    )
})
afterEach(() => vi.useRealTimers())

describe('incremental history loading', () => {
  it('skips empty chunks in order, reuses prefetched data and preserves zero-vehicle observations', async () => {
    const source = stream()
    await source.initialize(lifetime())
    history.mockImplementation(async (_url, from) =>
      from === first + 2 * HISTORY_CHUNK_MS
        ? [{ timestamp: from + 60_000, vehicles: [] }]
        : []
    )
    await source.loadChunk(first + 2 * HISTORY_CHUNK_MS, lifetime(), {
      background: true
    })
    const next = await source.nextWindowAt(first + 30_000, lifetime())
    expect(next?.timestamp).toBe(first + 2 * HISTORY_CHUNK_MS + 60_000)
    expect(history.mock.calls.map((call) => call[1])).toEqual([
      first + 2 * HISTORY_CHUNK_MS,
      first,
      first + HISTORY_CHUNK_MS
    ])
    expect(history.mock.lastCall![5]).toEqual({ priority: 'auto' })
    expect(next!.window.snapshots[0].vehicles).toEqual([])
    expect(windowSnapshotIndex(next!.window, next!.timestamp)).toBe(0)
    await source.nextWindowAt(first + 30_000, lifetime())
    expect(history).toHaveBeenCalledTimes(3)
  })

  it('remembers empty chunks after payload eviction and stops searching at the available bound', async () => {
    const source = stream()
    await source.initialize(lifetime())
    history.mockResolvedValue([])
    expect(await source.nextWindowAt(first, lifetime())).toBeNull()
    expect(history).toHaveBeenCalledTimes(6)
    expect(source.hasChunk(first)).toBe(true)
    expect(source.hasHistory(first)).toBe(true)
    expect(await source.nextWindowAt(first, lifetime())).toBeNull()
    expect(history).toHaveBeenCalledTimes(6)
  })

  it('only carries a neighboring snapshot across a short sampling boundary', () => {
    const window = {
      start: first + HISTORY_CHUNK_MS,
      end: first + 2 * HISTORY_CHUNK_MS,
      snapshots: [
        { timestamp: first + HISTORY_CHUNK_MS - 60_000, vehicles: [] }
      ]
    }
    expect(windowSnapshotIndex(window, window.start)).toBe(0)
    expect(windowSnapshotIndex(window, window.start + 120_000)).toBe(-1)
    expect(
      windowSnapshotIndex({ ...window, snapshots: [] }, window.start)
    ).toBe(-1)
  })

  it('cancels a paced gap search before requesting another chunk', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(first + 10 * HISTORY_CHUNK_MS)
    const source = new HistoryStream('http://localhost:8000', lifetime())
    await source.initialize(lifetime())
    history.mockResolvedValue([])
    const active = new AbortController()
    const search = source.nextWindowAt(first, active.signal)
    const result = expect(search).rejects.toThrow()
    await flush()
    expect(history).toHaveBeenCalledOnce()
    active.abort()
    await result
    await vi.advanceTimersByTimeAsync(10_000)
    expect(history).toHaveBeenCalledOnce()
  })

  it('retries a failed search chunk instead of remembering it as empty', async () => {
    const source = stream()
    await source.initialize(lifetime())
    history.mockRejectedValueOnce(new Error('Unavailable'))
    await expect(source.nextWindowAt(first, lifetime())).rejects.toThrow(
      'Unavailable'
    )
    expect(source.hasChunk(first)).toBe(false)
    expect((await source.nextWindowAt(first, lifetime()))?.timestamp).toBe(
      first
    )
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('invalidates an empty latest chunk when new metadata extends the range', async () => {
    latest.mockResolvedValueOnce(first + 60_000)
    const source = stream()
    await source.initialize(lifetime())
    history.mockResolvedValueOnce([])
    await source.loadChunk(first, lifetime())
    latest.mockResolvedValueOnce(first + 120_000)
    await source.refreshLatest(lifetime())
    expect(source.hasChunk(first)).toBe(false)
    expect((await source.nextWindowAt(first, lifetime()))?.timestamp).toBe(
      first
    )
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('uses both metadata endpoints, starts with 90 minutes, and reuses cached chunks', async () => {
    const source = stream()
    expect(await source.initialize(lifetime())).toEqual({
      earliest: first,
      latest: first + 6 * HISTORY_CHUNK_MS - 1000
    })
    expect(history).not.toHaveBeenCalled()
    await source.windowAt(first + 5 * 60_000, lifetime())
    expect(history).toHaveBeenCalledOnce()
    expect(history.mock.calls[0].slice(1, 3)).toEqual([
      first,
      first + HISTORY_CHUNK_MS
    ])
    await source.windowAt(first + 15 * 60_000, lifetime())
    expect(history).toHaveBeenCalledOnce()
  })

  it('paces and serializes requests, including rapidly queued seeks', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(first + 10 * HISTORY_CHUNK_MS)
    const source = new HistoryStream('http://localhost:8000', lifetime())
    await source.initialize(lifetime())
    let finish!: (snapshots: Snapshot[]) => void
    history.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    const one = source.loadChunk(first, lifetime())
    const two = source.loadChunk(first + HISTORY_CHUNK_MS, lifetime())
    await flush()
    expect(history).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1500)
    expect(history).toHaveBeenCalledTimes(1)
    finish([])
    await one
    await vi.advanceTimersByTimeAsync(499)
    expect(history).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await two
    expect(history).toHaveBeenCalledTimes(2)
  })

  it('deduplicates same-chunk requests and skips canceled work before it reaches the server', async () => {
    const source = stream()
    await source.initialize(lifetime())
    await Promise.all([
      source.loadChunk(first, lifetime()),
      source.loadChunk(first + 60_000, lifetime()),
      source.loadChunk(first + 75 * 60_000, lifetime())
    ])
    expect(history).toHaveBeenCalledOnce()
    const canceled = new AbortController()
    canceled.abort()
    await expect(
      source.loadChunk(first + HISTORY_CHUNK_MS, canceled.signal)
    ).rejects.toThrow()
    expect(history).toHaveBeenCalledOnce()
  })

  it('returns the current chunk before fetching its neighbor and gives prefetch low priority', async () => {
    const source = stream()
    await source.initialize(lifetime())
    const window = await source.windowAt(
      first + HISTORY_CHUNK_MS - 1000,
      lifetime()
    )
    expect(history).toHaveBeenCalledOnce()
    expect(window.snapshots[window.snapshots.length - 1]?.timestamp).toBe(
      first + 59 * 60_000
    )
    await source.loadChunk(first + HISTORY_CHUNK_MS, lifetime(), {
      background: true
    })
    expect(
      source
        .cachedWindow(first)
        .snapshots.some(
          (snapshot) => snapshot.timestamp === first + HISTORY_CHUNK_MS
        )
    ).toBe(true)
    await source.loadChunk(first + 2 * HISTORY_CHUNK_MS, lifetime(), {
      background: true
    })
    expect(history.mock.lastCall![5]).toEqual({ priority: 'low' })
  })

  it('requires the target chunk even when both neighbors are cached', async () => {
    const source = stream()
    await source.initialize(lifetime())
    await source.loadChunk(first, lifetime())
    await source.loadChunk(first + 2 * HISTORY_CHUNK_MS, lifetime())
    expect(source.hasHistory(first + HISTORY_CHUNK_MS)).toBe(false)
    await source.windowAt(first + HISTORY_CHUNK_MS, lifetime())
    expect(source.hasHistory(first + HISTORY_CHUNK_MS)).toBe(true)
  })

  it('keeps at most four cached chunks instead of retaining full vehicle history', async () => {
    const source = stream()
    await source.initialize(lifetime())
    for (let hour = 0; hour < 5; hour++)
      await source.loadChunk(first + hour * HISTORY_CHUNK_MS, lifetime())
    expect(source.hasChunk(first)).toBe(false)
    expect(source.hasChunk(first + HISTORY_CHUNK_MS)).toBe(true)
    await source.loadChunk(first, lifetime())
    expect(history).toHaveBeenCalledTimes(6)
  })

  it('includes the fractional latest snapshot and refreshes only the metadata until data is needed', async () => {
    latest.mockResolvedValueOnce(first + 90_000.852)
    const source = stream()
    await source.initialize(lifetime())
    await source.loadChunk(first, lifetime())
    expect(history.mock.calls[0][2]).toBe(first + 91_000)
    latest.mockResolvedValueOnce(first + 150_000.123)
    expect(await source.refreshLatest(lifetime())).toBe(true)
    expect(source.bounds!.latest).toBe(first + 150_000)
    expect(source.hasChunk(first)).toBe(false)
    expect(history).toHaveBeenCalledOnce()
    await source.loadChunk(first, lifetime())
    expect(history.mock.lastCall![2]).toBe(first + 151_000)
  })

  it('does not request payloads when history is empty or metadata fails', async () => {
    vi.mocked(loadEarliestTimestamp).mockResolvedValueOnce(null)
    const source = stream()
    expect(await source.initialize(lifetime())).toBeNull()
    expect(latest).not.toHaveBeenCalled()
    latest.mockRejectedValueOnce(new Error('Metadata unavailable'))
    await expect(source.initialize(lifetime())).rejects.toThrow(
      'Metadata unavailable'
    )
    expect(history).not.toHaveBeenCalled()
  })
})
