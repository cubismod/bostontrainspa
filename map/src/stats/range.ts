export type StatsRange = '3h' | '6h' | '12h' | '24h' | '3d' | '5d' | 'all'

const RANGE_MS: Record<Exclude<StatsRange, 'all'>, number> = {
  '3h': 3 * 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
  '3d': 3 * 24 * 60 * 60 * 1000,
  '5d': 5 * 24 * 60 * 60 * 1000
}

export function filterByRange<T extends { timestamp: string }>(
  snapshots: T[],
  range: StatsRange,
  now: number = Date.now()
): T[] {
  if (range === 'all') return snapshots
  const cutoff = now - RANGE_MS[range]
  return snapshots.filter((s) => {
    const t = new Date(s.timestamp).getTime()
    return Number.isFinite(t) && t >= cutoff && t <= now
  })
}
