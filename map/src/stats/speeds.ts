import { LINE_KEYS } from './history'

export const SPEED_LINE_KEYS = [...LINE_KEYS, 'MT'] as const
export type SpeedLineKey = (typeof SPEED_LINE_KEYS)[number]

export interface HistoricalSpeedSnapshot {
  timestamp: string
  lines: Record<
    string,
    { avg_speed?: number; min_speed?: number; max_speed?: number }
  >
}

export interface SpeedChartData {
  labels: string[]
  avg: Record<SpeedLineKey, (number | null)[]>
  min: Record<SpeedLineKey, (number | null)[]>
  max: Record<SpeedLineKey, (number | null)[]>
}

function speedOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

export function toSpeedChartData(
  snapshots: HistoricalSpeedSnapshot[]
): SpeedChartData {
  const labels = snapshots.map((s) => s.timestamp)
  const pick = (field: 'avg_speed' | 'min_speed' | 'max_speed') =>
    Object.fromEntries(
      SPEED_LINE_KEYS.map((k) => [
        k,
        snapshots.map((s) => speedOrNull(s.lines?.[k]?.[field]))
      ])
    ) as Record<SpeedLineKey, (number | null)[]>
  return {
    labels,
    avg: pick('avg_speed'),
    min: pick('min_speed'),
    max: pick('max_speed')
  }
}
