import Alpine from 'alpinejs'
import type { ShutdownEvent } from './banner'
import { groupShutdownsByLine, type ShutdownLineGroup } from './shutdown-groups'

import { APP_THEME_PRESET_GROUPS } from './app-theme'
import {
  alertAffectsRoute,
  type Alert,
  type AlertSortDirection,
  type AlertSortKey
} from './alerts'
import { getRouteDisplayName } from './utils'
import type { A11yOptionState } from './accessibility'
import {
  DEFAULT_VEHICLE_ICON_MODE,
  type VehicleIconMode,
  vehicleIconToggleLabelFor,
  vehicleIconToggleTextFor
} from './vehicle-icon-mode'

export type SseState = 'streaming' | 'connecting' | 'offline'

export interface CountsRow {
  key: string
  label: string
  RL: number
  GL: number
  BL: number
  OL: number
  SL: number
  CR: number
  total: number
}

export interface CountsTotals {
  RL: number
  GL: number
  BL: number
  OL: number
  SL: number
  CR: number
  total: number
}

export interface AlertView {
  id: string
  header: string
  effect: string
  updatedAt: string
  severity: number | null
  updatedAtMs: number | null
  informedEntities: Alert['attributes']['informed_entity']
  routeBadgesHtml: string
  routeHighlight: string
  routes: Array<{ id: string; label: string; color: string }>
}

export interface NearestVehicleView {
  id: string
  canTrackOnMap?: boolean
  route: string
  routeBadgeHtml: string
  vehicleTypeIcon: string
  headsign: string
  headsignText: string
  stop: string
  stopEta: string
  platformCode?: string
  platformName?: string
  stopId?: string
  updatedAt: string
  stopPrefix?: string
  lastStop?: string
  lat: number
  lng: number
  distance: number
  speed: number | null
  status: string
}

export interface PrideVehicleView {
  id: string
  route: string
  routeBadgeHtml: string
  vehicleTypeIcon: string
  headsign: string
  headsignText: string
  status: string
  statusText: string
  stop: string
  stopPrefix: string
  lastStop: string
  stopEta: string
  platformCode?: string
}

export interface HolidayVehicleView {
  id: string
  route: string
  routeBadgeHtml: string
  vehicleTypeIcon: string
  headsign: string
  headsignText: string
  status: string
  statusText: string
  stop: string
  stopPrefix: string
  lastStop: string
  stopEta: string
  platformCode?: string
}

export interface TrackingDisplayState {
  vehicleId: string
  label: string
  labelClasses: string
  statusText: string
  statusIcon: string
  statusClass: string
  statusVisible: boolean
  speedText: string
  speedVisible: boolean
  speedClasses: string
  stopVisible: boolean
}

interface AppThemeDisplayState {
  selectedValue: string
  activeLabel: string
  activeColor: string
  activeColors: string[]
  activeForeground: string
  customColor: string
  customError: string
}

export interface UiStoreState {
  modals: {
    searchOpen: boolean
    infoOpen: boolean
    countsOpen: boolean
    alertsOpen: boolean
    themeOpen: boolean
    displayOpen: boolean
    resumeTrackingOpen: boolean
    nearbyOpen: boolean
  }
  sse: {
    state: SseState
    text: string
    icon: string
    classes: string
  }
  tracking: TrackingDisplayState
  followLocationActive: boolean
  modeConflictText: string
  mapLoadingOverlayVisible: boolean
  mapLoadingLabel: string
  mapStyleToggleLabel: string
  vehicleIconToggleLabel: string
  vehicleIconToggleText: string
  stopsEnabled: boolean
  stopsStatus: string
  clusteringToggleLabel: string
  betaActive: boolean
  betaToggleLabel: string
  a11yMode: boolean
  a11yOptions: A11yOptionState
  randomTrackingActive: boolean
  randomTrackingToggleLabel: string
  themePresetGroups: typeof APP_THEME_PRESET_GROUPS
  appTheme: AppThemeDisplayState
  resumeTrackingMessage: string
  counts: {
    rows: CountsRow[]
    totalsByLine: CountsTotals
    error: string
    prideVehicles: PrideVehicleView[]
    holidayVehicles: HolidayVehicleView[]
  }
  alerts: {
    items: AlertView[]
    error: string
    selectedRoute: string
    routeOptions: Array<{ id: string; label: string }>
    filteredItems: AlertView[]
    sortBy: AlertSortKey
    sortDirection: AlertSortDirection
    sortLabel: string
    setSortBy: (key: AlertSortKey) => void
    setSortDirection: (direction: AlertSortDirection) => void
    toggleSortDirection: () => void
  }
  nearbyVehicles: NearestVehicleView[]
  banner: {
    messages: string[]
    shutdowns: ShutdownEvent[]
    readonly shutdownGroups: ShutdownLineGroup[]
    visible: boolean
    hasActive: boolean
  }
}

