import { formatDistanceToNow } from 'date-fns'
import Alpine from 'alpinejs'
import {
  getUiStoreState,
  setAlertsError,
  setAlertsItems,
  setCountsError,
  setCountsRows,
  type AlertView,
  type CountsRow,
  type CountsTotals,
  type HolidayVehicleView,
  type PrideVehicleView
} from './ui-store'
import { bindDialogTrigger, initDialogs, openDialog } from './dialogs'
import { formatHeadsign } from './headsign'
import { isHolidayVehicle, isPrideVehicle } from './markers'
import {
  getRouteDisplayName,
  getRouteBadgesHtml,
  getRouteBadgeHtml,
  niceStatus
} from './utils'
import { getVehicleTypeIcon } from './route-classification'
import type { VehicleFeature } from './types'
import {
  formatStopName,
  vehicleLastStop,
  vehicleStopPrefix
} from './vehicle-stop'
import { nearbyArrival } from './nearby-arrival'
import {
  buildAlertRoutes,
  alertRouteLabel,
  getAlertRouteHighlight,
  parseAlertTimestamp,
  type Alert
} from './alerts'

type CountsByType = Record<string, Record<string, number>>

type AlertEntity = {
  id?: string
  attributes?: {
    severity?: number
    header?: string
    effect?: string
    updated_at?: string
    informed_entity?: Alert['attributes']['informed_entity']
  }
}

const vehicleTypeLabels: Record<string, string> = {
  light_rail: 'Light Rail',
  heavy_rail: 'Heavy Rail',
  regional_rail: 'Regional Rail',
  bus: 'Bus',
  ferry: 'Ferries'
}

export function buildCountsRows(countsByType: CountsByType): {
  rows: CountsRow[]
} {
  const rows: CountsRow[] = []
  for (const [type, counts] of Object.entries(countsByType)) {
    rows.push({
      key: type,
      label: vehicleTypeLabels[type] || type,
      RL: counts.RL || 0,
      GL: counts.GL || 0,
      BL: counts.BL || 0,
      OL: counts.OL || 0,
      SL: counts.SL || 0,
      CR: counts.CR || 0,
      total: counts.total || 0
    })
  }
  return { rows }
}

export function buildPrideVehicleViews(
  features: VehicleFeature[],
  now = Date.now()
): PrideVehicleView[] {
  return features
    .filter((feature) => feature.properties['marker-symbol'] !== 'building')
    .filter((feature) => isPrideVehicle(feature, now))
    .map((feature) => {
      const route = feature.properties.route || 'Unknown route'
      const headsign =
        feature.properties.headsign ||
        formatStopName(feature.properties.stop || '') ||
        'Unknown destination'
      return {
        id: String(feature.id ?? ''),
        route: getRouteDisplayName(route),
        routeBadgeHtml: getRouteBadgeHtml(route),
        vehicleTypeIcon: getVehicleTypeIcon(route),
        headsign,
        headsignText: formatHeadsign(headsign),
        status: feature.properties.status || '',
        statusText: niceStatus(feature.properties.status || ''),
        stop: formatStopName(feature.properties.stop || ''),
        stopPrefix: vehicleStopPrefix(feature.properties.status || ''),
        lastStop: formatStopName(vehicleLastStop(feature)),
        stopEta: nearbyArrival(feature),
        platformCode:
          feature.properties.status === 'STOPPED_AT'
            ? feature.properties.platform_code || undefined
            : undefined
      }
    })
    .filter((vehicle) => vehicle.id.length > 0)
}

export function buildHolidayVehicleViews(
  features: VehicleFeature[],
  now = Date.now()
): HolidayVehicleView[] {
  return features
    .filter((feature) => feature.properties['marker-symbol'] !== 'building')
    .filter((feature) => isHolidayVehicle(feature, now))
    .map((feature) => {
      const route = feature.properties.route || 'Unknown route'
      const headsign =
        feature.properties.headsign ||
        formatStopName(feature.properties.stop || '') ||
        'Unknown destination'
      return {
        id: String(feature.id ?? ''),
        route: getRouteDisplayName(route),
        routeBadgeHtml: getRouteBadgeHtml(route),
        vehicleTypeIcon: getVehicleTypeIcon(route),
        headsign,
        headsignText: formatHeadsign(headsign),
        status: feature.properties.status || '',
        statusText: niceStatus(feature.properties.status || ''),
        stop: formatStopName(feature.properties.stop || ''),
        stopPrefix: vehicleStopPrefix(feature.properties.status || ''),
        lastStop: formatStopName(vehicleLastStop(feature)),
        stopEta: nearbyArrival(feature),
        platformCode:
          feature.properties.status === 'STOPPED_AT'
            ? feature.properties.platform_code || undefined
            : undefined
      }
    })
    .filter((vehicle) => vehicle.id.length > 0)
}

