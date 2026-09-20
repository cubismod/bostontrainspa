import { describe, it, expect } from 'vitest'
import { toLineChartData } from './history'

const snap = (
  timestamp: string,
  totals_by_line: Record<string, number>,
  totalsByType: Record<string, number>
) => ({
  timestamp,
  counts: {
    light_rail: { total: totalsByType.light_rail ?? 0 },
    heavy_rail: { total: totalsByType.heavy_rail ?? 0 },
    regional_rail: { total: totalsByType.regional_rail ?? 0 },
    bus: { total: totalsByType.bus ?? 0 }
  },
  totals_by_line
})

describe('toLineChartData', () => {
  it('maps snapshots to labels + line/type series', () => {
    const out = toLineChartData([
      snap(
        '2026-09-03T02:26:59.000Z',
        { RL: 18, GL: 53 },
        { light_rail: 55, heavy_rail: 37, regional_rail: 21, bus: 19 }
      )
    ] as never)
    expect(out.labels).toEqual(['2026-09-03T02:26:59.000Z'])
    expect(out.byLine.RL).toEqual([18])
    expect(out.byType.light_rail).toEqual([55])
  })

  it('includes totals for each graph', () => {
    const out = toLineChartData([
      snap(
        '2026-09-03T02:26:59.000Z',
        { RL: 18, GL: 53, total: 132 },
        { light_rail: 55, heavy_rail: 37, regional_rail: 21, bus: 19 }
      )
    ] as never)
    expect(out.totalByLine).toEqual([132])
    expect(out.totalByType).toEqual([132])
  })

  it('defaults missing values to 0', () => {
    const out = toLineChartData([snap('t', {}, {})] as never)
    expect(out.byLine.RL).toEqual([0])
    expect(out.byType.bus).toEqual([0])
  })
})
