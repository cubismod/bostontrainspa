import Alpine from 'alpinejs'

import { getConfig } from './config'
import {
  ALERT_MODE_LABELS,
  ALERT_MODE_ORDER,
  toAlertsPageItem,
  type AlertMode,
  type AlertsPageItem,
  type AlertsPageSortKey
} from './alerts-page-view'
import { alertRouteLabel, type Alert, type AlertSortDirection } from './alerts'

/** Alerts rendered before the list asks to load more. */
export const ALERTS_PAGE_SIZE = 15

/** Sort key the page opens with: most recently updated first. */
export const DEFAULT_ALERTS_PAGE_SORT_KEY: AlertsPageSortKey = 'time'

/** Sort direction the page opens with. */
export const DEFAULT_ALERTS_PAGE_SORT_DIRECTION: AlertSortDirection = 'desc'

export const ALERTS_PAGE_SORT_LABELS: Record<
  AlertsPageSortKey,
  Record<AlertSortDirection, string>
> = {
  time: { desc: 'Newest first', asc: 'Oldest first' },
  route: { desc: 'Route Z–A', asc: 'Route A–Z' }
}

const REFRESH_INTERVAL_MS = 60_000
const CLOCK_INTERVAL_MS = 30_000
const STOP_LOOKUP_BATCH_SIZE = 100
const stopNameCache = new Map<string, string>()
const GREEN_LINE_BRANCHES = ['Green-B', 'Green-C', 'Green-D', 'Green-E']

const clockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short'
})

/** Filters the standalone alerts page applies to its feed. */
export interface AlertsPageFilters {
  query: string
  route: string
  mode: string
  effect: string
}

/** Reactive state backing the standalone alerts page markup. */
export interface AlertsPageState extends AlertsPageFilters {
  items: AlertsPageItem[]
  filteredItems: AlertsPageItem[]
  routeOptions: Array<{ id: string; label: string }>
  effectOptions: Array<{ id: string; label: string }>
  modeOptions: Array<{ id: AlertMode; label: string; count: number }>
  sortBy: AlertsPageSortKey
  sortDirection: AlertSortDirection
  sortLabel: string
  limit: number
  loading: boolean
  error: string
  readonly visibleItems: AlertsPageItem[]
  readonly hasMore: boolean
  readonly hasActiveFilters: boolean
  readonly resultsLabel: string
  readonly emptyMessage: string
  onFiltersChange?: (state: AlertsPageState) => void
  onResultsChange?: (state: AlertsPageState) => void
  setItems: (items: AlertsPageItem[]) => void
  setError: (message: string) => void
  setLoading: (loading: boolean) => void
  setQuery: (value: string) => void
  setRoute: (value: string) => void
  setMode: (value: string) => void
  setEffect: (value: string) => void
  setSortBy: (key: string) => void
  setSortDirection: (direction: string) => void
  toggleSortDirection: () => void
  loadMore: () => void
  resetFilters: () => void
}

function normalizeSortKey(value: string): AlertsPageSortKey {
  return value === 'route' ? value : DEFAULT_ALERTS_PAGE_SORT_KEY
}

function normalizeSortDirection(value: string): AlertSortDirection {
  return value === 'asc' ? 'asc' : DEFAULT_ALERTS_PAGE_SORT_DIRECTION
}

function normalizeRoute(value: string): string {
  if (GREEN_LINE_BRANCHES.includes(value)) return 'Green'
  return value
}

function alertMatchesRoute(item: AlertsPageItem, route: string): boolean {
  if (!route) return true
  return item.routes.some((itemRoute) => {
    if (itemRoute.id === route) return true
    if (route === 'Green') return itemRoute.id.startsWith('Green-')
    if (route === 'CR') return itemRoute.id.startsWith('CR-')
    if (itemRoute.id === 'Green') return route.startsWith('Green-')
    if (itemRoute.id === 'CR') return route.startsWith('CR-')
    return false
  })
}

function alertMatchesQuery(item: AlertsPageItem, query: string): boolean {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  return tokens.every((token) => item.searchText.includes(token))
}

/**
 * Applies the page's text, route, mode and effect filters.
 *
 * @param items - Alerts to filter.
 * @param filters - Active filter values.
 * @returns The matching alerts, in their original order.
 */
