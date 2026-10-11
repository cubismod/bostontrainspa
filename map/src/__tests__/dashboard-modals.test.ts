import { describe, expect, it, vi, beforeEach } from 'vitest'

import {
  buildCountsRows,
  buildPrideVehicleViews,
  getSeverityMeta,
  normalizeAlertsResponse,
  toAlertView
} from '../dashboard-modals'
import { createUiStoreState, setAlertsItems } from '../ui-store'
import type { Alert } from '../alerts'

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
        route: 'Green Line B',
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
      styles: 'app-alert-card--severe',
      text: 'Severe'
    })
    expect(getSeverityMeta(4)).toEqual({
      styles: 'app-alert-card--warning',
      text: 'Warning'
    })
    expect(getSeverityMeta(1)).toEqual({
      styles: 'app-alert-card--info',
      text: 'Info'
    })
  })

  it('builds deduplicated named route chips, with colors and neutral unknown routes', () => {
    const alert = toAlertView({
      id: 'routes',
      attributes: {
        informed_entity: [
          { route: 'Red' },
          { route: 'Red' },
          { route: 'CR-Needham' },
          { route: '39' },
          { route: 'Unknown' },
          { route_type: 2 }
        ]
      }
    })
    expect(alert.routes).toEqual([
      { id: 'Red', label: 'Red Line', color: '#FA2D27' },
      { id: 'CR-Needham', label: 'Needham Line', color: '#7B388C' },
      { id: '39', label: 'Bus 39', color: '#FFFF00' },
      { id: 'Unknown', label: 'Unknown', color: '#b5c0cf' }
    ])
    expect(toAlertView({}).routes).toEqual([])
  })

  it('filters by informed routes, including shared and network notices', () => {
    const state = createUiStoreState()
    const alert = (
      id: string,
      informed_entity: Alert['attributes']['informed_entity']
    ) => toAlertView({ id, attributes: { informed_entity } })
    setAlertsItems(state, [
      alert('branch', [{ route: 'Green-B', route_type: 0 }]),
      alert('green', [{ route: 'Green' }]),
      alert('shared', [{ route: 'Green-C' }, { route: 'Red' }]),
      alert('light-rail', [{ route_type: 0 }]),
      alert('network', [{}]),
      toAlertView({ id: 'missing-routes' })
    ])
    expect(state.alerts.filteredItems).toHaveLength(6)
    state.alerts.selectedRoute = 'Green-B'
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'branch',
      'green',
      'light-rail',
      'network'
    ])
    state.alerts.selectedRoute = 'Red'
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'shared',
      'network'
    ])
    state.alerts.selectedRoute = 'Green'
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'branch',
      'green',
      'shared',
      'light-rail',
      'network'
    ])
  })

  it('names and deduplicates route options and preserves selection on refresh', () => {
    const state = createUiStoreState()
    setAlertsItems(state, [
      toAlertView({
        id: '1',
        attributes: {
          informed_entity: [
            { route: 'Green' },
            { route: 'Green' },
            { route: 'CR-Needham' },
            { route: '39' },
            { route: 'Boat-F4' }
          ]
        }
      })
    ])
    expect(state.alerts.routeOptions).toContainEqual({
      id: '39',
      label: 'Bus 39'
    })
    expect(state.alerts.routeOptions).toContainEqual({
      id: 'CR-Needham',
      label: 'Needham Line'
    })
    expect(state.alerts.routeOptions).toContainEqual({
      id: 'Boat-F4',
      label: 'Charlestown Ferry'
    })
    expect(
      state.alerts.routeOptions.filter((route) => route.id === 'Green')
    ).toHaveLength(1)
    expect(state.alerts.routeOptions).toContainEqual({
      id: 'Green-E',
      label: 'Green Line E'
    })
    state.alerts.selectedRoute = 'CR-Needham'
    setAlertsItems(state, [])
    expect(state.alerts.selectedRoute).toBe('CR-Needham')
    expect(state.alerts.routeOptions).toEqual([
      { id: 'CR-Needham', label: 'Needham Line' }
    ])
    expect(state.alerts.filteredItems).toEqual([])
  })
})
