import { describe, expect, it, vi, beforeEach } from 'vitest'
import Alpine from 'alpinejs'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import {
  buildCountsRows,
  buildPrideVehicleViews,
  buildHolidayVehicleViews,
  initDashboardModals,
  normalizeAlertsResponse,
  toAlertView
} from '../dashboard-modals'
import {
  createUiStoreState,
  setAlertsItems,
  setCountsHolidayVehicles,
  setCountsPrideVehicles
} from '../ui-store'
import type { Alert } from '../alerts'

const readTemplate = (): string =>
  readFileSync(resolve(process.cwd(), '../layouts/index.html'), 'utf8')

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

  it('builds Pride vehicle views from carriage ids only during the campaign', () => {
    const features = [
      {
        id: 'G-10000',
        geometry: { type: 'Point' as const, coordinates: [-71.06, 42.36] },
        properties: {
          route: 'Green-B',
          headsign: 'Government Center',
          status: 'IN_TRANSIT_TO',
          stop: 'Park Street',
          last_stop: 'Charles/MGH',
          stop_eta: '4 minutes',
          carriages: ['3706', '3865'],
          'marker-symbol': 'rail'
        }
      },
      {
        id: 'G-10001',
        geometry: { type: 'Point' as const, coordinates: [-71.07, 42.35] },
        properties: {
          route: 'Green-C',
          headsign: 'Cleveland Circle',
          status: 'STOPPED_AT',
          stop: 'Kenmore',
          platform_code: '2',
          carriages: ['3706', '3920'],
          'marker-symbol': 'rail'
        }
      }
    ]

    expect(
      buildPrideVehicleViews(features, Date.parse('2026-06-15T12:00:00-04:00'))
    ).toEqual([
      {
        id: 'G-10000',
        route: 'Green Line B',
        routeBadgeHtml: expect.stringContaining('route-badge'),
        vehicleTypeIcon: 'tram',
        headsign: 'Government Center',
        headsignText: 'to Government Center',
        status: 'IN_TRANSIT_TO',
        statusText: 'In Transit',
        stop: 'Park Street',
        stopPrefix: 'In Transit to',
        lastStop: 'Charles/MGH',
        stopEta: '4 min',
        platformCode: undefined
      },
      {
        id: 'G-10001',
        route: 'Green Line C',
        routeBadgeHtml: expect.stringContaining('route-badge'),
        vehicleTypeIcon: 'tram',
        headsign: 'Cleveland Circle',
        headsignText: 'to Cleveland Circle',
        status: 'STOPPED_AT',
        statusText: 'Stopped',
        stop: 'Kenmore',
        stopPrefix: 'Stopped at',
        lastStop: '',
        stopEta: '',
        platformCode: '2'
      }
    ])
    expect(
      buildPrideVehicleViews(features, Date.parse('2026-09-01T00:00:00-04:00'))
    ).toEqual([])
  })

  it('builds live holiday vehicle views and hides them after December 31', () => {
    const beforeExpiry = Date.parse('2026-12-31T16:00:00-05:00')
    const features = [
      {
        id: 'R-10000',
        geometry: { type: 'Point' as const, coordinates: [-71.06, 42.36] },
        properties: {
          route: 'Red',
          headsign: 'Alewife',
          status: 'IN_TRANSIT_TO',
          stop: 'Park Street',
          last_stop: 'Charles/MGH',
          carriages: ['1962', '1963', '1938', '1939', '1940', '1941'],
          'marker-symbol': 'rail'
        }
      },
      {
        id: '2027',
        geometry: { type: 'Point' as const, coordinates: [-71.07, 42.35] },
        properties: {
          route: 'SL1',
          headsign: 'Airport',
          status: 'STOPPED_AT',
          stop: 'South Station',
          'marker-symbol': 'bus'
        }
      },
      {
        id: 'R-10001',
        geometry: { type: 'Point' as const, coordinates: [-71.07, 42.35] },
        properties: {
          route: 'Red',
          headsign: 'Ashmont',
          status: 'STOPPED_AT',
          carriages: ['1900', '1901'],
          'marker-symbol': 'rail'
        }
      }
    ]

    expect(buildHolidayVehicleViews(features, beforeExpiry)).toEqual([
      {
        id: 'R-10000',
        route: 'Red Line',
        routeBadgeHtml: expect.stringContaining('route-badge'),
        vehicleTypeIcon: 'directions_subway',
        headsign: 'Alewife',
        headsignText: 'to Alewife',
        status: 'IN_TRANSIT_TO',
        statusText: 'In Transit',
        stop: 'Park Street',
        stopPrefix: 'In Transit to',
        lastStop: 'Charles/MGH',
        stopEta: ''
      },
      {
        id: '2027',
        route: 'Silver Line SL1',
        routeBadgeHtml: expect.stringContaining('route-badge'),
        vehicleTypeIcon: 'directions_bus',
        headsign: 'Airport',
        headsignText: 'to Airport',
        status: 'STOPPED_AT',
        statusText: 'Stopped',
        stop: 'South Station',
        stopPrefix: 'Stopped at',
        lastStop: '',
        stopEta: ''
      }
    ])
    expect(
      buildHolidayVehicleViews(
        features,
        Date.parse('2027-01-01T00:00:00-05:00')
      )
    ).toEqual([])
  })

  it('includes the zero-padded Blue Line holiday consist from the live feed', () => {
    const features = [
      {
        id: 'B-548CFB49',
        geometry: { type: 'Point' as const, coordinates: [-71.0, 42.37] },
        properties: {
          route: 'Blue',
          headsign: 'Bowdoin',
          status: 'INCOMING_AT',
          stop: 'Wood Island',
          carriages: ['0701', '0700', '0715', '0714', '0763', '0762'],
          'marker-symbol': 'rail'
        }
      }
    ]

    expect(
      buildHolidayVehicleViews(features, Date.parse('2026-12-02T14:20:49Z'))
    ).toMatchObject([
      {
        id: 'B-548CFB49',
        route: 'Blue Line',
        headsign: 'Bowdoin',
        stop: 'Wood Island'
      }
    ])
  })

  it('includes holiday commuter rail cab cars on any commuter rail line', () => {
    const features = [
      {
        id: '1800',
        geometry: { type: 'Point' as const, coordinates: [-71.07, 42.35] },
        properties: {
          route: 'CR-Lowell',
          headsign: 'North Station',
          status: 'IN_TRANSIT_TO',
          stop: 'North Billerica',
          carriages: null,
          'marker-symbol': 'rail'
        }
      },
      {
        id: '1801',
        geometry: { type: 'Point' as const, coordinates: [-71.15, 42.16] },
        properties: {
          route: 'CR-Providence',
          headsign: 'South Station',
          status: 'IN_TRANSIT_TO',
          stop: 'Canton Junction',
          carriages: null,
          'marker-symbol': 'rail'
        }
      }
    ]

    expect(
      buildHolidayVehicleViews(features, Date.parse('2026-12-18T16:30:51Z'))
    ).toMatchObject([
      { id: '1800', headsign: 'North Station', stop: 'North Billerica' },
      { id: '1801', headsign: 'South Station', stop: 'Canton Junction' }
    ])
  })

  it('renders the active holiday fleet in the counts modal', async () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const modal = parsed.getElementById('counts-modal')!
    const state = createUiStoreState()
    Alpine.store('ui', state)
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(document.importNode(modal, true))
    document.body.append(root)
    const liveState = Alpine.store<typeof state>('ui')

    try {
      Alpine.initTree(root)
      setCountsHolidayVehicles(liveState, [
        {
          id: 'R-10000',
          route: 'Red Line',
          routeBadgeHtml:
            '<span class="route-badge" style="background-color:#da291c;color:#ffffff;">Red Line</span>',
          vehicleTypeIcon: 'directions_subway',
          headsign: 'Alewife',
          headsignText: 'to Alewife',
          status: 'IN_TRANSIT_TO',
          statusText: 'In Transit',
          stop: 'Park Street',
          stopPrefix: 'In Transit to',
          lastStop: 'Charles/MGH',
          stopEta: ''
        }
      ])
      await Alpine.nextTick()
      await new Promise((resolve) => setTimeout(resolve, 10))

      const section = root.querySelector<HTMLElement>(
        '.counts-holiday-section'
      )!
      const card = root.querySelector<HTMLElement>('.counts-holiday-card')!
      const button = card.querySelector<HTMLButtonElement>(
        '[data-holiday-vehicle-id]'
      )!
      expect(section.textContent).toContain('Holiday trains & buses')
      expect(section.textContent).not.toContain('Through December 31')
      expect(card.textContent).toContain('Red Line')
      expect(button.dataset.holidayVehicleId).toBe('R-10000')
      expect(button.getAttribute('aria-label')).toBe(
        'Track holiday vehicle Red Line on map'
      )
      expect(card.querySelector('.popup-vehicle-type')?.textContent).toBe(
        'directions_subway'
      )
      expect(card.querySelector('.route-badge')).not.toBeNull()
      expect(
        card
          .querySelector('.app-nearby-stop-name')
          ?.textContent?.replace(/\s+/g, ' ')
          .trim()
      ).toBe('In Transit to Park Street from Charles/MGH')
      expect(button.textContent).toContain('Track on map')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('renders Pride vehicle details and Nearby tracking actions in the counts modal', async () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const modal = parsed.getElementById('counts-modal')!
    const state = createUiStoreState()
    Alpine.store('ui', state)
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(document.importNode(modal, true))
    document.body.append(root)
    const liveState = Alpine.store<typeof state>('ui')

    try {
      Alpine.initTree(root)
      setCountsPrideVehicles(liveState, [
        {
          id: 'G-10000',
          route: 'Green Line B',
          routeBadgeHtml:
            '<span class="route-badge" style="background-color:#00843D;color:#ffffff;">Green Line B</span>',
          vehicleTypeIcon: 'tram',
          headsign: 'Government Center',
          headsignText: 'to Government Center',
          status: 'IN_TRANSIT_TO',
          statusText: 'In Transit',
          stop: 'Park Street',
          stopPrefix: 'In Transit to',
          lastStop: 'Charles/MGH',
          stopEta: '4 min'
        },
        {
          id: 'G-10001',
          route: 'Green Line C',
          routeBadgeHtml:
            '<span class="route-badge" style="background-color:#008150;color:#FFFFFF;">Green Line C</span>',
          vehicleTypeIcon: 'tram',
          headsign: 'Cleveland Circle',
          headsignText: 'to Cleveland Circle',
          status: 'STOPPED_AT',
          statusText: 'Stopped',
          stop: 'Kenmore',
          stopPrefix: 'Stopped at',
          lastStop: '',
          stopEta: '',
          platformCode: '2'
        }
      ])
      await Alpine.nextTick()
      await new Promise((resolve) => setTimeout(resolve, 10))

      const section = root.querySelector<HTMLElement>('.counts-pride-section')!
      const card = root.querySelector<HTMLElement>('.counts-pride-card')!
      const button = card.querySelector<HTMLButtonElement>(
        '[data-pride-vehicle-id]'
      )!
      expect(section.textContent).toContain('Pride trains')
      expect(card.querySelector('.app-nearby-headsign')?.textContent).toBe(
        'to Government Center'
      )
      expect(card.querySelector('.popup-vehicle-type')?.textContent).toBe(
        'tram'
      )
      expect(card.querySelector('.route-badge')?.textContent).toBe(
        'Green Line B'
      )
      expect(
        card
          .querySelector('.app-nearby-stop-name')
          ?.textContent?.replace(/\s+/g, ' ')
          .trim()
      ).toBe('In Transit to Park Street from Charles/MGH')
      expect(card.querySelector('.app-nearby-eta')?.textContent).toContain(
        '4 min'
      )
      expect(
        card
          .querySelector('.app-nearby-eta')
          ?.classList.contains('popup-status--moving')
      ).toBe(true)
      expect(button.dataset.prideVehicleId).toBe('G-10000')
      expect(button.getAttribute('aria-label')).toBe(
        'Track Pride train Green Line B on map'
      )
      expect(button.textContent).toContain('Track on map')
      const stoppedCard =
        root.querySelectorAll<HTMLElement>('.counts-pride-card')[1]
      expect(
        stoppedCard
          .querySelector('.app-nearby-stop-name')
          ?.textContent?.replace(/\s+/g, ' ')
          .trim()
      ).toContain('Stopped at Kenmore')
      expect(
        stoppedCard.querySelector<HTMLElement>(
          '.app-nearby-stop-name > span:last-child'
        )?.style.display
      ).toBe('none')
      expect(
        stoppedCard.querySelector('.app-nearby-platform')?.textContent
      ).toBe('Platform 2')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it.each(['holiday-trains-button', 'pride-trains-button'])(
    'opens the vehicle counts modal from the %s action',
    async (buttonId) => {
      const root = document.createElement('div')
      root.innerHTML = `
      <button id="counts-button"></button>
      <button id="holiday-trains-button"></button>
      <button id="pride-trains-button"></button>
      <dialog id="counts-modal" data-dialog-key="countsOpen"></dialog>
      <dialog id="alerts-modal" data-dialog-key="alertsOpen"></dialog>
    `
      document.body.append(root)
      const countsModal =
        root.querySelector<HTMLDialogElement>('#counts-modal')!
      const showModal = vi.fn(() => countsModal.setAttribute('open', ''))
      Object.defineProperty(countsModal, 'showModal', { value: showModal })
      const fetchMock = vi.fn(async (url: string) => ({
        ok: true,
        json: async () =>
          url.endsWith('/alerts')
            ? []
            : { success: true, counts: {}, totals_by_line: {} }
      }))
      vi.stubGlobal('fetch', fetchMock)

      try {
        initDashboardModals('/api')
        root.querySelector<HTMLButtonElement>(`#${buttonId}`)!.click()
        await vi.waitFor(() =>
          expect(fetchMock).toHaveBeenCalledWith('/api/vehicles/counts')
        )
        expect(showModal).toHaveBeenCalledOnce()
      } finally {
        root.remove()
        vi.unstubAllGlobals()
      }
    }
  )

  it('normalizes alerts payload shapes', () => {
    const list = [{ id: '1' }]
    expect(normalizeAlertsResponse(list)).toEqual(list)
    expect(normalizeAlertsResponse({ data: list })).toEqual(list)
    expect(normalizeAlertsResponse({ nope: true })).toEqual([])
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
    expect(state.alerts.filteredItems).toBe(state.alerts.filteredItems)
    expect(state.alerts.routeOptions).toBe(state.alerts.routeOptions)
    state.alerts.selectedRoute = 'Green-B'
    expect(state.alerts.selectedRoute).toBe('Green')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'branch',
      'green',
      'shared',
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

  it('groups all Green Line branches under one alert filter option', () => {
    const state = createUiStoreState()
    const alert = (id: string, route: string) =>
      toAlertView({ id, attributes: { informed_entity: [{ route }] } })
    setAlertsItems(state, [
      alert('branch-b', 'Green-B'),
      alert('branch-c', 'Green-C'),
      alert('branch-d', 'Green-D'),
      alert('branch-e', 'Green-E'),
      alert('red', 'Red')
    ])

    expect(
      state.alerts.routeOptions.filter((route) => route.id.startsWith('Green'))
    ).toEqual([{ id: 'Green', label: 'Green Line' }])
    state.alerts.selectedRoute = 'Green'
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'branch-b',
      'branch-c',
      'branch-d',
      'branch-e'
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
      id: 'Green',
      label: 'Green Line'
    })
    state.alerts.selectedRoute = 'CR-Needham'
    setAlertsItems(state, [])
    expect(state.alerts.selectedRoute).toBe('CR-Needham')
    expect(state.alerts.routeOptions).toEqual([
      { id: 'CR-Needham', label: 'Needham Line' }
    ])
    expect(state.alerts.filteredItems).toEqual([])
  })

  it('defaults to sorting alerts by recency, newest first', () => {
    const state = createUiStoreState()
    setAlertsItems(state, [
      toAlertView({
        id: 'older',
        attributes: { severity: 9, updated_at: '2026-10-28T08:00:00-04:00' }
      }),
      toAlertView({
        id: 'newest',
        attributes: { severity: 2, updated_at: '2026-10-31T08:00:00-04:00' }
      }),
      toAlertView({ id: 'undated', attributes: { severity: 9 } })
    ])

    expect(state.alerts.sortBy).toBe('time')
    expect(state.alerts.sortDirection).toBe('desc')
    expect(state.alerts.sortLabel).toBe('Newest first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'newest',
      'older',
      'undated'
    ])
  })

  it('sorts alerts by severity, most severe first, with unknown severities last', () => {
    const state = createUiStoreState()
    setAlertsItems(state, [
      toAlertView({ id: 'minor', attributes: { severity: 3 } }),
      toAlertView({ id: 'severe', attributes: { severity: 9 } }),
      toAlertView({ id: 'unknown' }),
      toAlertView({ id: 'moderate', attributes: { severity: 6 } })
    ])

    state.alerts.setSortBy('severity')
    expect(state.alerts.sortBy).toBe('severity')
    expect(state.alerts.sortDirection).toBe('desc')
    expect(state.alerts.sortLabel).toBe('Most severe first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'severe',
      'moderate',
      'minor',
      'unknown'
    ])

    state.alerts.setSortDirection('asc')
    expect(state.alerts.sortLabel).toBe('Least severe first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'minor',
      'moderate',
      'severe',
      'unknown'
    ])
  })

  it('keeps the selected direction when switching sort keys', () => {
    const state = createUiStoreState()
    setAlertsItems(state, [
      toAlertView({
        id: 'older',
        attributes: {
          severity: 7,
          updated_at: '2026-10-28T08:00:00-04:00'
        }
      }),
      toAlertView({
        id: 'newest',
        attributes: {
          severity: 2,
          updated_at: '2026-10-31T08:00:00-04:00'
        }
      }),
      toAlertView({
        id: 'undated',
        attributes: { severity: 9 }
      })
    ])

    expect(state.alerts.sortBy).toBe('time')
    expect(state.alerts.sortLabel).toBe('Newest first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'newest',
      'older',
      'undated'
    ])

    state.alerts.toggleSortDirection()
    expect(state.alerts.sortDirection).toBe('asc')
    expect(state.alerts.sortLabel).toBe('Oldest first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'older',
      'newest',
      'undated'
    ])

    state.alerts.setSortBy('severity')
    expect(state.alerts.sortDirection).toBe('asc')
    expect(state.alerts.sortLabel).toBe('Least severe first')
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'newest',
      'older',
      'undated'
    ])
  })

  it('sorts the filtered alert list by severity within the selected route', () => {
    const state = createUiStoreState()
    state.alerts.setSortBy('severity')
    setAlertsItems(state, [
      toAlertView({
        id: 'red-minor',
        attributes: { severity: 3, informed_entity: [{ route: 'Red' }] }
      }),
      toAlertView({
        id: 'blue-severe',
        attributes: { severity: 9, informed_entity: [{ route: 'Blue' }] }
      }),
      toAlertView({
        id: 'red-severe',
        attributes: { severity: 8, informed_entity: [{ route: 'Red' }] }
      })
    ])

    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'blue-severe',
      'red-severe',
      'red-minor'
    ])

    state.alerts.selectedRoute = 'Red'
    expect(state.alerts.filteredItems.map((item) => item.id)).toEqual([
      'red-severe',
      'red-minor'
    ])
  })

  it('exposes the severity and parsed update time on alert views', () => {
    const view = toAlertView({
      id: 'with-meta',
      attributes: {
        severity: 7,
        updated_at: '2026-10-31T09:30:00-04:00'
      }
    })

    expect(view.severity).toBe(7)
    expect(view.updatedAtMs).toBe(Date.parse('2026-10-31T09:30:00-04:00'))
    expect(view.updatedAt).not.toBe('')

    const bare = toAlertView({ id: 'bare' })
    expect(bare.severity).toBeNull()
    expect(bare.updatedAtMs).toBeNull()
    expect(bare.updatedAt).toBe('')
  })
})

