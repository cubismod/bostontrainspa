import { describe, it, expect } from 'vitest'
import { filterByRange } from './range'

const snap = (timestamp: string) => ({ timestamp }) as never
const NOW = new Date('2026-09-20T12:00:00.000Z').getTime()

describe('filterByRange', () => {
  it('returns all snapshots for all', () => {
    const snaps = [
      snap('2026-09-01T00:00:00.000Z'),
      snap('2026-09-20T11:00:00.000Z')
    ]
    expect(filterByRange(snaps, 'all', NOW)).toEqual(snaps)
  })
  it('slices to last 24h inclusive', () => {
    const snaps = [
      snap('2026-09-19T11:59:59.000Z'),
      snap('2026-09-19T12:00:00.000Z'),
      snap('2026-09-20T12:00:00.000Z')
    ]
    expect(
      filterByRange(snaps, '24h', NOW).map(
        (s: { timestamp: string }) => s.timestamp
      )
    ).toEqual(['2026-09-19T12:00:00.000Z', '2026-09-20T12:00:00.000Z'])
  })
  it('slices 7d and 30d by timestamp', () => {
    const snaps = [
      snap('2026-09-10T12:00:00.000Z'),
      snap('2026-09-15T12:00:00.000Z')
    ]
    expect(filterByRange(snaps, '7d', NOW)).toHaveLength(1)
    expect(filterByRange(snaps, '30d', NOW)).toHaveLength(2)
  })
  it('returns [] for empty or invalid timestamps', () => {
    expect(filterByRange([], '24h', NOW)).toEqual([])
    expect(filterByRange([snap('not-a-date')], '24h', NOW)).toEqual([])
  })
})
