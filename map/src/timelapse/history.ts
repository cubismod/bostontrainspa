import type { VehicleFeature } from '../types'

export const HOUR_MS = 60 * 60 * 1000
export const HISTORY_CHUNK_MS = 90 * 60 * 1000
export const HISTORY_DAYS = 5
// Allow one missing minute plus scheduling jitter when interpolating or
// carrying a neighboring observation across a chunk boundary.
export const MAX_SNAPSHOT_GAP_MS = 125_000

export interface Snapshot {
  timestamp: number
  vehicles: VehicleFeature[]
}

async function loadBoundaryTimestamp(
  baseUrl: string,
  boundary: 'earliest' | 'latest',
  signal: AbortSignal
): Promise<number | null> {
  signal.throwIfAborted()
  const deadline = AbortSignal.timeout(30_000)
  try {
    const response = await fetch(
      `${baseUrl.replace(/\/$/, '')}/historical/vehicles/${boundary}`,
      { signal: AbortSignal.any([signal, deadline]), cache: 'no-store' }
    )
    if (!response.ok)
      throw new Error(
        `History bounds request failed (HTTP ${response.status}). Please retry.`
      )
    const data = (await response.json()) as Record<string, unknown>
    const value = data[`${boundary}_timestamp`]
    if (value === null) return null
    const timestamp = typeof value === 'string' ? Date.parse(value) : NaN
    if (!Number.isFinite(timestamp))
      throw new Error(
        `The server returned an invalid ${boundary} timestamp. Please retry.`
      )
    return timestamp
  } catch (error) {
    signal.throwIfAborted()
    if (deadline.aborted)
      throw new Error('The history bounds request timed out. Please retry.')
    throw error
  }
}

export function loadEarliestTimestamp(
  baseUrl: string,
  signal: AbortSignal
): Promise<number | null> {
  return loadBoundaryTimestamp(baseUrl, 'earliest', signal)
}

export function loadLatestTimestamp(
  baseUrl: string,
  signal: AbortSignal
): Promise<number | null> {
  return loadBoundaryTimestamp(baseUrl, 'latest', signal)
}

/** Build adjacent half-open ranges that satisfy the API's 90-minute limit. */
export function historyRanges(start: number, end: number): [number, number][] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    throw new Error('Choose a valid start and end time.')
  }
  if (end - start > HISTORY_DAYS * 24 * HOUR_MS) {
    throw new Error('Choose a range of five days or less.')
  }
  const ranges: [number, number][] = []
  for (let cursor = start; cursor < end; cursor += HISTORY_CHUNK_MS) {
    ranges.push([cursor, Math.min(cursor + HISTORY_CHUNK_MS, end)])
  }
  return ranges
}

function recordedVehicles(value: unknown): VehicleFeature[] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([id, value]) => {
    if (!value || typeof value !== 'object') return []
    const feature = value as VehicleFeature
    const coordinates = feature.geometry?.coordinates
    if (
      feature.geometry?.type !== 'Point' ||
      !Array.isArray(coordinates) ||
      coordinates.length < 2 ||
      !Number.isFinite(coordinates[0]) ||
      !Number.isFinite(coordinates[1]) ||
      Math.abs(coordinates[0]) > 180 ||
      Math.abs(coordinates[1]) > 90 ||
      !feature.properties ||
      typeof feature.properties.route !== 'string' ||
      feature.properties['marker-symbol'] === 'building'
    )
      return []
    // Deliberately retain only fields recorded by the historical worker.
    return [
      {
        id,
        geometry: {
          type: 'Point' as const,
          coordinates: coordinates.slice(0, 2)
        },
        properties: {
          route: feature.properties.route,
          'marker-symbol': feature.properties['marker-symbol'],
          'marker-color': feature.properties['marker-color'],
          'marker-size': feature.properties['marker-size'],
          ...(typeof feature.properties.speed === 'number' &&
          Number.isFinite(feature.properties.speed) &&
          feature.properties.speed >= 0
            ? { speed: feature.properties.speed }
            : {})
        }
      }
    ]
  })
}

export async function loadHistory(
  baseUrl: string,
  start: number,
  end: number,
  signal: AbortSignal,
  onProgress: (loaded: number, total: number) => void = () => {},
  options: Pick<RequestInit, 'priority'> = {}
): Promise<Snapshot[]> {
  const ranges = historyRanges(start, end)
  const snapshots = new Map<number, Snapshot>()
  for (const [index, [from, to]] of ranges.entries()) {
    signal.throwIfAborted()
    const url = new URL(`${baseUrl.replace(/\/$/, '')}/historical/vehicles`)
    url.searchParams.set('start', new Date(from).toISOString())
    url.searchParams.set('end', new Date(to).toISOString())
    const request = new AbortController()
    const abort = () => request.abort(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    const timeout = setTimeout(() => request.abort(), 30_000)
    try {
      const response = await fetch(url, { ...options, signal: request.signal })
      if (!response.ok) {
        throw new Error(
          `History request failed (HTTP ${response.status}). Try again.`
        )
      }
      const data = (await response.json()) as { snapshots?: unknown }
      if (!Array.isArray(data.snapshots)) {
        throw new Error('The server returned an invalid history response.')
      }
      for (const raw of data.snapshots) {
        const timestamp =
          typeof raw?.timestamp === 'string' ? Date.parse(raw.timestamp) : NaN
        if (Number.isFinite(timestamp) && timestamp >= from && timestamp < to) {
          snapshots.set(timestamp, {
            timestamp,
            vehicles: recordedVehicles(raw.vehicles)
          })
        }
      }
    } catch (error) {
      signal.throwIfAborted()
      if (request.signal.aborted) {
        throw new Error('The history request timed out. Please retry.')
      }
      throw error
    } finally {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
    }
    onProgress(index + 1, ranges.length)
  }
  return [...snapshots.values()].sort((a, b) => a.timestamp - b.timestamp)
}

/** Find the last recorded frame at or before the playback time. */
export function snapshotIndexAt(
  snapshots: Snapshot[],
  timestamp: number
): number {
  let low = 0
  let high = snapshots.length - 1
  let result = -1
  while (low <= high) {
    const middle = (low + high) >>> 1
    if (snapshots[middle].timestamp <= timestamp) {
      result = middle
      low = middle + 1
    } else high = middle - 1
  }
  return result
}

/** Format a datetime-local value in the viewer's timezone, including DST. */
export function localDateTime(timestamp: number): string {
  const date = new Date(timestamp)
  const local = new Date(timestamp - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}
