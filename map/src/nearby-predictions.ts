import type { VehicleFeature } from './types'

interface Resource {
  id: string
  type: string
  attributes: {
    arrival_time?: string | null
    departure_time?: string | null
    status?: string | null
    schedule_relationship?: string | null
    platform_code?: string | null
    type?: number
  }
  relationships?: Record<string, { data: { id: string } | null }>
}

export interface PredictionResponse {
  data: Resource[]
  included?: Resource[]
}

const departureClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit'
})

// https://www.mbta.com/developers/real-time-display-guidelines
export function nearbyArrival(
  feature: VehicleFeature,
  response: PredictionResponse,
  now = Date.now()
): string {
  const stopId = feature.properties.stop_id
  if (!stopId) return ''
  const predictions = response.data.filter(
    (prediction) =>
      prediction.relationships?.vehicle?.data?.id === String(feature.id) &&
      [stopId, feature.properties.parent_stop_id].includes(
        prediction.relationships?.stop?.data?.id
      ) &&
      !['CANCELED', 'CANCELLED', 'SKIPPED'].includes(
        prediction.attributes.schedule_relationship || ''
      )
  )
  predictions.sort(
    (a, b) =>
      Date.parse(a.attributes.departure_time || '') -
      Date.parse(b.attributes.departure_time || '')
  )
  const prediction = predictions[0]
  if (!prediction) return ''
  const attrs = prediction.attributes
  const routeId = prediction.relationships?.route?.data?.id
  const route = response.included?.find(
    (item) => item.type === 'route' && item.id === routeId
  )
  const mode = route?.attributes.type
  const subway = mode === 0 || mode === 1
  const bus = mode === 3
  const commuterRail = mode === 2
  const displayTime = Date.parse(
    (commuterRail
      ? attrs.departure_time
      : attrs.arrival_time || attrs.departure_time) || ''
  )
  if (displayTime - now > 10 * 60 * 1000) return ''
  if (subway && attrs.status) return attrs.status
  if (!attrs.departure_time) return ''
  const departure = Date.parse(attrs.departure_time)
  const arrival = Date.parse(attrs.arrival_time || attrs.departure_time)
  if (!Number.isFinite(arrival) || !Number.isFinite(departure)) return ''
  const seconds = (arrival - now) / 1000
  if (subway && seconds < 0) return ''
  if (departure < now) return ''
  if ((subway || bus) && seconds <= 30) return bus ? 'Now' : 'Arriving'
  if (subway && feature.properties.status === 'STOPPED_AT' && seconds <= 90) {
    return 'Boarding'
  }
  if (commuterRail) {
    const stop = response.included?.find(
      (item) => item.type === 'stop' && item.id === stopId
    )
    const track = stop?.attributes.platform_code
    return [
      departureClock.format(departure),
      attrs.status,
      track ? `Track ${track}` : ''
    ]
      .filter(Boolean)
      .join(' · ')
  }
  const minutes = Math.max(1, Math.round(seconds / 60))
  return `${minutes} min`
}

export async function fetchNearbyPredictions(
  stopIds: string[],
  signal: AbortSignal
): Promise<PredictionResponse> {
  const url = new URL('https://api-v3.mbta.com/predictions')
  url.searchParams.set('filter[stop]', stopIds.join(','))
  url.searchParams.set('include', 'route,stop')
  url.searchParams.set('page[limit]', '1000')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Nearby predictions unavailable')
  return (await response.json()) as PredictionResponse
}
