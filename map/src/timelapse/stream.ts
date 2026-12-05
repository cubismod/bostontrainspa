import {
  HISTORY_CHUNK_MS,
  MAX_SNAPSHOT_GAP_MS,
  loadEarliestTimestamp,
  loadLatestTimestamp,
  loadHistory,
  snapshotIndexAt,
  type Snapshot
} from './history'

export interface HistoryBounds {
  earliest: number
  latest: number
}

export interface HistoryWindow {
  start: number
  end: number
  snapshots: Snapshot[]
}

/** Carry a neighboring observation only across an ordinary sampling boundary. */
export function windowSnapshotIndex(
  window: HistoryWindow,
  timestamp: number
): number {
  const index = snapshotIndexAt(window.snapshots, timestamp)
  const snapshot = window.snapshots[index]
  if (
    !snapshot ||
    (snapshot.timestamp < window.start &&
      timestamp - snapshot.timestamp > MAX_SNAPSHOT_GAP_MS)
  )
    return -1
  return index
}

export const historyChunkStart = (timestamp: number): number =>
  Math.floor(timestamp / HISTORY_CHUNK_MS) * HISTORY_CHUNK_MS

function waitForRequestSlot(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

/** A serial, paced loader with a bounded cache of complete 90-minute chunks. */
export class HistoryStream {
  bounds: HistoryBounds | null = null
  private cache = new Map<number, Snapshot[]>()
  // Keep lightweight negative results even after their payload cache is evicted.
  private emptyChunks = new Set<number>()
  private queue: Promise<unknown> = Promise.resolve()
  private lastRequest = -Infinity
  private latestExclusive = Infinity

  constructor(
    private baseUrl: string,
    private lifetime: AbortSignal,
    private options: { requestIntervalMs?: number; now?: () => number } = {}
  ) {}

  private now(): number {
    return (this.options.now ?? Date.now)()
  }

  hasChunk(timestamp: number): boolean {
    const key = historyChunkStart(timestamp)
    return this.cache.has(key) || this.emptyChunks.has(key)
  }

  loadChunk(
    timestamp: number,
    signal: AbortSignal,
    options: { background?: boolean } = {}
  ): Promise<Snapshot[]> {
    const key = historyChunkStart(timestamp)
    const combined = AbortSignal.any([signal, this.lifetime])
    const getCached = () => {
      const data = this.cache.get(key)
      if (data) {
        this.cache.delete(key)
        this.cache.set(key, data)
      }
      return data
    }
    if (!combined.aborted) {
      if (this.emptyChunks.has(key)) return Promise.resolve([])
      const cached = getCached()
      if (cached) return Promise.resolve(cached)
    }
    const run = async (): Promise<Snapshot[]> => {
      combined.throwIfAborted()
      if (this.emptyChunks.has(key)) return []
      const cached = getCached()
      if (cached) return cached
      await waitForRequestSlot(
        this.lastRequest +
          (this.options.requestIntervalMs ?? 2000) -
          this.now(),
        combined
      )
      combined.throwIfAborted()
      const end = Math.min(key + HISTORY_CHUNK_MS, this.latestExclusive)
      if (end <= key) return []
      this.lastRequest = this.now()
      const data = await loadHistory(
        this.baseUrl,
        key,
        end,
        combined,
        undefined,
        { priority: options.background ? 'low' : 'auto' }
      )
      combined.throwIfAborted()
      this.cache.delete(key)
      this.cache.set(key, data)
      if (data.length === 0) this.emptyChunks.add(key)
      while (this.cache.size > 4)
        this.cache.delete(this.cache.keys().next().value!)
      return data
    }
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => {})
    return result
  }

  async initialize(signal: AbortSignal): Promise<HistoryBounds | null> {
    const combined = AbortSignal.any([signal, this.lifetime])
    const earliest = await loadEarliestTimestamp(this.baseUrl, combined)
    combined.throwIfAborted()
    if (earliest === null) return (this.bounds = null)
    const latest = await loadLatestTimestamp(this.baseUrl, combined)
    combined.throwIfAborted()
    if (latest === null) return (this.bounds = null)
    if (latest < earliest)
      throw new Error('History bounds changed. Please retry.')
    // Snapshot labels round down to seconds. The API's exclusive end must still
    // include the original fractional timestamp of the latest observation.
    this.latestExclusive = Math.floor(latest / 1000) * 1000 + 1000
    this.bounds = {
      earliest: Math.floor(earliest / 1000) * 1000,
      latest: Math.floor(latest / 1000) * 1000
    }
    return this.bounds
  }

  cachedWindow(timestamp: number): HistoryWindow {
    const start = historyChunkStart(timestamp)
    const snapshots = [-HISTORY_CHUNK_MS, 0, HISTORY_CHUNK_MS].flatMap(
      (offset) => this.cache.get(start + offset) ?? []
    )
    return { start, end: start + HISTORY_CHUNK_MS, snapshots }
  }

  hasHistory(timestamp: number): boolean {
    const key = historyChunkStart(timestamp)
    if (this.bounds && this.emptyChunks.has(key)) return true
    const current = this.cache.get(key)
    return (
      !!this.bounds &&
      !!current &&
      (this.cache.has(key - HISTORY_CHUNK_MS) ||
        key === historyChunkStart(this.bounds.earliest) ||
        (current.length > 0 && current[0].timestamp <= timestamp))
    )
  }

  async windowAt(
    timestamp: number,
    signal: AbortSignal
  ): Promise<HistoryWindow> {
    const key = historyChunkStart(timestamp)
    const current = await this.loadChunk(key, signal)
    if (
      this.bounds &&
      current.length > 0 &&
      key > historyChunkStart(this.bounds.earliest) &&
      !current.some((snapshot) => snapshot.timestamp <= timestamp)
    ) {
      await this.loadChunk(key - HISTORY_CHUNK_MS, signal)
    }
    signal.throwIfAborted()
    return this.cachedWindow(timestamp)
  }

  /** Find the next actual observation without loading all history into memory. */
  async nextWindowAt(
    timestamp: number,
    signal: AbortSignal
  ): Promise<{ timestamp: number; window: HistoryWindow } | null> {
    const combined = AbortSignal.any([signal, this.lifetime])
    combined.throwIfAborted()
    if (!this.bounds) return null
    const target = Math.max(this.bounds.earliest, timestamp)
    for (
      let key = historyChunkStart(target);
      key <= historyChunkStart(this.bounds.latest);
      key += HISTORY_CHUNK_MS
    ) {
      const snapshots = await this.loadChunk(key, combined)
      combined.throwIfAborted()
      const index = snapshotIndexAt(snapshots, target)
      const next =
        snapshots[index]?.timestamp === target
          ? snapshots[index]
          : snapshots[index + 1]
      if (next && next.timestamp <= this.bounds.latest) {
        return {
          timestamp: next.timestamp,
          window: this.cachedWindow(next.timestamp)
        }
      }
    }
    return null
  }

  async refreshLatest(signal: AbortSignal): Promise<boolean> {
    if (!this.bounds) return false
    const latest = await loadLatestTimestamp(
      this.baseUrl,
      AbortSignal.any([signal, this.lifetime])
    )
    signal.throwIfAborted()
    if (
      latest === null ||
      Math.floor(latest / 1000) * 1000 <= this.bounds.latest
    )
      return false
    this.cache.delete(historyChunkStart(this.bounds.latest))
    this.emptyChunks.delete(historyChunkStart(this.bounds.latest))
    this.latestExclusive = Math.floor(latest / 1000) * 1000 + 1000
    this.bounds = { ...this.bounds, latest: Math.floor(latest / 1000) * 1000 }
    return true
  }
}
