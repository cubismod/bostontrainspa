import type { Alert } from './alerts'
import type { MapStop } from './stops'
import type { VehicleFeature } from './types'

/** Premium parking notices never change the stop marker; other high severity alerts do. */
export function isHighSeverityStopAlert(alert: Alert): boolean {
  const { header, severity } = alert.attributes
  if (/premium parking/i.test(header)) return false
  return Number.isInteger(severity) && severity >= 7 && severity <= 9
}

/** Stop popups include alerts of every severity during an active period. */
export function getActiveStopAlerts(
  alerts: Alert[],
  now = Date.now()
): Alert[] {
  return alerts.filter(({ attributes: a }) => {
    if (!a?.informed_entity?.some((entity) => entity.stop)) return false
    return (
      !a.active_period?.length ||
      a.active_period.some(
        (period) =>
          (!period.start || Date.parse(period.start) <= now) &&
          (!period.end || Date.parse(period.end) > now)
      )
    )
  })
}

/** Match station or observed platform IDs, respecting the stop's visible routes. */
export function getStopAlerts(
  stop: MapStop,
  alerts: Alert[],
  features: VehicleFeature[] | Map<string, string>
): Alert[] {
  if (!alerts.length) return []
  const parents =
    features instanceof Map
      ? features
      : new Map(
          features.flatMap(({ properties: p }) =>
            p.stop_id && p.parent_stop_id ? [[p.stop_id, p.parent_stop_id]] : []
          )
        )
  return getActiveStopAlerts(alerts).filter((alert) =>
    alert.attributes.informed_entity.some(
      (entity) =>
        !!entity.stop &&
        (entity.stop === stop.id || parents.get(entity.stop) === stop.id) &&
        (!entity.route || stop.routes.includes(entity.route))
    )
  )
}
