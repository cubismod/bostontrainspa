import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import Alpine from 'alpinejs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ALERTS_PAGE_SIZE,
  createAlertsPageState,
  filterAlertsPageItems,
  initAlertsPage,
  sortAlertsPageItems
} from '../alerts-page'
import { toAlertsPageItem, type AlertsPageItem } from '../alerts-page-view'
import { resetConfigCache } from '../config'
import { createUiStoreState } from '../ui-store'
import type { Alert } from '../alerts'

const NOW = Date.parse('2026-11-02T19:30:00-05:00')

interface ItemOptions {
  route?: string | null
  routeType?: number
  severity?: number | null
  effect?: string
  header?: string
  description?: string
  updated?: string
  end?: string | null
}

function alertEntity(id: string, options: ItemOptions = {}): Alert {
  const route = options.route === undefined ? 'Red' : options.route
  return {
    id,
    attributes: {
      header: options.header ?? `${route ?? 'Systemwide'} notice ${id}`,
      description: options.description ?? '',
      effect: options.effect ?? 'DELAY',
      // The feed still sends a severity score and active periods; the page
      // deliberately does not surface either, so fixtures keep them as noise.
      severity: (options.severity === undefined
        ? 5
        : options.severity) as number,
      updated_at: options.updated ?? '2026-11-02T19:00:00-05:00',
      active_period: [
        {
          start: '2026-11-02T18:00:00-05:00',
          end:
            options.end === undefined
              ? '2026-11-02T23:00:00-05:00'
              : options.end
        }
      ],
      informed_entity:
        route === null ? [] : [{ route, route_type: options.routeType ?? 1 }]
    }
  }
}

function item(id: string, options: ItemOptions = {}): AlertsPageItem {
  return toAlertsPageItem(alertEntity(id, options), NOW)
}

function readTemplate(): string {
  return readFileSync(
    resolve(process.cwd(), '../layouts/_default/alerts.html'),
    'utf8'
  )
}

describe('alerts page filtering', () => {
  const items = [
    item('red', {
      route: 'Red',
      header: 'Red Line delay',
      description: 'Signal problem near Park Street.',
      severity: 9
    }),
    item('bus', {
      route: '39',
      routeType: 3,
      header: 'Bus 39 detour',
      effect: 'DETOUR',
      severity: 2
    }),
    item('green', {
      route: 'Green-C',
      routeType: 0,
      header: 'Green Line C stop closure',
      effect: 'STOP_CLOSURE',
      severity: 6
    }),
    item('system', { route: null, header: 'Fare change notice', severity: 4 })
  ]

  it('matches every search token across header, description and routes', () => {
    const base = { route: '', mode: '', effect: '' }
    expect(
      filterAlertsPageItems(items, { ...base, query: 'red signal' }).map(
        (entry) => entry.id
      )
    ).toEqual(['red'])
    expect(
      filterAlertsPageItems(items, { ...base, query: 'red detour' })
    ).toEqual([])
    expect(
      filterAlertsPageItems(items, { ...base, query: 'GREEN LINE' }).map(
        (entry) => entry.id
      )
    ).toEqual(['green'])
  })

  it('matches Green Line branches through the collapsed route filter', () => {
    const base = { query: '', mode: '', effect: '' }
    expect(
      filterAlertsPageItems(items, { ...base, route: 'Green' }).map(
        (entry) => entry.id
      )
    ).toEqual(['green'])
  })

  it('keeps network-wide notices visible in every mode', () => {
    const base = { query: '', route: '', effect: '' }
    expect(
      filterAlertsPageItems(items, { ...base, mode: 'bus' }).map(
        (entry) => entry.id
      )
    ).toEqual(['bus', 'system'])
  })

  it('filters by effect code', () => {
    const base = { query: '', route: '', mode: '' }
    expect(filterAlertsPageItems(items, { ...base, effect: 'DETOUR' })).toEqual(
      [items[1]]
    )
    expect(
      filterAlertsPageItems(items, { ...base, effect: 'STOP_CLOSURE' })
    ).toEqual([items[2]])
  })
})

