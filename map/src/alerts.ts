import { sanitizePopupHtml, sanitizePopupText } from './popup-sanitizer'
import { return_colors } from './utils'

export interface Alert {
  id: string
  attributes: {
    header: string
    effect: string
    severity: number
    informed_entity: Array<{
      route_type?: number
      route?: string
      activities?: string[]
    }>
  }
}

export function getAlertRouteHighlight(
  entities: Alert['attributes']['informed_entity']
): string {
  const colors = new Set<string>()
  for (const entity of entities) {
    if (entity.route) {
      const color = return_colors(entity.route)
      if (color !== '#3e2426') colors.add(color)
      else if (/^\d+$/.test(entity.route)) colors.add('#FFFF00')
    } else {
      // Heavy rail alone does not identify a line color.
      const modeColors: Record<number, string> = {
        0: return_colors('Green'),
        2: return_colors('CR'),
        3: '#FFFF00',
        4: return_colors('Boat')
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

export function alertAffectsRoute(
  entities: Alert['attributes']['informed_entity'],
  route: string
): boolean {
  if (!route) return true
  const routeType =
    route === 'Mattapan' || route.startsWith('Green')
      ? 0
      : ['Red', 'Orange', 'Blue'].includes(route)
        ? 1
        : route.startsWith('CR-')
          ? 2
          : route.startsWith('Boat-')
            ? 4
            : /^\d+$/.test(route) || route.startsWith('SL')
              ? 3
              : undefined
  return entities.some((entity) => {
    if (entity.route) {
      return (
        entity.route === route ||
        (entity.route === 'Green' && route.startsWith('Green-')) ||
        (route === 'Green' && entity.route.startsWith('Green-'))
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

  return alerts.filter((alert) => {
    const entities = alert.attributes.informed_entity
    return entities.some((entity) => {
      if (!entity.route) return false
      if (entity.route === route) return true
      if (route.startsWith('CR-') && entity.route === route) return true
      if (route.startsWith('Green') && entity.route === 'Green') return true
      if (route.startsWith('Red') && entity.route === 'Red') return true
      if (route.startsWith('Orange') && entity.route === 'Orange') return true
      if (route.startsWith('Blue') && entity.route === 'Blue') return true
      return entity.route === route
    })
  })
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
  return sanitizePopupHtml(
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
