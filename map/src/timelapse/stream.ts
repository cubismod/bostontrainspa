import {
  HOUR_MS,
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

export const historyHour = (timestamp: number): number =>
  Math.floor(timestamp / HOUR_MS) * HOUR_MS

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

/** A serial, paced loader with a bounded cache of complete UTC-hour chunks. */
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
    return this.cache.has(historyHour(timestamp))
  }

  loadChunk(
    timestamp: number,
    signal: AbortSignal,
    options: { background?: boolean } = {}
  ): Promise<Snapshot[]> {
    const key = historyHour(timestamp)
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
      const end = Math.min(key + HOUR_MS, this.latestExclusive)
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
    const start = historyHour(timestamp)
    const snapshots = [-HOUR_MS, 0, HOUR_MS].flatMap(
      (offset) => this.cache.get(start + offset) ?? []
    )
    return { start, end: start + HOUR_MS, snapshots }
  }

  async windowAt(
    timestamp: number,
    signal: AbortSignal
  ): Promise<HistoryWindow> {
    const key = historyHour(timestamp)
    const current = await this.loadChunk(key, signal)
    if (
      this.bounds &&
      key > historyHour(this.bounds.earliest) &&
      !current.some((snapshot) => snapshot.timestamp <= timestamp)
    ) {
      await this.loadChunk(key - HOUR_MS, signal)
    }
    if (
      this.bounds &&
      key + HOUR_MS <= this.bounds.latest &&
      !current.some((snapshot) => snapshot.timestamp > timestamp)
    ) {
      await this.loadChunk(key + HOUR_MS, signal)
    }
    signal.throwIfAborted()
    return this.cachedWindow(timestamp)
  }

  async adjacentTime(
    timestamp: number,
    direction: -1 | 1,
    signal: AbortSignal
  ): Promise<number> {
    if (!this.bounds) return timestamp
    for (
      let hour = historyHour(timestamp);
      hour >= historyHour(this.bounds.earliest) &&
      hour <= historyHour(this.bounds.latest);
      hour += direction * HOUR_MS
    ) {
      const data = await this.loadChunk(hour, signal)
      if (direction === 1) {
        const candidate = data.find(
          (snapshot) => snapshot.timestamp > timestamp
        )
        if (candidate) return candidate.timestamp
      } else {
        for (let index = data.length - 1; index >= 0; index--) {
          if (data[index].timestamp < timestamp) return data[index].timestamp
        }
      }
    }
    return direction === 1 ? this.bounds.latest : this.bounds.earliest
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
    this.cache.delete(historyHour(this.bounds.latest))
    this.latestExclusive = Math.floor(latest / 1000) * 1000 + 1000
    this.bounds = { ...this.bounds, latest: Math.floor(latest / 1000) * 1000 }
    return true
  }
}