describe('alerts page sorting', () => {
  const items = [
    item('newest', {
      updated: '2026-11-02T19:25:00-05:00',
      header: 'Newest notice'
    }),
    item('older', {
      updated: '2026-11-02T18:00:00-05:00',
      header: 'Older notice'
    }),
    item('undated', {
      updated: '',
      header: 'Undated notice'
    })
  ]

  it('orders by recency and keeps undated rows last', () => {
    expect(
      sortAlertsPageItems(items, 'time', 'desc').map((entry) => entry.id)
    ).toEqual(['newest', 'older', 'undated'])
    expect(
      sortAlertsPageItems(items, 'time', 'asc').map((entry) => entry.id)
    ).toEqual(['older', 'newest', 'undated'])
  })

  it('orders by route and keeps unrouted rows last', () => {
    const routed = [
      item('red', { route: 'Red' }),
      item('bus', { route: '39', routeType: 3 }),
      item('system', { route: null })
    ]
    expect(
      sortAlertsPageItems(routed, 'route', 'asc').map((entry) => entry.id)
    ).toEqual(['bus', 'red', 'system'])
    expect(
      sortAlertsPageItems(routed, 'route', 'desc').map((entry) => entry.id)
    ).toEqual(['red', 'bus', 'system'])
  })
})

describe('alerts page state', () => {
  it('builds filter options with counts and collapses Green branches', () => {
    const state = createAlertsPageState()
    state.setItems([
      item('red', { route: 'Red', severity: 9 }),
      item('cr', { route: 'CR-Haverhill', routeType: 2, severity: 5 }),
      item('bus', { route: '39', routeType: 3, severity: 2, effect: 'DETOUR' }),
      item('green', {
        route: 'Green-C',
        routeType: 0,
        severity: 6,
        effect: 'STOP_CLOSURE'
      }),
      item('system', { route: null, severity: 4 })
    ])

    expect(state.routeOptions).toEqual([
      { id: '39', label: 'Bus 39' },
      { id: 'Green', label: 'Green Line' },
      { id: 'CR-Haverhill', label: 'Haverhill Line' },
      { id: 'Red', label: 'Red Line' }
    ])
    expect(state.effectOptions).toEqual([
      { id: 'DELAY', label: 'Delay' },
      { id: 'DETOUR', label: 'Detour' },
      { id: 'STOP_CLOSURE', label: 'Stop closure' }
    ])
    expect(
      state.modeOptions.map((option) => [option.id, option.count])
    ).toEqual([
      ['heavy_rail', 1],
      ['light_rail', 1],
      ['bus', 1],
      ['commuter_rail', 1],
      ['ferry', 0]
    ])
    expect(state.resultsLabel).toBe('Showing 5 of 5 alerts')
    expect(state.hasMore).toBe(false)
  })

  it('paginates through filtered results', () => {
    const state = createAlertsPageState()
    state.setItems(
      Array.from({ length: ALERTS_PAGE_SIZE + 1 }, (_, index) =>
        item(`alert-${index}`)
      )
    )
    expect(state.visibleItems).toHaveLength(ALERTS_PAGE_SIZE)
    expect(state.hasMore).toBe(true)
    expect(state.resultsLabel).toBe(`Showing ${ALERTS_PAGE_SIZE} of 16 alerts`)
    state.loadMore()
    expect(state.visibleItems).toHaveLength(16)
    expect(state.hasMore).toBe(false)
  })

  it('resets pagination when filters change and reports filtered totals', () => {
    const state = createAlertsPageState()
    state.setItems([
      item('red', { route: 'Red' }),
      item('blue', { route: 'Blue' }),
      ...Array.from({ length: ALERTS_PAGE_SIZE }, (_, index) =>
        item(`bus-${index}`, { route: '39', routeType: 3 })
      )
    ])
    state.loadMore()
    expect(state.limit).toBe(ALERTS_PAGE_SIZE * 2)
    state.setRoute('Red')
    expect(state.limit).toBe(ALERTS_PAGE_SIZE)
    expect(state.hasActiveFilters).toBe(true)
    expect(state.resultsLabel).toBe('Showing 1 of 1 alert (17 total)')
    state.resetFilters()
    expect(state.hasActiveFilters).toBe(false)
    expect(state.route).toBe('')
    expect(state.visibleItems).toHaveLength(ALERTS_PAGE_SIZE)
  })

  it('normalizes Green Line branches and validates sort input', () => {
    const state = createAlertsPageState()
    state.setItems([item('green', { route: 'Green-D', routeType: 0 })])
    state.setRoute('Green-D')
    expect(state.route).toBe('Green')
    state.setSortBy('bogus')
    expect(state.sortBy).toBe('time')
    state.setSortBy('route')
    expect(state.sortLabel).toBe('Route Z–A')
    state.toggleSortDirection()
    expect(state.sortDirection).toBe('asc')
    expect(state.sortLabel).toBe('Route A–Z')
  })

  it('clears a stale effect filter when a refresh drops that effect', () => {
    const state = createAlertsPageState()
    state.setItems([item('one', { effect: 'DETOUR' })])
    state.setEffect('DETOUR')
    expect(state.filteredItems).toHaveLength(1)
    state.setItems([item('two', { effect: 'DELAY' })])
    expect(state.effect).toBe('')
    expect(state.filteredItems).toHaveLength(1)
  })
})

