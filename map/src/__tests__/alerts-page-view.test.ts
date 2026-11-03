import { describe, expect, it } from 'vitest'

import {
  alertSeverityBand,
  formatAlertEffect,
  formatAlertTimeframe,
  toAlertsPageItem
} from '../alerts-page-view'
import type { Alert, AlertInformedEntity } from '../alerts'

const NOW = Date.parse('2026-11-02T19:30:00-05:00')

function alert(
  overrides: Partial<Alert['attributes']> = {},
  id = 'alert-1'
): Alert {
  return {
    id,
    attributes: {
      header: 'Red Line delay',
      effect: 'DELAY',
      severity: 5,
      informed_entity: [{ route: 'Red', route_type: 1 }],
      ...overrides
    }
  }
}

describe('alerts page severity bands', () => {
  it.each([
    [1, 'minor'],
    [3, 'minor'],
    [4, 'moderate'],
    [5, 'moderate'],
    [6, 'major'],
    [7, 'major'],
    [8, 'critical'],
    [9, 'critical']
  ] as const)('groups severity %i as %s', (severity, band) => {
    expect(alertSeverityBand(severity)).toBe(band)
  })

  it('has no band for missing or invalid severity', () => {
    expect(alertSeverityBand(null)).toBeNull()
    expect(alertSeverityBand(0)).toBeNull()
    expect(alertSeverityBand(Number.NaN)).toBeNull()
    expect(toAlertsPageItem(alert({ severity: 0 }), NOW).severityLabel).toBe(
      'Notice'
    )
  })
})

describe('alerts page effect and cause labels', () => {
  it.each([
    ['DELAY', 'Delay'],
    ['STOP_CLOSURE', 'Stop closure'],
    ['ELEVATOR_CLOSURE', 'Elevator closure'],
    ['SHUTTLE', 'Shuttle']
  ])('labels %s as %s', (effect, label) => {
    expect(formatAlertEffect(effect)).toBe(label)
  })

  it('falls back to title case for unknown effect codes', () => {
    expect(formatAlertEffect('SOMETHING_NEW')).toBe('Something New')
    expect(formatAlertEffect('')).toBe('Service notice')
  })

  it('labels known causes and prettifies unknown ones', () => {
    expect(toAlertsPageItem(alert({ cause: 'WEATHER' }), NOW).causeLabel).toBe(
      'Weather'
    )
    expect(
      toAlertsPageItem(alert({ cause: 'SIGNAL_PROBLEM' }), NOW).causeLabel
    ).toBe('Signal Problem')
    expect(toAlertsPageItem(alert(), NOW).causeLabel).toBe('')
  })
})