/**
 * Normalizes alert API responses so downstream code can always work with an
 * array regardless of whether alerts are returned directly or nested under
 * a `data` field.
 *
 * @param data - Unknown API response payload.
 * @returns Array of alert entities, or an empty array when shape is invalid.
 */
export function normalizeAlertsResponse(data: unknown): AlertEntity[] {
  if (Array.isArray(data)) return data as AlertEntity[]
  if (typeof data === 'object' && data !== null && 'data' in data) {
    const nested = (data as { data?: unknown }).data
    return Array.isArray(nested) ? (nested as AlertEntity[]) : []
  }
  return []
}

function toAlertSeverity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function toCountsTotals(data: unknown): CountsTotals {
  const maybeTotals = (data || {}) as Partial<CountsTotals>
  return {
    RL: maybeTotals.RL || 0,
    GL: maybeTotals.GL || 0,
    BL: maybeTotals.BL || 0,
    OL: maybeTotals.OL || 0,
    SL: maybeTotals.SL || 0,
    CR: maybeTotals.CR || 0,
    total: maybeTotals.total || 0
  }
}

export function toAlertView(alert: AlertEntity): AlertView {
  const updatedAtRaw = alert.attributes?.updated_at
  const updatedAtMs = parseAlertTimestamp(updatedAtRaw)
  const updatedAt =
    updatedAtMs === null
      ? ''
      : formatDistanceToNow(updatedAtMs, { addSuffix: true })
  const routes = buildAlertRoutes(alert.attributes?.informed_entity || [])
  return {
    routeBadgesHtml: getRouteBadgesHtml(
      routes.map((route) => route.id),
      alertRouteLabel
    ),
    id: alert.id || `${alert.attributes?.header || 'alert'}-${updatedAt}`,
    header: alert.attributes?.header || 'Alert',
    effect: alert.attributes?.effect || '',
    updatedAt,
    severity: toAlertSeverity(alert.attributes?.severity),
    updatedAtMs,
    informedEntities: alert.attributes?.informed_entity || [],
    routes,
    routeHighlight: getAlertRouteHighlight(
      alert.attributes?.informed_entity || []
    )
  }
}

async function fetchAndPopulateCounts(vehiclesUrl: string): Promise<void> {
  const state = getUiStoreState()

  try {
    const response = await fetch(`${vehiclesUrl}/vehicles/counts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    if (!data.success || !data.counts) throw new Error('Invalid response')

    const { rows } = buildCountsRows(data.counts as CountsByType)
    setCountsRows(state, rows, toCountsTotals(data.totals_by_line))
  } catch (error) {
    console.error('Failed to fetch vehicle counts:', error)
    setCountsError(state, 'Failed to load counts')
  }
}

async function fetchAndPopulateAlerts(vehiclesUrl: string): Promise<void> {
  const state = getUiStoreState()

  try {
    const response = await fetch(`${vehiclesUrl}/alerts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    const alerts = normalizeAlertsResponse(data)
    setAlertsItems(state, alerts.map(toAlertView))
  } catch (error) {
    console.error('Failed to fetch alerts:', error)
    setAlertsError(state, 'Failed to load alerts')
  }
}

function initCountsModal(vehiclesUrl: string): void {
  let countsLoaded = false
  for (const id of [
    'counts-button',
    'holiday-trains-button',
    'pride-trains-button'
  ]) {
    bindDialogTrigger(id, 'countsOpen', () => {
      if (countsLoaded) return
      countsLoaded = true
      void fetchAndPopulateCounts(vehiclesUrl)
    })
  }
}

function initAlertsModal(vehiclesUrl: string): void {
  void fetchAndPopulateAlerts(vehiclesUrl)
  for (const id of ['alerts-button', 'service-change-chip']) {
    bindDialogTrigger(id, 'alertsOpen', () => {
      void fetchAndPopulateAlerts(vehiclesUrl)
    })
  }
}

export function initDashboardModals(vehiclesUrl: string): void {
  initDialogs()

  bindDialogTrigger('info-button', 'infoOpen')
  bindDialogTrigger('display-button', 'displayOpen')
  bindDialogTrigger('theme-button', 'themeOpen')
  initCountsModal(vehiclesUrl)
  initAlertsModal(vehiclesUrl)
}

/** Open a search-selected alert without retaining a route filter that hides it. */
export function openAlert(id: string): void {
  getUiStoreState().alerts.selectedRoute = ''
  openDialog('alertsOpen')
  void Alpine.nextTick().then(() => {
    const card = Array.from(
      document.querySelectorAll<HTMLElement>('#alerts-list [data-alert-id]')
    ).find((element) => element.dataset.alertId === id)
    card?.focus({ preventScroll: true })
    card?.scrollIntoView({ block: 'center' })
  })
}