export function filterAlertsPageItems(
  items: AlertsPageItem[],
  filters: AlertsPageFilters
): AlertsPageItem[] {
  return items.filter((item) => {
    if (!alertMatchesQuery(item, filters.query)) return false
    if (!alertMatchesRoute(item, filters.route)) return false
    if (filters.mode) {
      // Network-wide notices apply to every mode, so keep them in mode views.
      const systemwide =
        item.modes.length === 0 || item.modes.includes('system')
      if (!systemwide && !item.modes.includes(filters.mode as AlertMode)) {
        return false
      }
    }
    if (filters.effect && item.effect !== filters.effect) return false
    return true
  })
}

function compareNumbers(
  a: number | null,
  b: number | null,
  direction: AlertSortDirection
): number {
  // Alerts without a value always sort last, whichever direction is active.
  if (a === null || b === null) {
    if (a === b) return 0
    return a === null ? 1 : -1
  }
  return direction === 'asc' ? a - b : b - a
}

function compareRoutes(
  a: AlertsPageItem,
  b: AlertsPageItem,
  direction: AlertSortDirection
): number {
  const aLabel = a.routes[0]?.label ?? null
  const bLabel = b.routes[0]?.label ?? null
  if (aLabel === null || bLabel === null) {
    if (aLabel === bLabel) return 0
    return aLabel === null ? 1 : -1
  }
  const order = aLabel.localeCompare(bLabel, undefined, {
    numeric: true,
    sensitivity: 'base'
  })
  return direction === 'asc' ? order : -order
}

/**
 * Orders the page's alerts, keeping undated rows last.
 *
 * @param items - Alerts to sort; the input array is not mutated.
 * @param sortBy - Primary sort key.
 * @param direction - Sort direction for the primary key.
 * @returns A new array ordered for display.
 */
export function sortAlertsPageItems(
  items: AlertsPageItem[],
  sortBy: AlertsPageSortKey,
  direction: AlertSortDirection
): AlertsPageItem[] {
  return [...items].sort((a, b) => {
    if (sortBy === 'route') {
      const routeOrder = compareRoutes(a, b, direction)
      if (routeOrder !== 0) return routeOrder
      return compareNumbers(a.updatedAtMs, b.updatedAtMs, 'desc')
    }
    return compareNumbers(a.updatedAtMs, b.updatedAtMs, direction)
  })
}

function buildRouteOptions(
  items: AlertsPageItem[]
): Array<{ id: string; label: string }> {
  const routes = new Set(
    items.flatMap((item) => item.routes.map((route) => route.id))
  )
  if (
    routes.has('Green') ||
    GREEN_LINE_BRANCHES.some((branch) => routes.has(branch))
  ) {
    for (const branch of GREEN_LINE_BRANCHES) routes.delete(branch)
    routes.add('Green')
  }
  return Array.from(routes, (id) => ({ id, label: alertRouteLabel(id) })).sort(
    (a, b) =>
      a.label.localeCompare(b.label, undefined, {
        numeric: true,
        sensitivity: 'base'
      })
  )
}

function buildEffectOptions(
  items: AlertsPageItem[]
): Array<{ id: string; label: string }> {
  const effects = new Map<string, string>()
  for (const item of items) {
    if (item.effect) effects.set(item.effect, item.effectLabel)
  }
  return Array.from(effects, ([id, label]) => ({ id, label })).sort((a, b) =>
    a.label.localeCompare(b.label)
  )
}

function buildModeOptions(
  items: AlertsPageItem[]
): AlertsPageState['modeOptions'] {
  return ALERT_MODE_ORDER.map((mode) => ({
    id: mode,
    label: ALERT_MODE_LABELS[mode],
    count: items.filter((item) => item.modes.includes(mode)).length
  }))
}

function applyFilters(state: AlertsPageState): void {
  state.filteredItems = sortAlertsPageItems(
    filterAlertsPageItems(state.items, state),
    state.sortBy,
    state.sortDirection
  )
  state.onResultsChange?.(state)
}

function notifyFiltersChanged(state: AlertsPageState): void {
  applyFilters(state)
  state.onFiltersChange?.(state)
}

