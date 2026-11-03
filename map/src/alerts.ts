import { sanitizePopupFragmentHtml, sanitizePopupText } from './popup-sanitizer'
import { getRouteDisplayName, return_colors } from './utils'
import { isBusRoute } from './route-classification'

export interface AlertActivePeriod {
  start?: string | null
  end?: string | null
}

export interface AlertInformedEntity {
  route_type?: number
  route?: string
  stop?: string
  direction_id?: number
  activities?: string[]
  trip?: string
}

export interface Alert {
  id: string
  attributes: {
    header: string
    effect: string
    severity: number
    short_header?: string
    description?: string | null
    cause?: string
    service_effect?: string | null
    url?: string | null
    timeframe?: string | null
    created_at?: string
    updated_at?: string
    active_period?: AlertActivePeriod[]
    informed_entity: AlertInformedEntity[]
  }
}

/** Alert list sort keys exposed by the dashboard modal. */
export type AlertSortKey = 'severity' | 'time'

/** Sort direction for the alert list. `desc` is "most severe"/"newest" first. */
export type AlertSortDirection = 'asc' | 'desc'

/**
 * Parses an MBTA alert timestamp into epoch milliseconds.
 *
 * @param value - ISO timestamp from the alerts feed.
 * @returns Epoch milliseconds, or `null` when absent or unparseable.
 */
