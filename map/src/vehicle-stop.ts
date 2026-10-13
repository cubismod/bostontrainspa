import type { VehicleFeature } from './types'

/** Keep the previous observed stop as a vehicle advances along its route. */
export function retainLastStop(
  feature: VehicleFeature,
  previous?: VehicleFeature
): VehicleFeature {
  if (!previous) return feature
  const current = feature.properties
  const old = previous.properties
  if (current.route !== old.route || current.direction !== old.direction) {
    const { last_stop: _lastStop, ...properties } = current
    return { ...feature, properties }
  }
  const lastStop =
    current.last_stop ||
    (current.stop && old.stop && current.stop !== old.stop
      ? old.stop
      : old.last_stop)
  if (!lastStop || lastStop === current.stop) return feature
  return { ...feature, properties: { ...current, last_stop: lastStop } }
}

export function vehicleStopPrefix(status: string): string {
  if (status === 'STOPPED_AT') return 'Stopped at'
  if (status === 'INCOMING_AT') return 'Arriving at'
  if (status === 'IN_TRANSIT_TO') return 'In Transit to'
  return 'Next stop is'
}

export function vehicleLastStop(feature: VehicleFeature): string {
  const { status, stop, last_stop: lastStop } = feature.properties
  return stop &&
    lastStop &&
    lastStop !== stop &&
    (status === 'IN_TRANSIT_TO' || status === 'INCOMING_AT')
    ? lastStop
    : ''
}

/** Abbreviate stop names for display while retaining the feed's original names. */
export function formatStopName(name: string): string {
  return name.replace(/\bMassachusetts\b/gi, 'Mass.')
}