/** Creates the alerts page store with its derived lists and filter hooks. */
export function createAlertsPageState(): AlertsPageState {
  const state: AlertsPageState = {
    items: [],
    filteredItems: [],
    query: '',
    route: '',
    mode: '',
    effect: '',
    routeOptions: [],
    effectOptions: [],
    modeOptions: buildModeOptions([]),
    sortBy: DEFAULT_ALERTS_PAGE_SORT_KEY,
    sortDirection: DEFAULT_ALERTS_PAGE_SORT_DIRECTION,
    sortLabel:
      ALERTS_PAGE_SORT_LABELS[DEFAULT_ALERTS_PAGE_SORT_KEY][
        DEFAULT_ALERTS_PAGE_SORT_DIRECTION
      ],
    limit: ALERTS_PAGE_SIZE,
    loading: true,
    error: '',
    get visibleItems() {
      return this.filteredItems.slice(0, this.limit)
    },
    get hasMore() {
      return this.filteredItems.length > this.limit
    },
    get hasActiveFilters() {
      return Boolean(this.query || this.route || this.mode || this.effect)
    },
    get resultsLabel() {
      if (this.error && this.items.length === 0) return ''
      // The panel carries the loading state; the results bar only reports counts.
      if (this.loading && this.items.length === 0) return ''
      if (this.items.length === 0) return 'No active alerts'
      const total = this.filteredItems.length
      const shown = this.visibleItems.length
      const noun = total === 1 ? 'alert' : 'alerts'
      if (total === this.items.length) {
        return `Showing ${shown} of ${total} ${noun}`
      }
      return `Showing ${shown} of ${total} ${noun} (${this.items.length} total)`
    },
    get emptyMessage() {
      return this.hasActiveFilters
        ? 'No alerts match these filters.'
        : 'No active alerts right now.'
    },
    setItems(items: AlertsPageItem[]) {
      this.items = items
      this.error = ''
      this.loading = false
      this.routeOptions = buildRouteOptions(items)
      this.effectOptions = buildEffectOptions(items)
      this.modeOptions = buildModeOptions(items)
      if (this.effect && !items.some((item) => item.effect === this.effect)) {
        this.effect = ''
      }
      applyFilters(this)
    },
    setError(message: string) {
      this.error = message
      this.loading = false
    },
    setLoading(loading: boolean) {
      this.loading = loading
    },
    setQuery(value: string) {
      this.query = value
      this.limit = ALERTS_PAGE_SIZE
      notifyFiltersChanged(this)
    },
    setRoute(value: string) {
      this.route = normalizeRoute(value)
      this.limit = ALERTS_PAGE_SIZE
      notifyFiltersChanged(this)
    },
    setMode(value: string) {
      this.mode = ALERT_MODE_ORDER.includes(value as AlertMode) ? value : ''
      this.limit = ALERTS_PAGE_SIZE
      notifyFiltersChanged(this)
    },
    setEffect(value: string) {
      this.effect = value
      this.limit = ALERTS_PAGE_SIZE
      notifyFiltersChanged(this)
    },
    setSortBy(key: string) {
      this.sortBy = normalizeSortKey(key)
      this.sortLabel = ALERTS_PAGE_SORT_LABELS[this.sortBy][this.sortDirection]
      applyFilters(this)
    },
    setSortDirection(direction: string) {
      this.sortDirection = normalizeSortDirection(direction)
      this.sortLabel = ALERTS_PAGE_SORT_LABELS[this.sortBy][this.sortDirection]
      applyFilters(this)
    },
    toggleSortDirection() {
      this.setSortDirection(this.sortDirection === 'desc' ? 'asc' : 'desc')
    },
    loadMore() {
      this.limit += ALERTS_PAGE_SIZE
      this.onResultsChange?.(this)
    },
    resetFilters() {
      this.query = ''
      this.route = ''
      this.mode = ''
      this.effect = ''
      this.limit = ALERTS_PAGE_SIZE
      notifyFiltersChanged(this)
    }
  }
  return state
}

function alertsFromResponse(payload: unknown): Alert[] {
  if (Array.isArray(payload)) return payload as Alert[]
  if (typeof payload === 'object' && payload !== null && 'data' in payload) {
    const nested = (payload as { data?: unknown }).data
    return Array.isArray(nested) ? (nested as Alert[]) : []
  }
  return []
}