export function parseAlertTimestamp(value?: string | null): number | null {
  if (!value) return null
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

// MBTA uses the GTFS route_type values for informed entities.
export const ROUTE_TYPES = {
  LIGHT_RAIL: 0,
  HEAVY_RAIL: 1,
  COMMUTER_RAIL: 2,
  BUS: 3,
  FERRY: 4
} as const

export function getAlertRouteHighlight(
  entities: Alert['attributes']['informed_entity']
): string {
  const colors = new Set<string>()
  for (const entity of entities) {
    if (entity.route) {
      const color = return_colors(entity.route)
      if (color !== '#3e2426') colors.add(color)
      else if (isBusRoute(entity.route)) colors.add('#FFFF00')
    } else {
      // Heavy rail alone does not identify a line color.
      const modeColors: Record<number, string> = {
        [ROUTE_TYPES.LIGHT_RAIL]: return_colors('Green'),
        [ROUTE_TYPES.COMMUTER_RAIL]: return_colors('CR'),
        [ROUTE_TYPES.BUS]: '#FFFF00',
        [ROUTE_TYPES.FERRY]: return_colors('Boat')
      }
      const color = modeColors[entity.route_type ?? -1]
      if (color) colors.add(color)
    }
  }
  const unique = Array.from(colors)
  if (unique.length === 0) return ''
  const stops = unique.map(
    (color, index) =>
      `${color} ${(index / unique.length) * 100}% ${((index + 1) / unique.length) * 100}%`
  )
  return `linear-gradient(180deg, ${stops.join(', ')})`
}

/** Human-readable label for a route id from an alert entity. */
export function alertRouteLabel(id: string): string {
  return /^\d+$/.test(id) ? `Bus ${id}` : getRouteDisplayName(id)
}

/**
 * Builds the deduplicated route chips for an alert, with the same labels and
 * colors the map popups use.
 *
 * @param entities - Informed entities from the alerts feed.
 * @returns One chip per named route, in feed order.
 */
export function buildAlertRoutes(
  entities: Alert['attributes']['informed_entity']
): Array<{ id: string; label: string; color: string }> {
  return Array.from(
    new Set(entities.flatMap((entity) => (entity.route ? [entity.route] : []))),
    (id) => ({
      id,
      label: alertRouteLabel(id),
      color:
        return_colors(id) !== '#3e2426'
          ? return_colors(id)
          : /^\d+$/.test(id)
            ? '#FFFF00'
            : '#b5c0cf'
    })
  )
}

export function alertAffectsRoute(
  entities: Alert['attributes']['informed_entity'],
  route: string
): boolean {
  if (!route) return true
  const routeType =
    route === 'Mattapan' || route.startsWith('Green')
      ? ROUTE_TYPES.LIGHT_RAIL
      : ['Red', 'Orange', 'Blue'].includes(route)
        ? ROUTE_TYPES.HEAVY_RAIL
        : route === 'CR' || route.startsWith('CR-')
          ? ROUTE_TYPES.COMMUTER_RAIL
          : route.startsWith('Boat-')
            ? ROUTE_TYPES.FERRY
            : isBusRoute(route)
              ? ROUTE_TYPES.BUS
              : undefined
  return entities.some((entity) => {
    if (entity.route) {
      return (
        entity.route === route ||
        (entity.route === 'Green' && route.startsWith('Green-')) ||
        (route === 'Green' && entity.route.startsWith('Green-')) ||
        (entity.route === 'CR' && route.startsWith('CR-')) ||
        (route === 'CR' && entity.route.startsWith('CR-'))
      )
    }
    return entity.route_type === undefined || entity.route_type === routeType
  })
}

export async function fetchAlerts(baseUrl: string): Promise<Alert[]> {
  try {
    const res = await fetch(`${baseUrl}/alerts`)
    if (!res.ok) return []
    const data = await res.json()
    return data.data || []
  } catch {
    return []
  }
}

export function getAlertsForRoute(alerts: Alert[], route: string): Alert[] {
  if (!alerts.length || !route) return []

  return alerts.filter((alert) =>
    alertAffectsRoute(alert.attributes.informed_entity, route)
  )
}

/**
 * Renders one alert into styled HTML for marker popups, mapping MBTA severity
 * levels into Tailwind utility classes with sensible fallbacks.
 *
 * @param alert - Alert to render.
 * @returns HTML fragment for popup insertion.
 */
export function formatAlertForPopup(alert: Alert): string {
  const { header, severity } = alert.attributes
  const firstSentence = header.match(/^[^.!?]*[.!?]/)
  const truncated = firstSentence ? firstSentence[0].trim() : header
  const safeHeader = sanitizePopupText(truncated)
  const severityClass = alertSeverityToClass(severity)
  const bgColors: Record<string, string> = {
    'severity-1': 'bg-sky-200',
    'severity-2': 'bg-sky-200',
    'severity-3': 'bg-sky-200',
    'severity-4': 'bg-amber-200',
    'severity-5': 'bg-amber-200',
    'severity-6': 'bg-orange-200',
    'severity-7': 'bg-orange-300',
    'severity-8': 'bg-rose-200',
    'severity-9': 'bg-rose-300',
    'severity-default': 'bg-slate-200'
  }
  const borderColors: Record<string, string> = {
    'severity-1': 'border-sky-500',
    'severity-2': 'border-sky-500',
    'severity-3': 'border-sky-500',
    'severity-4': 'border-amber-500',
    'severity-5': 'border-amber-500',
    'severity-6': 'border-orange-500',
    'severity-7': 'border-orange-600',
    'severity-8': 'border-rose-500',
    'severity-9': 'border-rose-600',
    'severity-default': 'border-slate-400'
  }
  const textColors: Record<string, string> = {
    'severity-1': 'text-sky-950',
    'severity-2': 'text-sky-950',
    'severity-3': 'text-sky-950',
    'severity-4': 'text-amber-950',
    'severity-5': 'text-amber-950',
    'severity-6': 'text-orange-950',
    'severity-7': 'text-orange-950',
    'severity-8': 'text-rose-950',
    'severity-9': 'text-rose-950',
    'severity-default': 'text-slate-900'
  }
  const bg = bgColors[severityClass] || 'bg-slate-200'
  const border = borderColors[severityClass] || 'border-slate-400'
  const text = textColors[severityClass] || 'text-slate-900'
  return sanitizePopupFragmentHtml(
    `<div class="alert-item ${bg} ${border} border-l-4 p-2 my-1 text-sm ${text}">${safeHeader}</div>`
  )
}

export function alertSeverityToClass(severity: number): string {
  const validSeverities = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  if (validSeverities.includes(severity)) {
    return `severity-${severity}`
  }
  return 'severity-default'
}
