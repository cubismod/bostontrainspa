import { formatDistance } from 'date-fns'

import {
  buildAlertRoutes,
  getAlertRouteHighlight,
  parseAlertTimestamp,
  ROUTE_TYPES,
  type Alert,
  type AlertInformedEntity
} from './alerts'
import { isBusRoute } from './route-classification'

/** Transit mode filters offered by the standalone alerts page. */
export type AlertMode =
  'light_rail' | 'heavy_rail' | 'commuter_rail' | 'bus' | 'ferry' | 'system'

/** Grouped MBTA alert severity, used for the severity filter and badges. */
export type AlertSeverityBand = 'critical' | 'major' | 'moderate' | 'minor'

/** Sort keys offered by the standalone alerts page. */
export type AlertsPageSortKey = 'time' | 'severity' | 'route' | 'ends'

/** Display order for mode filters, most frequent rider modes first. */
export const ALERT_MODE_ORDER: AlertMode[] = [
  'heavy_rail',
  'light_rail',
  'bus',
  'commuter_rail',
  'ferry'
]

export const ALERT_MODE_LABELS: Record<AlertMode, string> = {
  light_rail: 'Light rail',
  heavy_rail: 'Subway',
  commuter_rail: 'Commuter rail',
  bus: 'Bus',
  ferry: 'Ferry',
  system: 'Systemwide'
}

/** Display order for severity filters, most urgent first. */
export const ALERT_SEVERITY_BANDS: AlertSeverityBand[] = [
  'critical',
  'major',
  'moderate',
  'minor'
]

export const ALERT_SEVERITY_LABELS: Record<AlertSeverityBand, string> = {
  critical: 'Critical',
  major: 'Major',
  moderate: 'Moderate',
  minor: 'Minor'
}

export const ALERT_EFFECT_LABELS: Record<string, string> = {
  NO_SERVICE: 'No service',
  REDUCED_SERVICE: 'Reduced service',
  SIGNIFICANT_DELAYS: 'Significant delays',
  DETOUR: 'Detour',
  ADDITIONAL_SERVICE: 'Additional service',
  MODIFIED_SERVICE: 'Modified service',
  OTHER_EFFECT: 'Service change',
  UNKNOWN_EFFECT: 'Service notice',
  NO_EFFECT: 'Notice',
  ACCESSIBILITY_ISSUE: 'Accessibility issue',
  STOP_MOVED: 'Stop moved',
  SHUTTLE: 'Shuttle',
  DELAY: 'Delay',
  STOP_CLOSURE: 'Stop closure',
  STATION_CLOSURE: 'Station closure',
  ELEVATOR_CLOSURE: 'Elevator closure',
  ESCALATOR_CLOSURE: 'Escalator closure',
  PARKING_CLOSURE: 'Parking closure',
  BOARDING_CHANGE: 'Boarding change',
  BICYCLE_CLOSURE: 'Bicycle restriction',
  SNOW_ROUTE: 'Snow route',
  TRIP_CANCELLED: 'Trip canceled',
  TRIP_CANCELLED_EFFECT: 'Trip canceled'
}

export const ALERT_CAUSE_LABELS: Record<string, string> = {
  UNKNOWN_CAUSE: 'Cause unknown',
  OTHER_CAUSE: 'Other cause',
  TECHNICAL_PROBLEM: 'Mechanical issue',
  STRIKE: 'Labor action',
  DEMONSTRATION: 'Demonstration',
  ACCIDENT: 'Accident',
  HOLIDAY: 'Holiday schedule',
  WEATHER: 'Weather',
  MAINTENANCE: 'Maintenance',
  CONSTRUCTION: 'Construction',
  POLICE_ACTIVITY: 'Police activity',
  MEDICAL_EMERGENCY: 'Medical emergency'
}