describe('alerts page view model', () => {
  it('flattens feed attributes into display fields', () => {
    const item = toAlertsPageItem(
      alert({
        header: 'Haverhill Line Train 2019 is delayed',
        short_header: 'Haverhill delay',
        description: 'Affected stations:\r\nMalden Center\r\nOak Grove\r\n',
        effect: 'DELAY',
        cause: 'TECHNICAL_PROBLEM',
        severity: 6,
        service_effect: 'Haverhill Line delay',
        url: 'https://www.mbta.com/alerts/1',
        updated_at: '2026-11-02T19:20:00-05:00',
        active_period: [
          {
            start: '2026-11-02T18:51:00-05:00',
            end: '2026-11-02T20:50:00-05:00'
          }
        ],
        informed_entity: [
          {
            route: 'CR-Haverhill',
            route_type: 2,
            stop: 'WR-0045-S',
            direction_id: 0,
            trip: 'trip-1'
          },
          {
            route: 'CR-Haverhill',
            route_type: 2,
            stop: 'WR-0053-S',
            direction_id: 0,
            trip: 'trip-1'
          }
        ]
      }),
      NOW
    )

    expect(item.header).toBe('Haverhill Line Train 2019 is delayed')
    expect(item.description).toBe(
      'Affected stations:\nMalden Center\nOak Grove'
    )
    expect(item.serviceEffect).toBe('Haverhill Line delay')
    expect(item.effectLabel).toBe('Delay')
    expect(item.causeLabel).toBe('Mechanical issue')
    expect(item.severity).toBe(6)
    expect(item.severityLabel).toBe('Major')
    expect(item.updatedAt).toBe('10 minutes ago')
    expect(item.routes).toEqual([
      { id: 'CR-Haverhill', label: 'Haverhill Line', color: '#7B388C' }
    ])
    expect(item.modes).toEqual(['commuter_rail'])
    expect(item.modeLabels).toEqual(['Commuter rail'])
    expect(item.directionIds).toEqual([0])
    expect(item.stopCount).toBe(2)
    expect(item.tripCount).toBe(1)
    expect(item.url).toBe('https://www.mbta.com/alerts/1')
    expect(item.timeframeText).toMatch(/^In effect until /)
    expect(item.timeframeText).toContain('8:50 PM')
    expect(item.endsSoon).toBe(false)
    expect(item.searchText).toContain('haverhill line')
    expect(item.searchText).toContain('malden center')
    expect(item.routeHighlight).not.toBe('')
  })

  it('describes alerts without a known end as ongoing', () => {
    const item = toAlertsPageItem(
      alert({
        active_period: [{ start: '2026-10-01T05:00:00-04:00', end: null }]
      }),
      NOW
    )
    expect(item.activeUntilMs).toBeNull()
    expect(item.timeframeText).toBe('In effect since Oct 1, 5:00 AM')
  })

  it('leaves the timeframe blank when the feed has no active period', () => {
    const item = toAlertsPageItem(alert(), NOW)
    expect(item.timeframeText).toBe('')
    expect(item.endsSoon).toBe(false)
  })

  it('flags alerts that end within the hour', () => {
    const item = toAlertsPageItem(
      alert({
        active_period: [
          {
            start: '2026-11-02T19:00:00-05:00',
            end: '2026-11-02T19:55:00-05:00'
          }
        ]
      }),
      NOW
    )
    expect(item.endsSoon).toBe(true)
    expect(item.endsInText).toBe('Ends in 25 min')
    expect(item.timeframeText).toBe('In effect until 7:55 PM')
  })

  it('uses the latest end across multiple active periods', () => {
    expect(
      formatAlertTimeframe(
        Date.parse('2026-11-02T18:00:00-05:00'),
        Date.parse('2026-11-03T02:00:00-05:00'),
        NOW
      )
    ).toBe('In effect until Nov 3, 2:00 AM')
  })

  it('marks expired periods as ended', () => {
    expect(
      formatAlertTimeframe(
        Date.parse('2026-11-02T17:00:00-05:00'),
        Date.parse('2026-11-02T18:00:00-05:00'),
        NOW
      )
    ).toBe('Ended about 2 hours ago')
  })

  it('falls back to the short header and then a generic title', () => {
    expect(
      toAlertsPageItem(
        alert({ header: '', short_header: 'Green Line notice' }),
        NOW
      ).header
    ).toBe('Green Line notice')
    expect(toAlertsPageItem(alert({ header: '' }), NOW).header).toBe(
      'Service update'
    )
  })

  it('groups systemwide alerts without any informed route', () => {
    const item = toAlertsPageItem(alert({ informed_entity: [] }), NOW)
    expect(item.routes).toEqual([])
    expect(item.modes).toEqual(['system'])
    expect(item.modeLabels).toEqual(['Systemwide'])
    expect(item.routeHighlight).toBe('')
  })

  it('infers modes when the feed omits route_type', () => {
    const entities: AlertInformedEntity[] = [
      { route: 'Green-C' },
      { route: 'Boat-F4' },
      { route: 'SL1' }
    ]
    const item = toAlertsPageItem(alert({ informed_entity: entities }), NOW)
    expect(item.modes).toEqual(['light_rail', 'ferry', 'bus'])
    expect(item.modeLabels).toEqual(['Light rail', 'Ferry', 'Bus'])
    expect(item.routes.map((route) => route.label)).toEqual([
      'Green Line C',
      'Charlestown Ferry',
      'Silver Line SL1'
    ])
  })

  it('gives numeric bus routes a readable label and bus color', () => {
    const item = toAlertsPageItem(
      alert({ informed_entity: [{ route: '39', route_type: 3 }] }),
      NOW
    )
    expect(item.routes).toEqual([
      { id: '39', label: 'Bus 39', color: '#FFFF00' }
    ])
    expect(item.modes).toEqual(['bus'])
  })
})