async function fetchStopNames(stopIds: string[]): Promise<Map<string, string>> {
  const ids = Array.from(new Set(stopIds.filter(Boolean)))
  const uncachedIds = ids.filter((id) => !stopNameCache.has(id))

  for (
    let index = 0;
    index < uncachedIds.length;
    index += STOP_LOOKUP_BATCH_SIZE
  ) {
    const batch = uncachedIds.slice(index, index + STOP_LOOKUP_BATCH_SIZE)
    const params = new URLSearchParams({
      'filter[id]': batch.join(','),
      'page[limit]': String(batch.length)
    })
    try {
      const response = await fetch(
        `https://api-v3.mbta.com/stops?${params.toString()}`
      )
      if (!response.ok) continue
      const payload = (await response.json()) as {
        data?: Array<{
          id?: unknown
          attributes?: { name?: unknown }
        }>
      }
      for (const stop of payload.data || []) {
        const id = typeof stop.id === 'string' ? stop.id : ''
        const name =
          typeof stop.attributes?.name === 'string'
            ? stop.attributes.name.trim()
            : ''
        if (id && name) stopNameCache.set(id, name)
      }
    } catch {
      // Keep alerts usable even when the optional station lookup is unavailable.
    }
  }

  return new Map(
    ids.flatMap((id) => {
      const name = stopNameCache.get(id)
      return name ? [[id, name] as const] : []
    })
  )
}

function readFiltersFromUrl(state: AlertsPageState): void {
  if (typeof window === 'undefined' || !window.location) return
  const params = new URLSearchParams(window.location.search)
  const query = params.get('q')
  if (query) state.setQuery(query)
  const route = params.get('route')
  if (route) state.setRoute(route)
  const mode = params.get('mode')
  if (mode) state.setMode(mode)
  const effect = params.get('effect')
  if (effect) state.setEffect(effect)
}

