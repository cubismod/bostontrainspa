export const LINE_KEYS = ['RL', 'GL', 'BL', 'OL', 'SL', 'CR'] as const
export const TYPE_KEYS = [
  'light_rail',
  'heavy_rail',
  'regional_rail',
  'bus'
] as const

export type LineKey = (typeof LINE_KEYS)[number]
export type VehicleTypeKey = (typeof TYPE_KEYS)[number]

export interface HistoricalCountSnapshot {
  timestamp: string
  counts: Record<string, { total?: number }>
  totals_by_line: Record<string, number>
}

export interface LineChartData {
  labels: string[]
  byLine: Record<LineKey, number[]>
  byType: Record<VehicleTypeKey, number[]>
  totalByLine: number[]
  totalByType: number[]
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

export function toLineChartData(
  snapshots: HistoricalCountSnapshot[]
): LineChartData {
  const labels = snapshots.map((s) => s.timestamp)
  const byLine = Object.fromEntries(
    LINE_KEYS.map((k) => [k, snapshots.map((s) => num(s.totals_by_line?.[k]))])
  ) as Record<LineKey, number[]>
  const byType = Object.fromEntries(
    TYPE_KEYS.map((k) => [k, snapshots.map((s) => num(s.counts?.[k]?.total))])
  ) as Record<VehicleTypeKey, number[]>
  return {
    labels,
    byLine,
    byType,
    totalByLine: snapshots.map((s) => num(s.totals_by_line?.total)),
    totalByType: snapshots.map((s) =>
      TYPE_KEYS.reduce((sum, k) => sum + num(s.counts?.[k]?.total), 0)
    )
  }
}
