import { formatDistanceToNow } from 'date-fns'
import {
  getUiStoreState,
  setAlertsError,
  setAlertsItems,
  setCountsError,
  setCountsRows,
  type AlertView,
  type CountsRow,
  type CountsTotals,
  type PrideVehicleView
} from './ui-store'
import { bindDialogTrigger, initDialogs } from './dialogs'
import { isPrideVehicle } from './markers'
import { getRouteDisplayName, niceStatus, return_colors } from './utils'
import type { VehicleFeature } from './types'
import { getAlertRouteHighlight, type Alert } from './alerts'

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
  bus: 'Bus'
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
  features: VehicleFeature[]
): PrideVehicleView[] {
  return features
    .filter((feature) => feature.properties['marker-symbol'] !== 'building')
    .filter(isPrideVehicle)
    .map((feature) => ({
      id: String(feature.id ?? ''),
      route: getRouteDisplayName(feature.properties.route || 'Unknown route'),
      headsign:
        feature.properties.headsign ||
        feature.properties.stop ||
        'Unknown destination',
      status: niceStatus(feature.properties.status || '')
    }))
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

export function getSeverityMeta(severity: number): {
  styles: string
  text: string
} {
  if (severity >= 7) {
    return { styles: 'app-alert-card--severe', text: 'Severe' }
  }
  if (severity >= 4) {
    return { styles: 'app-alert-card--warning', text: 'Warning' }
  }
  return { styles: 'app-alert-card--info', text: 'Info' }
}

function formatRelativeAlertTime(timestamp: string): string {
  const parsed = Date.parse(timestamp)
  if (Number.isNaN(parsed)) return ''
  return formatDistanceToNow(parsed, { addSuffix: true })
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
  const severity = alert.attributes?.severity || 0
  const severityMeta = getSeverityMeta(severity)
  const updatedAt = alert.attributes?.updated_at
    ? formatRelativeAlertTime(alert.attributes.updated_at)
    : ''
  return {
    id: alert.id || `${alert.attributes?.header || 'alert'}-${updatedAt}`,
    header: alert.attributes?.header || 'Alert',
    effect: alert.attributes?.effect || '',
    severityText: severityMeta.text,
    severityStyles: severityMeta.styles,
    updatedAt,
    informedEntities: alert.attributes?.informed_entity || [],
    routes: Array.from(
      new Set(
        (alert.attributes?.informed_entity || []).flatMap((entity) =>
          entity.route ? [entity.route] : []
        )
      ),
      (id) => ({
        id,
        label: /^\d+$/.test(id) ? `Bus ${id}` : getRouteDisplayName(id),
        color:
          return_colors(id) !== '#3e2426'
            ? return_colors(id)
            : /^\d+$/.test(id)
              ? '#FFFF00'
              : '#b5c0cf'
      })
    ),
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
  bindDialogTrigger('counts-button', 'countsOpen', () => {
    if (countsLoaded) return
    countsLoaded = true
    void fetchAndPopulateCounts(vehiclesUrl)
  })
}

function initAlertsModal(vehiclesUrl: string): void {
  void fetchAndPopulateAlerts(vehiclesUrl)
  bindDialogTrigger('alerts-button', 'alertsOpen', () => {
    void fetchAndPopulateAlerts(vehiclesUrl)
  })
}

export function initDashboardModals(vehiclesUrl: string): void {
  initDialogs()

  bindDialogTrigger('info-button', 'infoOpen')
  bindDialogTrigger('display-button', 'displayOpen')
  bindDialogTrigger('theme-button', 'themeOpen')
  initCountsModal(vehiclesUrl)
  initAlertsModal(vehiclesUrl)
}