it('updates cached alert results through Alpine route selection and feed refreshes', async () => {
  const state = createUiStoreState()
  Alpine.store('feedback', state)
  const root = document.createElement('div')
  root.setAttribute('x-data', '')
  root.innerHTML = `<select x-model="$store.feedback.alerts.selectedRoute">
    <option value="">All</option><option value="Red">Red</option>
    </select><span x-text="$store.feedback.alerts.filteredItems.length"></span>`
  document.body.append(root)
  const liveState = Alpine.store<typeof state>('feedback')
  try {
    Alpine.initTree(root)
    setAlertsItems(liveState, [
      toAlertView({
        id: 'red',
        attributes: { informed_entity: [{ route: 'Red' }] }
      }),
      toAlertView({
        id: 'blue',
        attributes: { informed_entity: [{ route: 'Blue' }] }
      })
    ])
    await Alpine.nextTick()
    expect(root.querySelector('span')!.textContent).toBe('2')
    const select = root.querySelector('select')!
    select.value = 'Red'
    select.dispatchEvent(new Event('change'))
    await Alpine.nextTick()
    expect(liveState.alerts.selectedRoute).toBe('Red')
    expect(root.querySelector('span')!.textContent).toBe('1')
    setAlertsItems(liveState, [])
    await Alpine.nextTick()
    expect(root.querySelector('span')!.textContent).toBe('0')
    expect(liveState.alerts.routeOptions).toEqual([
      { id: 'Red', label: 'Red Line' }
    ])
  } finally {
    Alpine.destroyTree(root)
    root.remove()
  }
})