/** One alert flattened for the standalone page's filters and cards. */
export interface AlertsPageItem {
  id: string
  header: string
  description: string
  serviceEffect: string
  effect: string
  effectLabel: string
  cause: string
  causeLabel: string
  severity: number | null
  severityLabel: string
  severityBand: AlertSeverityBand | null
  updatedAt: string
  updatedAtMs: number | null
  startMs: number | null
  activeUntilMs: number | null
  timeframeText: string
  endsSoon: boolean
  endsInText: string
  routes: Array<{ id: string; label: string; color: string }>
  routeHighlight: string
  modes: AlertMode[]
  modeLabels: string[]
  directionIds: number[]
  stopCount: number
  tripCount: number
  url: string
  searchText: string
}

const MODE_BY_ROUTE_TYPE: Record<number, AlertMode> = {
  [ROUTE_TYPES.LIGHT_RAIL]: 'light_rail',
  [ROUTE_TYPES.HEAVY_RAIL]: 'heavy_rail',
  [ROUTE_TYPES.COMMUTER_RAIL]: 'commuter_rail',
  [ROUTE_TYPES.BUS]: 'bus',
  [ROUTE_TYPES.FERRY]: 'ferry'
}

// Alerts sometimes omit route_type; infer the mode from the route id instead.
function inferMode(route: string): AlertMode | null {
  if (route === 'Mattapan' || route.startsWith('Green')) return 'light_rail'
  if (['Red', 'Orange', 'Blue'].includes(route)) return 'heavy_rail'
  if (route === 'CR' || route.startsWith('CR-')) return 'commuter_rail'
  if (route.startsWith('Boat-')) return 'ferry'
  if (isBusRoute(route)) return 'bus'
  return null
}

function modeForEntity(entity: AlertInformedEntity): AlertMode | null {
  const byType =
    entity.route_type === undefined
      ? undefined
      : MODE_BY_ROUTE_TYPE[entity.route_type]
  return byType ?? (entity.route ? inferMode(entity.route) : null)
}

/** Groups an MBTA severity score into a display band. */
export function alertSeverityBand(
  severity: number | null
): AlertSeverityBand | null {
  if (severity === null || !Number.isFinite(severity) || severity < 1) {
    return null
  }
  if (severity >= 8) return 'critical'
  if (severity >= 6) return 'major'
  if (severity >= 4) return 'moderate'
  return 'minor'
}

/** Turns GTFS effect codes into rider-facing labels, with a readable fallback. */
export function formatAlertEffect(effect: string): string {
  if (!effect) return 'Service notice'
  const known = ALERT_EFFECT_LABELS[effect]
  if (known) return known
  return effect
    .toLowerCase()
    .split('_')
    .filter((word) => word.length > 0)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

/** Turns GTFS cause codes into rider-facing labels. */
export function formatAlertCause(cause?: string | null): string {
  if (!cause) return ''
  return ALERT_CAUSE_LABELS[cause] || formatAlertEffect(cause)
}

const BOSTON_TIME_ZONE = 'America/New_York'
const alertDayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: BOSTON_TIME_ZONE,
  month: 'short',
  day: 'numeric'
})
const alertClockFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: BOSTON_TIME_ZONE,
  hour: 'numeric',
  minute: '2-digit'
})

function formatAlertMoment(timestamp: number, now: number): string {
  // Times read as Boston local time so riders across time zones see the
  // schedule the MBTA publishes, matching the nearby page's clock.
  const sameDay =
    alertDayFormat.format(timestamp) === alertDayFormat.format(now)
  return sameDay
    ? alertClockFormat.format(timestamp)
    : `${alertDayFormat.format(timestamp)}, ${alertClockFormat.format(timestamp)}`
}

/**
 * Describes when an alert takes effect, folding multiple active periods into
 * the overall window.
 *
 * @param startMs - Earliest start of the alert's active periods.
 * @param endMs - Latest end of the alert's active periods.
 * @param now - Reference time in epoch milliseconds.
 * @returns Rider-facing timeframe text, or an empty string when unknown.
 */
