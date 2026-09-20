export type StatsRange = '24h' | '7d' | '30d' | 'all'

const RANGE_MS: Record<Exclude<StatsRange, 'all'>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000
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