it('re-sorts the alert list from the Alpine sort controls', async () => {
  const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
  const alertsList = parsed.getElementById('alerts-list')!
  const state = createUiStoreState()
  Alpine.store('ui', state)
  const root = document.createElement('div')
  root.setAttribute('x-data', '')
  root.append(document.importNode(alertsList, true))
  document.body.append(root)
  const liveState = Alpine.store<typeof state>('ui')
  const cardHeaders = (): Array<string | null> =>
    Array.from(root.querySelectorAll('.app-alert-heading')).map(
      (element) => element.textContent
    )
  try {
    Alpine.initTree(root)
    setAlertsItems(liveState, [
      toAlertView({
        id: 'low',
        attributes: {
          header: 'low',
          severity: 2,
          updated_at: '2026-10-31T08:00:00-04:00'
        }
      }),
      toAlertView({
        id: 'high',
        attributes: {
          header: 'high',
          severity: 8,
          updated_at: '2026-10-30T08:00:00-04:00'
        }
      })
    ])
    await Alpine.nextTick()
    // The modal opens newest-first, so 'low' (updated later) leads.
    expect(cardHeaders()).toEqual(['low', 'high'])
    expect(root.querySelector('#alerts-sort-label')?.textContent).toBe(
      'Newest first'
    )

    const select = root.querySelector<HTMLSelectElement>('#alerts-sort')!
    expect(select.value).toBe('time')
    select.value = 'severity'
    select.dispatchEvent(new Event('change'))
    await Alpine.nextTick()
    expect(liveState.alerts.sortBy).toBe('severity')
    expect(cardHeaders()).toEqual(['high', 'low'])
    expect(root.querySelector('#alerts-sort-label')?.textContent).toBe(
      'Most severe first'
    )

    root
      .querySelector<HTMLButtonElement>('#alerts-sort-direction')!
      .dispatchEvent(new MouseEvent('click'))
    await Alpine.nextTick()
    expect(liveState.alerts.sortDirection).toBe('asc')
    expect(liveState.alerts.sortLabel).toBe('Least severe first')
    expect(root.querySelector('#alerts-sort-label')?.textContent).toBe(
      'Least severe first'
    )
    expect(cardHeaders()).toEqual(['low', 'high'])
  } finally {
    Alpine.destroyTree(root)
    root.remove()
  }
})
