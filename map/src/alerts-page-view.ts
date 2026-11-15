import { formatDistance } from 'date-fns'

import {
  buildAlertRoutes,
  alertRouteLabel,
  getAlertRouteHighlight,
  parseAlertTimestamp,
  ROUTE_TYPES,
  type Alert,
  type AlertInformedEntity
} from './alerts'
import { isBusRoute } from './route-classification'
import { getRouteBadgesHtml } from './utils'

/** Transit mode filters offered by the standalone alerts page. */
export type AlertMode =
  'light_rail' | 'heavy_rail' | 'commuter_rail' | 'bus' | 'ferry' | 'system'

/** Sort keys offered by the standalone alerts page. */
export type AlertsPageSortKey = 'time' | 'route'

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

/** One alert flattened for the standalone page's filters and cards. */
export interface AlertsPageItem {
  id: string
  header: string
  description: string
  effect: string
  effectLabel: string
  updatedAt: string
  updatedAtMs: number | null
  routes: Array<{ id: string; label: string; color: string }>
  routeBadgesHtml: string
  routeHighlight: string
  modes: AlertMode[]
  modeLabels: string[]
  directionIds: number[]
  affectedStopsLabel: string
  affectedStops: string[]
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

interface ParsedAlertDescription {
  description: string
  affectedStopsLabel: string
  affectedStops: string[]
}

/** Splits a rider-facing affected-stations block from the alert description. */
function parseAlertDescription(description: string): ParsedAlertDescription {
  const lines = description.replace(/\r\n?/g, '\n').split('\n')
  const headingPattern = /^\s*affected\s+(stations?|stops?)\s*:\s*(.*)$/i
  const headingIndex = lines.findIndex((line) => headingPattern.test(line))
  if (headingIndex === -1) {
    return {
      description: lines.join('\n').trim(),
      affectedStopsLabel: '',
      affectedStops: []
    }
  }

  const heading = lines[headingIndex].match(headingPattern)!
  const affectedStopsLabel = /^station/i.test(heading[1])
    ? 'Affected stations'
    : 'Affected stops'
  const stopLines = heading[2] ? [heading[2]] : []
  let endIndex = headingIndex + 1
  while (endIndex < lines.length && lines[endIndex].trim() !== '') {
    if (/^\s*[A-Za-z][^:]{1,60}:\s*$/.test(lines[endIndex])) break
    stopLines.push(lines[endIndex])
    endIndex += 1
  }

  const affectedStops = Array.from(
    new Set(
      stopLines.flatMap((line) =>
        line
          .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
          .split(/\s*(?:,|;|•)\s*/)
          .map((stop) => stop.replace(/[.;,]+$/, '').trim())
          .filter(Boolean)
      )
    )
  )
  const remainingLines = [
    ...lines.slice(0, headingIndex),
    ...lines.slice(endIndex)
  ]
  const cleanedDescription = remainingLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return {
    description: cleanedDescription,
    affectedStopsLabel: affectedStops.length ? affectedStopsLabel : '',
    affectedStops
  }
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
  now: number = Date.now(),
  stopNames: ReadonlyMap<string, string> = new Map()
): AlertsPageItem {
  const attributes = alert.attributes
  const entities = attributes.informed_entity || []
  const updatedAtMs = parseAlertTimestamp(attributes.updated_at)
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
  const modeLabels = effectiveModes.map((mode) => ALERT_MODE_LABELS[mode])
  const header =
    attributes.header || attributes.short_header || 'Service update'
  const parsedDescription = parseAlertDescription(attributes.description || '')
  const { description } = parsedDescription
  const stopEntities = entities.filter((entity) => entity.stop)
  const affectedStops =
    parsedDescription.affectedStops.length > 0
      ? parsedDescription.affectedStops
      : Array.from(
          new Set(
            stopEntities.flatMap((entity) => {
              const name = entity.stop ? stopNames.get(entity.stop) : undefined
              return name ? [name] : []
            })
          )
        )
  const affectedStopsLabel =
    parsedDescription.affectedStopsLabel ||
    (affectedStops.length > 0
      ? stopEntities.length > 0 &&
        stopEntities.every((entity) => modeForEntity(entity) === 'bus')
        ? 'Affected stops'
        : 'Affected stations'
      : '')
  const searchText = [
    header,
    attributes.short_header || '',
    attributes.service_effect || '',
    description,
    effectLabel,
    ...affectedStops,
    ...routes.map((route) => route.label),
    ...modeLabels
  ]
    .join(' ')
    .toLowerCase()

  return {
    id: alert.id,
    header,
    description,
    effect,
    effectLabel,
    updatedAt:
      updatedAtMs === null
        ? ''
        : formatDistance(updatedAtMs, now, { addSuffix: true }),
    updatedAtMs,
    routes,
    routeBadgesHtml: getRouteBadgesHtml(
      routes.map((route) => route.id),
      alertRouteLabel
    ),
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
    affectedStopsLabel,
    affectedStops,
    url: attributes.url || '',
    searchText
  }
}
