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

export function formatAlertForPopup(alert: Alert): string {
  const { header, severity } = alert.attributes
  const severityClass = alertSeverityToClass(severity)
  const bgColors: Record<string, string> = {
    'severity-1': 'bg-blue-100',
    'severity-2': 'bg-blue-100',
    'severity-3': 'bg-blue-100',
    'severity-4': 'bg-yellow-100',
    'severity-5': 'bg-yellow-100',
    'severity-6': 'bg-orange-100',
    'severity-7': 'bg-orange-200',
    'severity-8': 'bg-red-100',
    'severity-9': 'bg-red-200',
    'severity-default': 'bg-gray-100'
  }
  const borderColors: Record<string, string> = {
    'severity-1': 'border-blue-300',
    'severity-2': 'border-blue-300',
    'severity-3': 'border-blue-300',
    'severity-4': 'border-yellow-400',
    'severity-5': 'border-yellow-400',
    'severity-6': 'border-orange-400',
    'severity-7': 'border-orange-500',
    'severity-8': 'border-red-400',
    'severity-9': 'border-red-500',
    'severity-default': 'border-gray-300'
  }
  const textColors: Record<string, string> = {
    'severity-1': 'text-blue-800',
    'severity-2': 'text-blue-800',
    'severity-3': 'text-blue-800',
    'severity-4': 'text-yellow-800',
    'severity-5': 'text-yellow-800',
    'severity-6': 'text-orange-800',
    'severity-7': 'text-orange-900',
    'severity-8': 'text-red-800',
    'severity-9': 'text-red-900',
    'severity-default': 'text-gray-800'
  }
  const bg = bgColors[severityClass] || 'bg-gray-100'
  const border = borderColors[severityClass] || 'border-gray-300'
  const text = textColors[severityClass] || 'text-gray-800'
  return `<div class="alert-item ${bg} ${border} border-l-4 p-2 my-1 text-sm ${text}">${header}</div>`
}

export function alertSeverityToClass(severity: number): string {
  const validSeverities = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  if (validSeverities.includes(severity)) {
    return `severity-${severity}`
  }
  return 'severity-default'
}

let cachedAlerts: Alert[] = []
let alertsFetchTime = 0
const ALERTS_CACHE_TTL = 60000

export async function getAlertsWithCache(baseUrl: string): Promise<Alert[]> {
  const now = Date.now()
  if (cachedAlerts.length && now - alertsFetchTime < ALERTS_CACHE_TTL) {
    return cachedAlerts
  }
  cachedAlerts = await fetchAlerts(baseUrl)
  alertsFetchTime = now
  return cachedAlerts
}
