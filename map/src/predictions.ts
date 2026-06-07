import type {
  MbtaPredictionResource,
  MbtaPredictionsResponse,
  PredictionView,
  StopFeature,
  StopResponse,
  VehicleFeature
} from './types'
import { getHeadsignKey } from './stops'

export type PredictionSummary = {
  eta: string
  time: string
  stopId: string
  routeId: string
  directionId: number | null
  source: 'trip' | 'nearby'
}

const PREDICTION_TTL_MS = 15_000

const cache = new Map<
  string,
  { fetchedAt: number; summary: PredictionSummary | null }
>()
const inFlight = new Map<string, Promise<PredictionSummary | null>>()

function getTripId(feature: VehicleFeature): string {
  return (
    feature.properties.trip_id ||
    feature.properties.trip ||
    feature.properties.tripId ||
    ''
  )
}

function getPredictionTime(prediction: MbtaPredictionResource): string {
  return (
    prediction.attributes?.arrival_time ||
    prediction.attributes?.departure_time ||
    ''
  )
}

function getPredictionTripId(prediction: MbtaPredictionResource): string {
  return prediction.relationships?.trip?.data?.id || ''
}

function getIncludedTripHeadsigns(
  body: MbtaPredictionsResponse
): Map<string, string> {
  const headsigns = new Map<string, string>()
  const included = Array.isArray(body.included) ? body.included : []
  for (const resource of included) {
    if (resource.type !== 'trip' || !resource.id) continue
    const headsign =
      resource.attributes?.headsign?.trim() ||
      resource.attributes?.name?.trim() ||
      ''
    if (headsign) {
      headsigns.set(resource.id, headsign)
    }
  }
  return headsigns
}

function getPredictionHeadsign(
  prediction: MbtaPredictionResource,
  options: {
    includedTripHeadsigns: Map<string, string>
    headsignsByTripId?: Record<string, string>
    headsignsByRouteDirection?: Record<string, string>
    fallbackHeadsign?: string
  }
): string {
  const tripId = getPredictionTripId(prediction)
  if (tripId) {
    const includedHeadsign = options.includedTripHeadsigns.get(tripId)
    if (includedHeadsign) return includedHeadsign
    const fallbackTripHeadsign = options.headsignsByTripId?.[tripId]
    if (fallbackTripHeadsign) return fallbackTripHeadsign
  }

  const routeId = prediction.relationships?.route?.data?.id || ''
  const directionId = prediction.attributes?.direction_id
  if (routeId && typeof directionId === 'number') {
    const routeDirectionHeadsign =
      options.headsignsByRouteDirection?.[getHeadsignKey(routeId, directionId)]
    if (routeDirectionHeadsign) return routeDirectionHeadsign
  }

  return options.fallbackHeadsign || ''
}

export function formatPredictionEta(
  isoTime: string,
  nowMs = Date.now()
): string {
  const targetMs = new Date(isoTime).getTime()
  if (!Number.isFinite(targetMs)) return ''

  const minutes = Math.max(0, Math.round((targetMs - nowMs) / 60_000))
  if (minutes === 0) return 'now'
  if (minutes === 1) return '1 min'
  return `${minutes} min`
}

function routeMatches(
  featureRoute: string | undefined,
  predictionRoute: string
): boolean {
  if (!featureRoute || !predictionRoute) return true
  return (
    featureRoute === predictionRoute ||
    featureRoute.startsWith(predictionRoute) ||
    predictionRoute.startsWith(featureRoute)
  )
}

function vehicleMatches(
  featureId: string | number | undefined,
  predictionVehicleId: string
): boolean {
  if (!featureId || !predictionVehicleId) return false
  return String(featureId) === predictionVehicleId
}

function predictionScore(
  feature: VehicleFeature,
  prediction: MbtaPredictionResource,
  source: PredictionSummary['source']
): number {
  const routeId = prediction.relationships?.route?.data?.id || ''
  const vehicleId = prediction.relationships?.vehicle?.data?.id || ''
  const directionId = prediction.attributes?.direction_id
  let score = 0

  if (vehicleMatches(feature.id, vehicleId)) score += 50
  if (routeMatches(feature.properties.route, routeId)) score += 20
  if (
    typeof feature.properties.direction === 'number' &&
    feature.properties.direction === directionId
  ) {
    score += 10
  }
  if (source === 'trip') score += 5

  return score
}