export function formatAlertTimeframe(
  startMs: number | null,
  endMs: number | null,
  now: number
): string {
  if (endMs !== null) {
    if (endMs <= now) {
      return `Ended ${formatDistance(endMs, now, { addSuffix: true })}`
    }
    return `In effect until ${formatAlertMoment(endMs, now)}`
  }
  if (startMs !== null) {
    return `In effect since ${formatAlertMoment(startMs, now)}`
  }
  return ''
}

/**
 * Flattens one alerts-feed entry into the view model the page renders.
 *
 * @param alert - Raw alert entity from the MBTA alerts feed.
 * @param now - Reference time in epoch milliseconds.
 * @returns Display fields, filter keys and ordering timestamps.
 */
export function toAlertsPageItem(
  alert: Alert,
  now: number = Date.now()
): AlertsPageItem {
  const attributes = alert.attributes
  const entities = attributes.informed_entity || []
  const severity =
    typeof attributes.severity === 'number' &&
    Number.isFinite(attributes.severity)
      ? attributes.severity
      : null
  const severityBand = alertSeverityBand(severity)
  const updatedAtMs = parseAlertTimestamp(attributes.updated_at)
  const starts = (attributes.active_period || [])
    .map((period) => parseAlertTimestamp(period.start))
    .filter((value): value is number => value !== null)
  const ends = (attributes.active_period || [])
    .map((period) => parseAlertTimestamp(period.end))
    .filter((value): value is number => value !== null)
  const startMs = starts.length ? Math.min(...starts) : null
  const endMs = ends.length ? Math.max(...ends) : null
  const endsSoon = endMs !== null && endMs > now && endMs - now <= 3_600_000
  const routes = buildAlertRoutes(entities)
  const modes = Array.from(
    new Set(
      entities
        .map(modeForEntity)
        .filter((mode): mode is AlertMode => mode !== null)
    )
  )
  const effectiveModes = modes.length ? modes : (['system'] as AlertMode[])
  const effect = attributes.effect || ''
  const effectLabel = formatAlertEffect(effect)
  const cause = attributes.cause || ''
  const causeLabel = formatAlertCause(cause)
  const modeLabels = effectiveModes.map((mode) => ALERT_MODE_LABELS[mode])
  const header =
    attributes.header || attributes.short_header || 'Service update'
  const description = (attributes.description || '')
    .replace(/\r\n/g, '\n')
    .trim()
  const endsInText = endsSoon
    ? `Ends in ${Math.max(1, Math.round((endMs - now) / 60_000))} min`
    : ''
  const searchText = [
    header,
    attributes.short_header || '',
    attributes.service_effect || '',
    description,
    effectLabel,
    causeLabel,
    ...routes.map((route) => route.label),
    ...modeLabels
  ]
    .join(' ')
    .toLowerCase()

  return {
    id: alert.id,
    header,
    description,
    serviceEffect: attributes.service_effect || '',
    effect,
    effectLabel,
    cause,
    causeLabel,
    severity,
    severityLabel: severityBand
      ? ALERT_SEVERITY_LABELS[severityBand]
      : 'Notice',
    severityBand,
    updatedAt:
      updatedAtMs === null
        ? ''
        : formatDistance(updatedAtMs, now, { addSuffix: true }),
    updatedAtMs,
    startMs,
    activeUntilMs: endMs,
    timeframeText: formatAlertTimeframe(startMs, endMs, now),
    endsSoon,
    endsInText,
    routes,
    routeHighlight: getAlertRouteHighlight(entities),
    modes: effectiveModes,
    modeLabels,
    directionIds: Array.from(
      new Set(
        entities.flatMap((entity) =>
          typeof entity.direction_id === 'number' ? [entity.direction_id] : []
        )
      )
    ),
    stopCount: new Set(
      entities.flatMap((entity) => (entity.stop ? [entity.stop] : []))
    ).size,
    tripCount: new Set(
      entities.flatMap((entity) => (entity.trip ? [entity.trip] : []))
    ).size,
    url: attributes.url || '',
    searchText
  }
}