describe('alerts page feed', () => {
  const alerts = [
    {
      id: 'red',
      attributes: {
        header: 'Red Line delay',
        effect: 'DELAY',
        severity: 5,
        updated_at: '2026-11-02T19:00:00-05:00',
        informed_entity: [{ route: 'Red', route_type: 1 }]
      }
    },
    {
      id: 'bus',
      attributes: {
        header: 'Bus 39 detour',
        effect: 'DETOUR',
        severity: 2,
        updated_at: '2026-11-02T18:00:00-05:00',
        informed_entity: [{ route: '39', route_type: 3 }]
      }
    }
  ]

  let cleanup: (() => void) | undefined

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-02T19:30:00-05:00'))
    document.body.innerHTML = `
      <main id="alerts-page">
        <span data-alerts-clock-wrap hidden><time data-alerts-clock></time></span>
        <button id="alerts-refresh" type="button"></button>
        <button id="alerts-load-more" type="button" hidden></button>
        <span id="alerts-live-status"></span>
      </main>`
    ;(
      window as unknown as { __CONFIG__?: Record<string, unknown> }
    ).__CONFIG__ = { vehiclesUrl: 'https://api.test' }
    resetConfigCache()
  })

  afterEach(() => {
    cleanup?.()
    cleanup = undefined
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
    window.history.replaceState({}, '', '/')
    ;(window as unknown as { __CONFIG__?: unknown }).__CONFIG__ = undefined
    resetConfigCache()
  })

  function stubFeed(payload: unknown = { data: alerts }): void {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(payload)
      })
    )
  }

  it('loads the feed, updates the clock and announces the result', async () => {
    stubFeed()
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    expect(fetch).toHaveBeenCalledWith('https://api.test/alerts')
    expect(state.items.map((entry) => entry.id)).toEqual(['red', 'bus'])
    expect(state.filteredItems.map((entry) => entry.id)).toEqual(['red', 'bus'])
    expect(state.loading).toBe(false)
    expect(document.querySelector('[data-alerts-clock]')?.textContent).toBe(
      '7:30 PM EST'
    )
    expect(document.getElementById('alerts-live-status')?.textContent).toBe(
      'Updated 7:30 PM EST. 2 active alerts.'
    )
    expect(
      document.getElementById('alerts-live-status')?.textContent
    ).toContain('2 active alerts')
  })

  it('looks up stop names for alerts without a station list', async () => {
    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input === 'https://api.test/alerts') {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              data: [
                {
                  id: 'wakefield-alert',
                  attributes: {
                    header: 'Wakefield boarding change',
                    effect: 'BOARDING_CHANGE',
                    severity: 3,
                    description: null,
                    informed_entity: [
                      {
                        route: 'CR-Haverhill',
                        route_type: 2,
                        stop: 'WR-0099-01'
                      }
                    ]
                  }
                }
              ]
            })
        })
      }
      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            data: [{ id: 'WR-0099-01', attributes: { name: 'Wakefield' } }]
          })
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(state.items[0].affectedStopsLabel).toBe('Affected stations')
    expect(state.items[0].affectedStops).toEqual(['Wakefield'])
    expect(String(fetchMock.mock.calls[1][0])).toContain(
      'api-v3.mbta.com/stops'
    )
  })

  it('refreshes on the button and once a minute while visible', async () => {
    stubFeed()
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(1)

    document.getElementById('alerts-refresh')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('pauses refreshing while the tab is hidden and resumes on return', async () => {
    stubFeed()
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(1)

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetch).toHaveBeenCalledTimes(1)

    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('shows a retry message when the feed fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    expect(state.loading).toBe(false)
    expect(state.error).toContain('Unable to load service alerts')
    expect(state.resultsLabel).toBe('')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('keeps the update time hidden until a fetch succeeds', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    const wrap = document.querySelector<HTMLElement>(
      '[data-alerts-clock-wrap]'
    )!
    expect(wrap.hidden).toBe(true)
  })

  it('reveals the update time once the feed loads', async () => {
    stubFeed()
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    const wrap = document.querySelector<HTMLElement>(
      '[data-alerts-clock-wrap]'
    )!
    expect(wrap.hidden).toBe(false)
    expect(document.querySelector('[data-alerts-clock]')?.textContent).toBe(
      '7:30 PM EST'
    )
  })

  it('reports no results label while the first load is pending', () => {
    const state = createAlertsPageState()

    expect(state.loading).toBe(true)
    // The panel owns the loading message; the results bar must stay empty so
    // the page does not announce the same state twice.
    expect(state.resultsLabel).toBe('')
    expect(state.emptyMessage).toBe('No active alerts right now.')
  })

  it('applies filters from the URL and writes changes back to it', async () => {
    window.history.replaceState({}, '', '/alerts/?route=Red&mode=heavy_rail')
    stubFeed()
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    expect(state.route).toBe('Red')
    expect(state.mode).toBe('heavy_rail')
    expect(state.filteredItems).toHaveLength(1)

    state.setRoute('')
    expect(window.location.search).toContain('mode=heavy_rail')
    expect(window.location.search).not.toContain('route=')
    state.setQuery('red line')
    expect(window.location.search).toContain('q=red+line')
  })

  it('reveals the load-more button when results are truncated', async () => {
    stubFeed({
      data: Array.from({ length: ALERTS_PAGE_SIZE + 2 }, (_, index) => ({
        id: `alert-${index}`,
        attributes: {
          header: `Notice ${index}`,
          effect: 'DELAY',
          severity: 5,
          updated_at: '2026-11-02T19:00:00-05:00',
          informed_entity: [{ route: 'Red', route_type: 1 }]
        }
      }))
    })
    const state = createAlertsPageState()
    cleanup = initAlertsPage(state)
    await vi.advanceTimersByTimeAsync(0)

    const more = document.getElementById(
      'alerts-load-more'
    ) as HTMLButtonElement
    expect(state.visibleItems).toHaveLength(ALERTS_PAGE_SIZE)
    expect(more.hidden).toBe(false)
    more.click()
    expect(state.limit).toBe(ALERTS_PAGE_SIZE * 2)
  })
})

describe('alerts page markup', () => {
  const readStore = (): ReturnType<typeof createAlertsPageState> => {
    Alpine.store('ui', createUiStoreState())
    Alpine.store('alertsPage', createAlertsPageState())
    return Alpine.store<ReturnType<typeof createAlertsPageState>>('alertsPage')
  }

  const mountPage = (): HTMLElement => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const page = parsed.getElementById('alerts-page')!
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(document.importNode(page, true))
    document.body.append(root)
    return root
  }

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('defines the hooks the page script and store rely on', () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    for (const id of [
      'alerts-page',
      'alerts-title',
      'alerts-refresh',
      'alerts-search',
      'alerts-route',
      'alerts-mode',
      'alerts-effect',
      'alerts-sort',
      'alerts-sort-direction',
      'alerts-reset',
      'alerts-results-status',
      'alerts-list',
      'alerts-live-status',
      'alerts-load-more'
    ]) {
      expect(parsed.getElementById(id), id).not.toBeNull()
    }
    expect(parsed.querySelector('[data-alerts-clock]')).not.toBeNull()
    expect(parsed.querySelector('[data-alerts-clock-wrap]')).not.toBeNull()
    expect(
      parsed.querySelector('.alerts-intro .app-modal-description')
    ).toBeNull()
    expect(parsed.querySelector('.alerts-results-hint')).toBeNull()
    expect(parsed.getElementById('alerts-severity')).toBeNull()
    // The live badge is gone: the page no longer advertises a refresh cadence.
    expect(parsed.querySelector('.alerts-live')).toBeNull()
    expect(parsed.body.textContent).not.toContain('refreshes every minute')
  })

  it('places shutdowns at the top of the alerts list', () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const list = parsed.getElementById('alerts-list')!
    const disclosure = list.querySelector<HTMLTemplateElement>(
      'template[x-if="$store.ui.banner.shutdowns.length > 0"]'
    )

    expect(disclosure).not.toBeNull()
    expect(disclosure?.content.textContent).toContain('Shutdowns')
    expect(
      disclosure?.compareDocumentPosition(
        list.querySelector('.alerts-message')!
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('renders ongoing shutdown notices expanded by default in a linked disclosure', async () => {
    readStore()
    const uiState = Alpine.store<ReturnType<typeof createUiStoreState>>('ui')
    const root = mountPage()

    try {
      Alpine.initTree(root)
      await Alpine.nextTick()
      expect(root.querySelector('.app-shutdowns')).toBeNull()

      uiState.banner.shutdowns = [
        {
          id: 'red-line-nov7',
          message: 'Red Line service change Nov 7-15.',
          start: '2026-11-07T00:00:00-05:00',
          end: '2026-11-16T03:00:00-05:00',
          link: 'https://www.mbta.com/planned-work'
        }
      ]
      await Alpine.nextTick()

      const disclosure =
        root.querySelector<HTMLDetailsElement>('.app-shutdowns')
      expect(disclosure).not.toBeNull()
      expect(disclosure?.open).toBe(true)
      expect(disclosure?.textContent).toContain(
        'Red Line service change Nov 7-15.'
      )
      expect(
        disclosure?.querySelector('.app-shutdowns-link')?.getAttribute('href')
      ).toBe('https://www.mbta.com/planned-work')
      expect(
        disclosure
          ?.querySelector('.app-shutdowns-item')
          ?.classList.contains('app-alert-card')
      ).toBe(true)
      expect(
        disclosure
          ?.querySelector('.app-shutdowns-item')
          ?.classList.contains('alerts-card')
      ).toBe(true)
      expect(
        disclosure?.querySelector('.app-shutdowns-item .app-alert-heading')
      ).not.toBeNull()

      disclosure?.querySelector('summary')?.click()
      expect(disclosure?.open).toBe(false)
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('renders the /alerts/ shutdowns grouped by line with the page card class', () => {
    const template = readFileSync(
      resolve(process.cwd(), '../layouts/_default/alerts.html'),
      'utf8'
    )

    expect(template).toContain(
      'x-for="group in $store.ui.banner.shutdownGroups"'
    )
    expect(template).toContain('class="app-shutdowns-line"')
    expect(template).toContain('x-for="shutdown in group.notices"')
    expect(template).toContain('x-text="shutdown.detail"')
    expect(template).toContain('app-shutdowns-item app-alert-card alerts-card')
    expect(template).not.toContain(
      'x-for="shutdown in $store.ui.banner.shutdowns"'
    )
  })

  it('does not repeat service-effect or mode labels on alert cards', () => {
    const template = readTemplate()
    expect(template).not.toContain('alerts-card-subtitle')
    expect(template).not.toContain('class="alerts-mode"')
  })

  it('omits the details option when an alert has no rider-facing details', async () => {
    const state = readStore()
    state.setItems([toAlertsPageItem(alertEntity('no-detail'), NOW)])
    const root = mountPage()
    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      expect(root.querySelector('.alerts-detail')).toBeNull()
      expect(root.textContent).not.toContain('Details')
      expect(root.textContent).not.toContain("hasn't posted more detail")
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('renders affected stations as a list without trip or cause details', async () => {
    const state = readStore()
    const source = alertEntity('stations', {
      description:
        'Trains are delayed.\n\nAffected stations:\nMalden Center\nOak Grove'
    })
    source.attributes.cause = 'WEATHER'
    state.setItems([toAlertsPageItem(source, NOW)])
    const root = mountPage()
    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      const stationFact = root.querySelector('.alerts-fact--stations')!
      expect(stationFact.textContent).toContain('Affected stations')
      expect(
        Array.from(stationFact.querySelectorAll('li')).map((node) =>
          node.textContent?.trim()
        )
      ).toEqual(['Malden Center', 'Oak Grove'])
      expect(root.textContent).not.toContain('Cause')
      expect(root.textContent).not.toContain('Trips')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('keeps dropdown selectors free of decorative icons', () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    expect(
      parsed.querySelectorAll('.alerts-select .material-symbols-rounded')
    ).toHaveLength(0)
  })

  it('hides the results bar until there is a count to show', async () => {
    const state = readStore()
    const root = mountPage()
    const bar = root.querySelector<HTMLElement>('.alerts-results-bar')!
    try {
      Alpine.initTree(root)
      await Alpine.nextTick()
      expect(bar.hidden).toBe(true)

      state.setItems([item('red', { route: 'Red' })])
      await Alpine.nextTick()
      expect(bar.hidden).toBe(false)
      expect(bar.textContent).toContain('Showing 1 of 1 alert')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('reflects active filters in the select controls', async () => {
    const state = readStore()
    state.setItems([
      item('red', {
        header: 'Red Line signal problem',
        route: 'Red',
        severity: 9,
        effect: 'DELAY'
      })
    ])
    state.setRoute('Red')
    state.setMode('heavy_rail')
    state.setEffect('DELAY')
    state.setSortBy('route')
    const root = mountPage()
    try {
      Alpine.initTree(root)
      await Alpine.nextTick()
      expect(
        root.querySelector<HTMLSelectElement>('#alerts-route')!.value
      ).toBe('Red')
      expect(root.querySelector<HTMLSelectElement>('#alerts-mode')!.value).toBe(
        'heavy_rail'
      )
      expect(
        root.querySelector<HTMLSelectElement>('#alerts-effect')!.value
      ).toBe('DELAY')
      expect(root.querySelector<HTMLSelectElement>('#alerts-sort')!.value).toBe(
        'route'
      )
      expect(
        root.querySelector<HTMLButtonElement>('#alerts-reset')!.style.display
      ).not.toBe('none')

      root.querySelector<HTMLButtonElement>('#alerts-reset')!.click()
      await Alpine.nextTick()
      expect(
        root.querySelector<HTMLSelectElement>('#alerts-route')!.value
      ).toBe('')
      expect(root.querySelector<HTMLSelectElement>('#alerts-mode')!.value).toBe(
        ''
      )
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('renders, searches, sorts and filters through Alpine', async () => {
    const state = readStore()
    state.setItems([
      item('bus', {
        header: 'Bus 39 detour',
        route: '39',
        routeType: 3,
        effect: 'DETOUR',
        updated: '2026-11-02T19:20:00-05:00'
      }),
      item('red', {
        header: 'Red Line signal problem',
        route: 'Red',
        updated: '2026-11-02T18:00:00-05:00'
      })
    ])
    const root = mountPage()
    const headers = (): Array<string | null> =>
      Array.from(root.querySelectorAll('.app-alert-heading')).map(
        (element) => element.textContent
      )
    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      // Opens newest first.
      expect(headers()).toEqual(['Bus 39 detour', 'Red Line signal problem'])
      expect(root.querySelector('#alerts-results-status')?.textContent).toBe(
        'Showing 2 of 2 alerts'
      )
      expect(
        root.querySelectorAll('.app-alert-route-chip')[1]?.textContent
      ).toBe('Red Line')

      const search = root.querySelector<HTMLInputElement>('#alerts-search')!
      search.value = 'signal'
      search.dispatchEvent(new Event('input'))
      await Alpine.nextTick()
      expect(headers()).toEqual(['Red Line signal problem'])
      expect(state.query).toBe('signal')

      search.value = ''
      search.dispatchEvent(new Event('input'))
      await Alpine.nextTick()

      const sort = root.querySelector<HTMLSelectElement>('#alerts-sort')!
      sort.value = 'route'
      sort.dispatchEvent(new Event('change'))
      await Alpine.nextTick()
      expect(state.sortBy).toBe('route')
      expect(headers()).toEqual(['Red Line signal problem', 'Bus 39 detour'])

      const redChip = Array.from(
        root.querySelectorAll('.app-alert-route-chip')
      ).find((chip) => chip.textContent === 'Red Line')!
      // Route chips label the card only; filtering lives in the Route picker.
      expect(redChip.tagName).toBe('SPAN')
      expect(redChip.getAttribute('aria-label')).toBeNull()
      expect(state.route).toBe('')

      state.setRoute('Red')
      await Alpine.nextTick()
      expect(state.route).toBe('Red')
      expect(headers()).toEqual(['Red Line signal problem'])

      const reset = root.querySelector<HTMLButtonElement>('#alerts-reset')!
      reset.click()
      await Alpine.nextTick()
      expect(state.hasActiveFilters).toBe(false)
      expect(headers()).toHaveLength(2)
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })
})