export function selectPredictionForFeature(
  feature: VehicleFeature,
  predictions: MbtaPredictionResource[],
  source: PredictionSummary['source'],
  nowMs = Date.now()
): PredictionSummary | null {
  const candidates = predictions
    .map((prediction) => {
      const time = getPredictionTime(prediction)
      const timeMs = new Date(time).getTime()
      if (!time || !Number.isFinite(timeMs)) return null
      if (timeMs < nowMs - 60_000) return null

      const routeId = prediction.relationships?.route?.data?.id || ''
      const stopId = prediction.relationships?.stop?.data?.id || ''
      const score = predictionScore(feature, prediction, source)
      if (source === 'nearby' && score <= 0) return null

      return {
        prediction,
        time,
        timeMs,
        routeId,
        stopId,
        score
      }
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.score - a.score || a.timeMs - b.timeMs)

  const best = candidates[0]
  if (!best) return null

  return {
    eta: formatPredictionEta(best.time, nowMs),
    time: best.time,
    stopId: best.stopId,
    routeId: best.routeId,
    directionId: best.prediction.attributes?.direction_id ?? null,
    source
  }
}

function buildPredictionUrl(
  baseUrl: string,
  feature: VehicleFeature
): string | null {
  const url = new URL('/predictions', baseUrl)
  const tripId = getTripId(feature)

  if (!tripId) return null
  url.searchParams.set('trip_id', tripId)
  return url.toString()
}

function buildCoordinatePredictionUrl(
  baseUrl: string,
  latitude: number,
  longitude: number,
  radius: number
): string {
  const url = new URL('/predictions', baseUrl)
  url.searchParams.set('latitude', String(latitude))
  url.searchParams.set('longitude', String(longitude))
  url.searchParams.set('radius', String(radius))
  return url.toString()
}

function getCacheKey(feature: VehicleFeature): string {
  const tripId = getTripId(feature)
  return tripId ? `trip:${tripId}` : ''
}

export function applyPredictionSummary(
  feature: VehicleFeature,
  summary: PredictionSummary | null
): void {
  if (!summary) return
  feature.properties.prediction_eta = summary.eta
  feature.properties.prediction_time = summary.time
  feature.properties.prediction_stop_id = summary.stopId
  feature.properties.prediction_route_id = summary.routeId
  feature.properties.prediction_direction_id = summary.directionId ?? undefined
  feature.properties.prediction_source = summary.source
}

export function applyCachedPredictionSummaries(
  features: VehicleFeature[],
  nowMs = Date.now()
): void {
  for (const feature of features) {
    if (feature.properties['marker-symbol'] === 'building') continue
    const cached = cache.get(getCacheKey(feature))
    if (!cached || nowMs - cached.fetchedAt > PREDICTION_TTL_MS) continue
    applyPredictionSummary(feature, cached.summary)
  }
}

export async function refreshPredictionForFeature(
  baseUrl: string,
  feature: VehicleFeature,
  nowMs = Date.now()
): Promise<PredictionSummary | null> {
  if (feature.geometry.type !== 'Point') return null
  if (feature.properties['marker-symbol'] === 'building') return null

  const key = getCacheKey(feature)
  const url = buildPredictionUrl(baseUrl, feature)
  if (!key || !url) return null
  const cached = cache.get(key)
  if (cached && nowMs - cached.fetchedAt <= PREDICTION_TTL_MS) {
    applyPredictionSummary(feature, cached.summary)
    return cached.summary
  }

  const existing = inFlight.get(key)
  if (existing) return existing

  const source: PredictionSummary['source'] = 'trip'
  const request = fetch(url)
    .then(async (response) => {
      if (!response.ok) return null
      const body = (await response.json()) as MbtaPredictionsResponse
      const summary = selectPredictionForFeature(
        feature,
        Array.isArray(body.data) ? body.data : [],
        source,
        nowMs
      )
      cache.set(key, { fetchedAt: Date.now(), summary })
      applyPredictionSummary(feature, summary)
      return summary
    })
    .catch(() => null)
    .finally(() => {
      inFlight.delete(key)
    })

  inFlight.set(key, request)
  return request
}

export function getDisplayEta(feature: VehicleFeature): string {
  return feature.properties.prediction_eta || feature.properties.stop_eta || ''
}

export function getPredictionDetail(feature: VehicleFeature): string {
  if (!feature.properties.prediction_eta) return ''

  const parts = ['Live prediction']
  if (feature.properties.prediction_time) {
    parts.push(
      new Date(feature.properties.prediction_time).toLocaleTimeString()
    )
  }
  if (feature.properties.prediction_stop_id) {
    parts.push(feature.properties.prediction_stop_id)
  }
  return parts.join(' | ')
}

const directionNameCache = new Map<string, string>()

type DirectionResponse = {
  route_id: string
  direction_id: number
  direction_name: string
}

export async function fetchDirectionName(
  baseUrl: string,
  routeId: string,
  directionId: number
): Promise<string> {
  const key = `${routeId}:${directionId}`
  const cached = directionNameCache.get(key)
  if (cached) return cached

  try {
    const url = new URL('/direction', baseUrl)
    url.searchParams.set('route', routeId)
    url.searchParams.set('direction_id', String(directionId))
    const response = await fetch(url.toString())
    if (!response.ok) return ''
    const data = (await response.json()) as DirectionResponse
    if (data.direction_name) {
      directionNameCache.set(key, data.direction_name)
      return data.direction_name
    }
    return ''
  } catch {
    return ''
  }
}

export async function getPredictionModalTitle(feature: VehicleFeature, baseUrl?: string): Promise<string> {
  const route = feature.properties.route || 'Vehicle'
  const headsign = feature.properties.headsign || feature.properties.stop || ''
  if (headsign) return `${route} -> ${headsign}`
  if (baseUrl && feature.properties.route && typeof feature.properties.direction === 'number') {
    const directionName = await fetchDirectionName(baseUrl, feature.properties.route, feature.properties.direction)
    if (directionName) return `${route} -> ${directionName}`
  }
  return route
}

const stopNameCache = new Map<string, string>()

async function fetchStopName(
  baseUrl: string,
  mbtaStopId: string
): Promise<string> {
  const cached = stopNameCache.get(mbtaStopId)
  if (cached) return cached

  try {
    const url = new URL('/stop', baseUrl)
    url.searchParams.set('id', mbtaStopId)
    const response = await fetch(url.toString())
    if (!response.ok) return mbtaStopId
    const data = (await response.json()) as StopResponse
    stopNameCache.set(mbtaStopId, data.stop_id)
    return data.stop_id
  } catch {
    return mbtaStopId
  }
}

export async function fetchPredictionViewsForFeature(
  baseUrl: string,
  feature: VehicleFeature,
  nowMs = Date.now()
): Promise<PredictionView[]> {
  if (feature.geometry.type !== 'Point') return []
  if (feature.properties['marker-symbol'] === 'building') return []

  const url = buildPredictionUrl(baseUrl, feature)
  if (!url) return []

  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = (await response.json()) as MbtaPredictionsResponse
  const predictions = Array.isArray(body.data) ? body.data : []
  const includedTripHeadsigns = getIncludedTripHeadsigns(body)
  const source: PredictionView['source'] = 'prediction'
  const featureTripId = getTripId(feature)
  const featureHeadsignsByTripId =
    featureTripId && feature.properties.headsign
      ? { [featureTripId]: feature.properties.headsign }
      : {}
  const featureHeadsignsByRouteDirection =
    feature.properties.route &&
    typeof feature.properties.direction === 'number' &&
    feature.properties.headsign
      ? {
          [getHeadsignKey(
            feature.properties.route,
            feature.properties.direction
          )]: feature.properties.headsign
        }
      : {}

  const uniqueStopIds = [
    ...new Set(
      predictions
        .map((p) => p.relationships?.stop?.data?.id)
        .filter((id): id is string => Boolean(id))
    )
  ]

  const stopEntries = await Promise.all(
    uniqueStopIds.map(
      async (id) => [id, await fetchStopName(baseUrl, id)] as const
    )
  )
  const stopNames = new Map<string, string>(stopEntries)

  const dedupSeen = new Set<string>()
  const views: PredictionView[] = []
  for (let index = 0; index < predictions.length; index++) {
    const prediction = predictions[index]
    const time = getPredictionTime(prediction)
    const timeMs = new Date(time).getTime()
    if (!time || !Number.isFinite(timeMs)) continue
    if (timeMs < nowMs - 60_000) continue

    const routeId = prediction.relationships?.route?.data?.id || ''
    const stopId = prediction.relationships?.stop?.data?.id || ''
    const stopName =
      stopNames.get(stopId) || stopId || feature.properties.stop || ''
    const status = prediction.attributes?.status || ''
    const directionId = prediction.attributes?.direction_id
    let headsign = getPredictionHeadsign(prediction, {
      includedTripHeadsigns,
      headsignsByTripId: featureHeadsignsByTripId,
      headsignsByRouteDirection: featureHeadsignsByRouteDirection,
      fallbackHeadsign: feature.properties.headsign || ''
    })
    if (!headsign && routeId && typeof directionId === 'number') {
      headsign = await fetchDirectionName(baseUrl, routeId, directionId)
    }
    const detailParts = [
      new Date(time).toLocaleTimeString(),
      stopId && stopName !== stopId ? stopId : '',
      typeof directionId === 'number' ? `Direction ${directionId}` : '',
      status
    ].filter(Boolean)

    views.push({
      id: prediction.id || `${stopId || 'prediction'}-${time}-${index}`,
      route: routeId || feature.properties.route || 'Unknown',
      headsign,
      stop: stopName,
      eta: formatPredictionEta(time, nowMs),
      source,
      detail: detailParts.join(' | '),
      updatedTime: '',
      context: 'vehicle'
    })
  }

  const dedupedViews = views.filter((view) => {
    const t = view.detail.split(' | ')[0]
    const key = `${view.stop}|${t}`
    if (dedupSeen.has(key)) return false
    dedupSeen.add(key)
    return true
  })
  dedupedViews.sort((a, b) => etaSortValue(a.eta) - etaSortValue(b.eta))

  const summary = selectPredictionForFeature(
    feature,
    predictions,
    'trip',
    nowMs
  )
  cache.set(getCacheKey(feature), { fetchedAt: Date.now(), summary })
  applyPredictionSummary(feature, summary)

  return dedupedViews
}

export async function fetchPredictionViewsForStop(
  baseUrl: string,
  stop: StopFeature,
  radius = 0.01,
  nowMs = Date.now()
): Promise<PredictionView[]> {
  const url = buildCoordinatePredictionUrl(baseUrl, stop.lat, stop.lng, radius)
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body = (await response.json()) as MbtaPredictionsResponse
  const predictions = Array.isArray(body.data) ? body.data : []
  const includedTripHeadsigns = getIncludedTripHeadsigns(body)
  const source: PredictionView['source'] = 'prediction'

  const routeStopRows: PredictionView[] = []
  for (let index = 0; index < predictions.length; index++) {
    const prediction = predictions[index]
    const time = getPredictionTime(prediction)
    const timeMs = new Date(time).getTime()
    if (!time || !Number.isFinite(timeMs)) continue
    if (timeMs < nowMs - 60_000) continue

    const routeId = prediction.relationships?.route?.data?.id || ''
    if (stop.routeIds.length > 0 && !stop.routeIds.includes(routeId)) {
      continue
    }
    const stopId = prediction.relationships?.stop?.data?.id || ''
    const status = prediction.attributes?.status || ''
    const directionId = prediction.attributes?.direction_id
    let headsign = getPredictionHeadsign(prediction, {
      includedTripHeadsigns,
      headsignsByTripId: stop.headsignsByTripId,
      headsignsByRouteDirection: stop.headsignsByRouteDirection
    })
    if (!headsign && routeId && typeof directionId === 'number') {
      headsign = await fetchDirectionName(baseUrl, routeId, directionId)
    }
    const detailParts = [new Date(time).toLocaleTimeString(), status].filter(
      Boolean
    )

    routeStopRows.push({
      id: prediction.id || `${stopId || stop.id}-${time}-${index}`,
      route: routeId || 'Unknown',
      headsign,
      stop: stop.name,
      eta: formatPredictionEta(time, nowMs),
      source,
      detail: detailParts.join(' | '),
      updatedTime: '',
      context: 'stop'
    })
  }

  const dedupSeen = new Set<string>()
  return routeStopRows
    .filter((view) => {
      const time = view.detail.split(' | ')[0]
      const key = `${view.route}|${view.stop}|${time}`
      if (dedupSeen.has(key)) return false
      dedupSeen.add(key)
      return true
    })
    .sort((a, b) => etaSortValue(a.eta) - etaSortValue(b.eta))
}

function etaSortValue(eta: string): number {
  if (eta === 'now') return 0
  const minutes = Number.parseInt(eta, 10)
  return Number.isFinite(minutes) ? minutes : Number.MAX_SAFE_INTEGER
}

export function resetPredictionCache(): void {
  cache.clear()
  inFlight.clear()
}

export function resetStopNameCache(): void {
  stopNameCache.clear()
}