function writeFiltersToUrl(state: AlertsPageState): void {
  if (typeof window === 'undefined' || !window.history) return
  const url = new URL(window.location.href)
  const set = (key: string, value: string): void => {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  set('q', state.query.trim())
  set('route', state.route)
  set('mode', state.mode)
  set('effect', state.effect)
  window.history.replaceState(null, '', url.toString())
}

/**
 * Wires the standalone page to the alerts feed: initial load, one-minute
 * refresh, live clock, infinite "load more" and shareable filter URLs.
 *
 * @param state - Alerts page store; defaults to the registered Alpine store.
 * @returns Cleanup that removes listeners and timers.
 */
export function initAlertsPage(
  state: AlertsPageState = getAlertsPageState()
): () => void {
  const root = document.getElementById('alerts-page')
  if (!root) return () => {}

  const refreshButton = document.getElementById(
    'alerts-refresh'
  ) as HTMLButtonElement | null
  const moreButton = document.getElementById(
    'alerts-load-more'
  ) as HTMLButtonElement | null
  const liveStatus = document.getElementById('alerts-live-status')
  const clock = root.querySelector<HTMLTimeElement>('[data-alerts-clock]')
  const clockWrap = root.querySelector<HTMLElement>('[data-alerts-clock-wrap]')
  let disposed = false
  let requestId = 0
  let refreshTimer: ReturnType<typeof setInterval> | undefined
  let clockTimer: ReturnType<typeof setInterval> | undefined
  let observationPending = false

  const updateClock = (now = new Date()): void => {
    if (!clock) return
    clock.textContent = clockFormat.format(now)
    clock.dateTime = now.toISOString()
  }

  const stopTimers = (): void => {
    if (refreshTimer !== undefined) clearInterval(refreshTimer)
    refreshTimer = undefined
    if (clockTimer !== undefined) clearInterval(clockTimer)
    clockTimer = undefined
  }

  const startTimers = (): void => {
    stopTimers()
    updateClock()
    clockTimer = setInterval(() => updateClock(), CLOCK_INTERVAL_MS)
    refreshTimer = setInterval(() => {
      if (!document.hidden) void load()
    }, REFRESH_INTERVAL_MS)
  }

  async function load(): Promise<void> {
    if (disposed) return
    const id = ++requestId
    if (refreshButton) refreshButton.disabled = true
    if (state.items.length === 0) state.setLoading(true)
    try {
      const response = await fetch(`${getConfig().vehiclesUrl}/alerts`)
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload: unknown = await response.json()
      if (disposed || id !== requestId) return
      const now = new Date()
      const alerts = alertsFromResponse(payload)
      const items = alerts.map((alert) =>
        toAlertsPageItem(alert, now.getTime())
      )
      state.setItems(items)
      updateClock(now)
      // Only advertise an update time once a fetch has actually succeeded.
      if (clockWrap) clockWrap.hidden = false
      if (liveStatus) {
        const noun = alerts.length === 1 ? 'alert' : 'alerts'
        liveStatus.textContent = `Updated ${clockFormat.format(now)}. ${alerts.length} active ${noun}.`
      }

      const stopIds = alerts.flatMap((alert, index) =>
        items[index].affectedStops.length > 0
          ? []
          : (alert.attributes.informed_entity || []).flatMap((entity) =>
              entity.stop ? [entity.stop] : []
            )
      )
      if (stopIds.length > 0) {
        const stopNames = await fetchStopNames(stopIds)
        if (disposed || id !== requestId) return
        state.setItems(
          alerts.map((alert) =>
            toAlertsPageItem(alert, now.getTime(), stopNames)
          )
        )
      }
    } catch {
      if (disposed || id !== requestId) return
      state.setError(
        'Unable to load service alerts. Retrying automatically every minute.'
      )
    } finally {
      if (!disposed && id === requestId && refreshButton) {
        refreshButton.disabled = false
      }
    }
  }

  const loadMore = (): void => {
    state.loadMore()
  }
  const observer =
    moreButton && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            if (
              !disposed &&
              !document.hidden &&
              entries.some((entry) => entry.isIntersecting)
            ) {
              loadMore()
            }
          },
          { rootMargin: '240px' }
        )
      : null
  if (moreButton) {
    moreButton.addEventListener('click', loadMore)
    observer?.observe(moreButton)
  }

  state.onResultsChange = () => {
    if (!moreButton) return
    moreButton.hidden = !state.hasMore
    if (!state.hasMore || observationPending) return
    observationPending = true
    // New rows can leave the button inside the observer margin, so no new
    // intersection event fires. Recheck after Alpine renders the rows.
    void Alpine.nextTick().then(() => {
      observationPending = false
      if (disposed || document.hidden || moreButton.hidden) return
      observer?.unobserve(moreButton)
      observer?.observe(moreButton)
    })
  }
  state.onFiltersChange = (next) => writeFiltersToUrl(next)
  readFiltersFromUrl(state)
  state.onResultsChange(state)

  const refresh = (): void => {
    void load()
  }
  const visibilityChanged = (): void => {
    if (document.hidden) {
      stopTimers()
      return
    }
    startTimers()
    void load()
  }
  const pause = (): void => {
    stopTimers()
  }
  const resume = (): void => {
    startTimers()
    void load()
  }

  refreshButton?.addEventListener('click', refresh)
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', resume)

  void load()
  startTimers()

  return () => {
    disposed = true
    stopTimers()
    observer?.disconnect()
    moreButton?.removeEventListener('click', loadMore)
    refreshButton?.removeEventListener('click', refresh)
    document.removeEventListener('visibilitychange', visibilityChanged)
    window.removeEventListener('pagehide', pause)
    window.removeEventListener('pageshow', resume)
    state.onFiltersChange = undefined
    state.onResultsChange = undefined
  }
}

/**
 * Registers the alerts page store with Alpine and returns the reactive
 * instance, reusing an existing registration when one is already present.
 *
 * @returns The registered store.
 */
export function registerAlertsPageStore(): AlertsPageState {
  const existing = Alpine.store<AlertsPageState | undefined>('alertsPage')
  if (existing) return existing
  Alpine.store('alertsPage', createAlertsPageState())
  return Alpine.store<AlertsPageState>('alertsPage')
}

/** Reads the alerts page store, creating a detached state when unregistered. */
export function getAlertsPageState(): AlertsPageState {
  const existing = Alpine.store<AlertsPageState | undefined>('alertsPage')
  if (existing) return existing
  const state = createAlertsPageState()
  Alpine.store('alertsPage', state)
  return Alpine.store<AlertsPageState>('alertsPage')
}
