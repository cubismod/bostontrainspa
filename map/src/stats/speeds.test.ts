import { describe, it, expect } from 'vitest'
import { toSpeedChartData } from './speeds'

const snap = (
  timestamp: string,
  lines: Record<
    string,
    { avg_speed: number; min_speed: number; max_speed: number }
  >
) => ({
  timestamp,
  lines
})

describe('toSpeedChartData', () => {
  it('maps snapshots to labels + avg/min/max series per line', () => {
    const out = toSpeedChartData([
      snap('2026-09-04T17:54:00.000Z', {
        RL: { avg_speed: 30.38, min_speed: 7, max_speed: 50 },
        GL: { avg_speed: 15.69, min_speed: 4, max_speed: 38 },
        MT: { avg_speed: 12.5, min_speed: 3, max_speed: 25 }
      })
    ] as never)
    expect(out.labels).toEqual(['2026-09-04T17:54:00.000Z'])
    expect(out.avg.RL).toEqual([30.38])
    expect(out.min.RL).toEqual([7])
    expect(out.max.RL).toEqual([50])
    expect(out.avg.GL).toEqual([15.69])
    expect(out.avg.MT).toEqual([12.5])
    expect(out.min.MT).toEqual([3])
    expect(out.max.MT).toEqual([25])
  })

  it('uses null gaps for missing lines', () => {
    const out = toSpeedChartData([snap('t', {})] as never)
    expect(out.avg.RL).toEqual([null])
    expect(out.min.CR).toEqual([null])
    expect(out.max.BL).toEqual([null])
    expect(out.avg.MT).toEqual([null])
  })
})