const sseTextByState: Record<SseState, string> = {
  streaming: 'Live streaming data',
  connecting: 'Connecting...',
  offline: 'Offline'
}

const sseIconByState: Record<SseState, string> = {
  streaming: 'sync',
  connecting: 'hourglass',
  offline: 'sync_disabled'
}

const sseClassesByState: Record<SseState, string> = {
  streaming: 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200',
  connecting: 'border-sky-400/40 bg-sky-500/20 text-sky-200',
  offline: 'border-slate-400/40 bg-slate-500/20 text-slate-200'
}

const defaultTracking: TrackingDisplayState = {
  vehicleId: '',
  label: 'Off',
  labelClasses: 'border-slate-400/40 bg-slate-500/20 text-slate-200',
  statusText: '',
  statusIcon: 'place',
  statusClass: '',
  statusVisible: false,
  speedText: '',
  speedVisible: false,
  speedClasses: 'border-slate-400/40 bg-slate-500/20 text-slate-200',
  stopVisible: false
}

const defaultTotals: CountsTotals = {
  RL: 0,
  GL: 0,
  BL: 0,
  OL: 0,
  SL: 0,
  CR: 0,
  total: 0
}

const GREEN_LINE_BRANCHES = ['Green-B', 'Green-C', 'Green-D', 'Green-E']

/** Sort key the alert list starts with: recency, newest first. */
export const DEFAULT_ALERT_SORT_KEY: AlertSortKey = 'time'

/** Sort direction the alert list starts with. */
export const DEFAULT_ALERT_SORT_DIRECTION: AlertSortDirection = 'desc'

export const ALERT_SORT_LABELS: Record<
  AlertSortKey,
  Record<AlertSortDirection, string>
> = {
  severity: { desc: 'Most severe first', asc: 'Least severe first' },
  time: { desc: 'Newest first', asc: 'Oldest first' }
}

function normalizeSortKey(value: string): AlertSortKey {
  return value === 'time' || value === 'severity'
    ? value
    : DEFAULT_ALERT_SORT_KEY
}

function normalizeSortDirection(value: string): AlertSortDirection {
  return value === 'asc' ? 'asc' : DEFAULT_ALERT_SORT_DIRECTION
}

