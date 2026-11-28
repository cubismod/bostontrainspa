import {
  HISTORY_CHUNK_MS,
  loadEarliestTimestamp,
  loadLatestTimestamp,
  loadHistory,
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
    return this.cache.has(historyChunkStart(timestamp))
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
      const cached = getCached()
      if (cached) return Promise.resolve(cached)
    }
    const run = async (): Promise<Snapshot[]> => {
      combined.throwIfAborted()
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
      key > historyChunkStart(this.bounds.earliest) &&
      !current.some((snapshot) => snapshot.timestamp <= timestamp)
    ) {
      await this.loadChunk(key - HISTORY_CHUNK_MS, signal)
    }
    signal.throwIfAborted()
    return this.cachedWindow(timestamp)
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
    this.latestExclusive = Math.floor(latest / 1000) * 1000 + 1000
    this.bounds = { ...this.bounds, latest: Math.floor(latest / 1000) * 1000 }
    return true
  }
}
