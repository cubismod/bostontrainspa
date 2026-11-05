import { describe, expect, it } from 'vitest'

import { formatAlertEffect, toAlertsPageItem } from '../alerts-page-view'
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

describe('alerts page effect labels', () => {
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
})

describe('alerts page view model', () => {
  it('flattens feed attributes into display fields', () => {
    const item = toAlertsPageItem(
      alert({
        header: 'Haverhill Line Train 2019 is delayed',
        short_header: 'Haverhill delay',
        description:
          'Trains are delayed near Oak Grove.\r\n\r\nAffected stations:\r\n- Malden Center\r\n- Oak Grove\r\n\r\nService is being restored.',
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
      'Trains are delayed near Oak Grove.\n\nService is being restored.'
    )
    expect(item.affectedStopsLabel).toBe('Affected stations')
    expect(item.affectedStops).toEqual(['Malden Center', 'Oak Grove'])
    expect(item.effectLabel).toBe('Delay')
    expect(item.updatedAt).toBe('10 minutes ago')
    expect(item.routes).toEqual([
      { id: 'CR-Haverhill', label: 'Haverhill Line', color: '#7B388C' }
    ])
    expect(item.modes).toEqual(['commuter_rail'])
    expect(item.modeLabels).toEqual(['Commuter rail'])
    expect(item.directionIds).toEqual([0])
    expect(item).not.toHaveProperty('stopCount')
    expect(item).not.toHaveProperty('tripCount')
    expect(item).not.toHaveProperty('cause')
    expect(item).not.toHaveProperty('causeLabel')
    expect(item).not.toHaveProperty('serviceEffect')
    expect(item.url).toBe('https://www.mbta.com/alerts/1')
    expect(item.searchText).toContain('haverhill line')
    expect(item.searchText).toContain('malden center')
    expect(item.routeHighlight).not.toBe('')
  })

  it('keeps severity scores and active periods out of the view model', () => {
    // Riders get the effect, not the feed's internal severity score or window.
    const item = toAlertsPageItem(
      alert({
        severity: 9,
        active_period: [
          {
            start: '2026-11-02T19:00:00-05:00',
            end: '2026-11-02T19:55:00-05:00'
          }
        ]
      }),
      NOW
    )
    expect(item).not.toHaveProperty('severity')
    expect(item).not.toHaveProperty('severityLabel')
    expect(item).not.toHaveProperty('severityBand')
    expect(item).not.toHaveProperty('timeframeText')
    expect(item).not.toHaveProperty('endsInText')
    expect(item).not.toHaveProperty('activeUntilMs')
    expect(JSON.stringify(item)).not.toContain('In effect')
  })

  it('resolves actual stop names when the alert has no station list', () => {
    const item = toAlertsPageItem(
      alert({
        description: null,
        informed_entity: [
          { route: 'CR-Haverhill', route_type: 2, stop: 'WR-0099-01' },
          { route: 'CR-Haverhill', route_type: 2, stop: 'WR-0099-02' }
        ]
      }),
      NOW,
      new Map([
        ['WR-0099-01', 'Wakefield'],
        ['WR-0099-02', 'Wakefield']
      ])
    )

    expect(item.affectedStopsLabel).toBe('Affected stations')
    expect(item.affectedStops).toEqual(['Wakefield'])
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