function compareSortValues(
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

/**
 * Orders alerts by severity or recency, falling back to the other sort key so
 * ties stay useful; equal alerts keep their feed order (the sort is stable).
 *
 * @param items - Alerts to sort; the input array is not mutated.
 * @param sortBy - Primary sort key.
 * @param direction - Sort direction for the primary key.
 * @returns A new array ordered for display.
 */
export function sortAlertViews(
  items: AlertView[],
  sortBy: AlertSortKey,
  direction: AlertSortDirection
): AlertView[] {
  const primary = sortBy === 'severity' ? 'severity' : 'updatedAtMs'
  const secondary = primary === 'severity' ? 'updatedAtMs' : 'severity'
  return [...items].sort((a, b) => {
    const primaryOrder = compareSortValues(a[primary], b[primary], direction)
    if (primaryOrder !== 0) return primaryOrder
    return compareSortValues(a[secondary], b[secondary], 'desc')
  })
}

function updateAlertViews(alerts: UiStoreState['alerts']): void {
  const routes = new Set(
    alerts.items.flatMap((alert) =>
      alert.informedEntities.flatMap((entity) =>
        entity.route ? [entity.route] : []
      )
    )
  )
  if (
    routes.has('Green') ||
    GREEN_LINE_BRANCHES.some((branch) => routes.has(branch))
  ) {
    for (const branch of GREEN_LINE_BRANCHES) routes.delete(branch)
    routes.add('Green')
  }
  if (alerts.selectedRoute) routes.add(alerts.selectedRoute)
  alerts.routeOptions = Array.from(routes, (id) => ({
    id,
    label: /^\d+$/.test(id) ? `Bus ${id}` : getRouteDisplayName(id)
  })).sort((a, b) =>
    a.label.localeCompare(b.label, undefined, { numeric: true })
  )
  const filtered = alerts.items.filter((alert) =>
    alertAffectsRoute(alert.informedEntities, alerts.selectedRoute)
  )
  alerts.filteredItems = sortAlertViews(
    filtered,
    alerts.sortBy,
    alerts.sortDirection
  )
}

function createAlertsState(): UiStoreState['alerts'] {
  let selectedRoute = ''
  return {
    items: [],
    error: '',
    routeOptions: [],
    filteredItems: [],
    // Default to recency: riders open the modal to see what just changed.
    sortBy: DEFAULT_ALERT_SORT_KEY,
    sortDirection: DEFAULT_ALERT_SORT_DIRECTION,
    sortLabel:
      ALERT_SORT_LABELS[DEFAULT_ALERT_SORT_KEY][DEFAULT_ALERT_SORT_DIRECTION],
    get selectedRoute() {
      return selectedRoute
    },
    set selectedRoute(route: string) {
      selectedRoute = GREEN_LINE_BRANCHES.includes(route) ? 'Green' : route
      updateAlertViews(this)
    },
    setSortBy(key: AlertSortKey) {
      this.sortBy = normalizeSortKey(key)
      this.sortLabel = ALERT_SORT_LABELS[this.sortBy][this.sortDirection]
      updateAlertViews(this)
    },
    setSortDirection(direction: AlertSortDirection) {
      this.sortDirection = normalizeSortDirection(direction)
      this.sortLabel = ALERT_SORT_LABELS[this.sortBy][this.sortDirection]
      updateAlertViews(this)
    },
    toggleSortDirection() {
      this.setSortDirection(this.sortDirection === 'desc' ? 'asc' : 'desc')
    }
  }
}

export function createUiStoreState(): UiStoreState {
  return {
    modals: {
      searchOpen: false,
      infoOpen: false,
      countsOpen: false,
      alertsOpen: false,
      themeOpen: false,
      displayOpen: false,
      resumeTrackingOpen: false,
      nearbyOpen: false
    },
    sse: {
      state: 'connecting',
      text: sseTextByState.connecting,
      icon: sseIconByState.connecting,
      classes: sseClassesByState.connecting
    },
    tracking: { ...defaultTracking },
    followLocationActive: false,
    modeConflictText: '',
    mapLoadingOverlayVisible: true,
    mapLoadingLabel: 'Loading map',
    mapStyleToggleLabel: 'Switch to Streets',
    vehicleIconToggleLabel: vehicleIconToggleLabelFor(
      DEFAULT_VEHICLE_ICON_MODE
    ),
    vehicleIconToggleText: vehicleIconToggleTextFor(DEFAULT_VEHICLE_ICON_MODE),
    stopsEnabled: false,
    stopsStatus: '',
    clusteringToggleLabel: 'Disable Clustering',
    betaActive: false,
    betaToggleLabel: 'Enable Beta',
    a11yMode: false,
    a11yOptions: {
      reduceMotion: false,
      highContrast: false,
      largerText: false,
      strongFocus: false,
      reduceTransparency: false
    },
    randomTrackingActive: false,
    randomTrackingToggleLabel: 'Random',
    themePresetGroups: APP_THEME_PRESET_GROUPS,
    appTheme: {
      selectedValue: 'preset:commuter_rail',
      activeLabel: 'Commuter Rail',
      activeColor: '#7B388C',
      activeColors: ['#7B388C'],
      activeForeground: '#FFFFFF',
      customColor: '#7B388C',
      customError: ''
    },
    resumeTrackingMessage: '',
    counts: {
      rows: [],
      totalsByLine: { ...defaultTotals },
      error: '',
      prideVehicles: [],
      holidayVehicles: []
    },
    alerts: createAlertsState(),
    nearbyVehicles: [],
    banner: {
      messages: [],
      shutdowns: [],
      get shutdownGroups() {
        return groupShutdownsByLine(this.shutdowns)
      },
      visible: false,
      hasActive: false
    }
  }
}

let uiState = createUiStoreState()
let initialized = false

export function initUiStore(): void {
  if (initialized) return
  ;(window as typeof window & { Alpine?: typeof Alpine }).Alpine = Alpine
  Alpine.store('ui', uiState)
  Alpine.start()
  initialized = true
}

export function getUiStoreState(): UiStoreState {
  if (!initialized) return uiState
  return Alpine.store<UiStoreState>('ui')
}

export function setSseState(state: UiStoreState, next: SseState): boolean {
  if (state.sse.state === next) return false
  state.sse.state = next
  state.sse.text = sseTextByState[next]
  state.sse.icon = sseIconByState[next]
  state.sse.classes = sseClassesByState[next]
  return true
}

export function setModalState(
  state: UiStoreState,
  modal: keyof UiStoreState['modals'],
  isOpen: boolean
): boolean {
  if (state.modals[modal] === isOpen) return false
  state.modals[modal] = isOpen
  return true
}

export function setResumeTrackingMessage(
  state: UiStoreState,
  message: string
): boolean {
  if (state.resumeTrackingMessage === message) return false
  state.resumeTrackingMessage = message
  return true
}

export function setTrackingDisplayState(
  state: UiStoreState,
  next: TrackingDisplayState
): boolean {
  const current = state.tracking
  if (
    current.vehicleId === next.vehicleId &&
    current.label === next.label &&
    current.labelClasses === next.labelClasses &&
    current.statusText === next.statusText &&
    current.statusIcon === next.statusIcon &&
    current.statusClass === next.statusClass &&
    current.statusVisible === next.statusVisible &&
    current.speedText === next.speedText &&
    current.speedVisible === next.speedVisible &&
    current.speedClasses === next.speedClasses &&
    current.stopVisible === next.stopVisible
  ) {
    return false
  }
  state.tracking = { ...next }
  return true
}

export function setFollowLocationActive(
  state: UiStoreState,
  isActive: boolean
): boolean {
  if (state.followLocationActive === isActive) return false
  state.followLocationActive = isActive
  return true
}

export function setRandomTrackingState(
  state: UiStoreState,
  isActive: boolean
): boolean {
  if (
    state.randomTrackingActive === isActive &&
    state.randomTrackingToggleLabel === (isActive ? 'Random On' : 'Random')
  ) {
    return false
  }
  state.randomTrackingActive = isActive
  state.randomTrackingToggleLabel = isActive ? 'Random On' : 'Random'
  return true
}

export function setModeConflictText(
  state: UiStoreState,
  text: string
): boolean {
  if (state.modeConflictText === text) return false
  state.modeConflictText = text
  return true
}

export function setMapLoadingLabel(
  state: UiStoreState,
  label: string
): boolean {
  if (state.mapLoadingLabel === label) return false
  state.mapLoadingLabel = label
  return true
}

export function setMapLoadingOverlayVisible(
  state: UiStoreState,
  visible: boolean
): boolean {
  if (state.mapLoadingOverlayVisible === visible) return false
  state.mapLoadingOverlayVisible = visible
  return true
}

export function setMapStyleToggleLabel(
  state: UiStoreState,
  label: string
): boolean {
  if (state.mapStyleToggleLabel === label) return false
  state.mapStyleToggleLabel = label
  return true
}

export function setVehicleIconToggleLabel(
  state: UiStoreState,
  label: string
): boolean {
  if (state.vehicleIconToggleLabel === label) return false
  state.vehicleIconToggleLabel = label
  return true
}

export function setVehicleIconToggleText(
  state: UiStoreState,
  text: string
): boolean {
  if (state.vehicleIconToggleText === text) return false
  state.vehicleIconToggleText = text
  return true
}

/** Keep the button's accessible label and visible style name in step with the mode. */
export function setVehicleIconToggle(
  state: UiStoreState,
  mode: VehicleIconMode
): boolean {
  const labelChanged = setVehicleIconToggleLabel(
    state,
    vehicleIconToggleLabelFor(mode)
  )
  const textChanged = setVehicleIconToggleText(
    state,
    vehicleIconToggleTextFor(mode)
  )
  return labelChanged || textChanged
}

export function setClusteringToggleLabel(
  state: UiStoreState,
  label: string
): boolean {
  if (state.clusteringToggleLabel === label) return false
  state.clusteringToggleLabel = label
  return true
}

export function setBetaToggleLabel(
  state: UiStoreState,
  label: string
): boolean {
  if (state.betaToggleLabel === label) return false
  state.betaToggleLabel = label
  return true
}

export function setBetaActive(state: UiStoreState, active: boolean): boolean {
  if (state.betaActive === active) return false
  state.betaActive = active
  return true
}

export function setAccessibilityState(
  state: UiStoreState,
  mode: boolean,
  options: A11yOptionState
): boolean {
  const changed =
    state.a11yMode !== mode ||
    Object.keys(options).some(
      (key) =>
        state.a11yOptions[key as keyof A11yOptionState] !==
        options[key as keyof A11yOptionState]
    )
  if (!changed) return false
  state.a11yMode = mode
  state.a11yOptions = { ...options }
  return true
}

export function setAppThemeDisplayState(
  state: UiStoreState,
  next: AppThemeDisplayState
): boolean {
  const current = state.appTheme
  if (
    current.selectedValue === next.selectedValue &&
    current.activeLabel === next.activeLabel &&
    current.activeColor === next.activeColor &&
    current.activeForeground === next.activeForeground &&
    current.customColor === next.customColor &&
    current.customError === next.customError
  ) {
    return false
  }
  state.appTheme = { ...next }
  return true
}

export function setCountsRows(
  state: UiStoreState,
  rows: CountsRow[],
  totalsByLine: CountsTotals
): void {
  state.counts.rows = rows
  state.counts.totalsByLine = { ...totalsByLine }
  state.counts.error = ''
}

export function setCountsError(state: UiStoreState, message: string): void {
  state.counts.rows = []
  state.counts.totalsByLine = { ...defaultTotals }
  state.counts.error = message
}

export function setCountsPrideVehicles(
  state: UiStoreState,
  vehicles: PrideVehicleView[]
): void {
  state.counts.prideVehicles = vehicles
}

export function setCountsHolidayVehicles(
  state: UiStoreState,
  vehicles: HolidayVehicleView[]
): void {
  state.counts.holidayVehicles = vehicles
}

export function setAlertsItems(state: UiStoreState, items: AlertView[]): void {
  state.alerts.items = items
  state.alerts.error = ''
  updateAlertViews(state.alerts)
}

export function setAlertsError(state: UiStoreState, message: string): void {
  state.alerts.items = []
  state.alerts.error = message
  updateAlertViews(state.alerts)
}

export function setNearestVehicles(
  state: UiStoreState,
  vehicles: NearestVehicleView[]
): void {
  state.nearbyVehicles = vehicles
}
