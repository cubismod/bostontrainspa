import { describe, expect, it, vi, beforeEach } from 'vitest'

import {
  buildCountsRows,
  buildPrideVehicleViews,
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

  it('builds Pride vehicle views from carriage ids', () => {
    const result = buildPrideVehicleViews([
      {
        id: 'G-10000',
        geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
        properties: {
          route: 'Green-B',
          headsign: 'Government Center',
          status: 'IN_TRANSIT_TO',
          carriages: ['3706', '3865'],
          'marker-symbol': 'rail'
        }
      },
      {
        id: 'G-10001',
        geometry: { type: 'Point', coordinates: [-71.07, 42.35] },
        properties: {
          route: 'Green-C',
          headsign: 'Cleveland Circle',
          status: 'STOPPED_AT',
          carriages: ['3904', '3920'],
          'marker-symbol': 'rail'
        }
      }
    ])

    expect(result).toEqual([
      {
        id: 'G-10000',
        route: 'Green-B',
        headsign: 'Government Center',
        status: 'In Transit'
      }
    ])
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
})
