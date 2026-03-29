import { describe, expect, it, vi, beforeEach } from 'vitest'

import {
  buildCountsRows,
  formatRelativeAlertTime,
  getSeverityMeta,
  normalizeAlertsResponse
} from '../dashboard-modals'

describe('dashboard modal helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('builds counts table rows and totals', () => {
    const result = buildCountsRows({
      light_rail: { RL: 1, GL: 2, total: 3 },
      bus: { SL: 4, total: 4 }
    })

    expect(result.rows).toHaveLength(2)
    expect(result.rows[0]).toEqual({
      key: 'light_rail',
      label: 'Light Rail',
      RL: 1,
      GL: 2,
      BL: 0,
      OL: 0,
      SL: 0,
      CR: 0,
      total: 3
    })
    expect(result.rows[1]).toEqual({
      key: 'bus',
      label: 'Bus',
      RL: 0,
      GL: 0,
      BL: 0,
      OL: 0,
      SL: 4,
      CR: 0,
      total: 4
    })
  })

  it('normalizes alerts payload shapes', () => {
    const list = [{ id: '1' }]
    expect(normalizeAlertsResponse(list)).toEqual(list)
    expect(normalizeAlertsResponse({ data: list })).toEqual(list)
    expect(normalizeAlertsResponse({ nope: true })).toEqual([])
  })

  it('returns severity display metadata', () => {
    expect(getSeverityMeta(7)).toEqual({
      styles: 'border-red-500 bg-red-500/10',
      text: 'Severe'
    })
    expect(getSeverityMeta(4)).toEqual({
      styles: 'border-amber-500 bg-amber-500/10',
      text: 'Warning'
    })
    expect(getSeverityMeta(1)).toEqual({
      styles: 'border-sky-500 bg-sky-500/10',
      text: 'Info'
    })
  })

  it('formats alert timestamp as relative time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-03-29T15:40:00.000Z'))

    expect(formatRelativeAlertTime('2026-03-29T15:35:00.000Z')).toBe(
      '5 minutes ago'
    )
    expect(formatRelativeAlertTime('2026-03-29T15:39:45.000Z')).toBe('just now')

    vi.useRealTimers()
  })
})
