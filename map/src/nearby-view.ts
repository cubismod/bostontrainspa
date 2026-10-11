import distance from '@turf/distance'
import type { LatLng } from 'leaflet'

import type { VehicleFeature } from './types'
import {
  getUiStoreState,
  setNearestVehicles,
  type NearestVehicleView
} from './ui-store'
import { getRouteDisplayName } from './utils'
import { initNearbyAnimations } from './nearby-animations'
import {
  fetchNearbyPredictions,
  nearbyArrival,
  type PredictionResponse
} from './nearby-predictions'

const AMTRAK_ROUTES = new Set([
  'Amtrak',
  'Acela',
  'Northeast Regional',
  'Downeaster'
])
const PAGE_SIZE = 12
const REFRESH_INTERVAL_MS = 3000
const PREDICTION_REFRESH_MS = 15000
const PREDICTION_MAX_AGE_MS = 45000
const currentClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short'
})

function toVehicleView(
  feature: VehicleFeature,
  center: Pick<LatLng, 'lat' | 'lng'>
): NearestVehicleView | null {
  const coords = feature.geometry?.coordinates
  if (!coords || coords.length < 2) return null

  const [lng, lat] = coords
  const dist = distance([center.lng, center.lat], [lng, lat], {
    units: 'miles'
  })

  return {
    id: String(feature.id),
    route: getRouteDisplayName(feature.properties?.route || ''),
    markerColor: feature.properties?.['marker-color'] || '#888',
    headsign: feature.properties?.headsign || '',
    stop: feature.properties?.stop || '',
    stopEta: '',
    lat,
    lng,
    distance: dist,
    speed: feature.properties?.speed ?? null,
    status: feature.properties?.status || ''
  }
}

/** Shared live nearby ranking, arrival predictions and animations. */
export function createNearbyView(
  root: HTMLElement,
  getFeatures: () => VehicleFeature[],
  onResults?: (hasMore: boolean) => void
): {
  start: (center: Pick<LatLng, 'lat' | 'lng'>) => void
  refresh: () => void
  loadMore: () => void
  stop: () => void
} {
  const nearbyAnimations = initNearbyAnimations(root)
  const clock = root.querySelector<HTMLTimeElement>('[data-nearby-clock]')
  let active = false
  let resultLimit = PAGE_SIZE
  let totalResults = 0
  let center: Pick<LatLng, 'lat' | 'lng'> = { lat: 0, lng: 0 }
  let refreshTimer: ReturnType<typeof setInterval> | undefined
  let clockTimer: ReturnType<typeof setInterval> | undefined
  let predictionRequest: AbortController | undefined
  let predictions: PredictionResponse = { data: [] }
  let predictionsReceivedAt = 0
  let predictionsRequestedAt = -Infinity
  const stopRefreshing = (): void => {
    active = false
    nearbyAnimations.stop()
    if (refreshTimer !== undefined) clearInterval(refreshTimer)
    refreshTimer = undefined
    if (clockTimer !== undefined) clearInterval(clockTimer)
    clockTimer = undefined
    predictionRequest?.abort()
    predictionRequest = undefined
  }
  function start(nextCenter: Pick<LatLng, 'lat' | 'lng'>): void {
    stopRefreshing()
    center = nextCenter
    active = true
    updateClock()
    if (clock) clockTimer = setInterval(updateClock, 1000)
    predictions = { data: [] }
    predictionsReceivedAt = 0
    predictionsRequestedAt = -Infinity
    refresh()
    nearbyAnimations.start()
    refreshTimer = setInterval(() => {
      refresh()
    }, REFRESH_INTERVAL_MS)
  }

  function updateClock(): void {
    if (!clock) return
    const now = new Date()
    clock.textContent = currentClock.format(now)
    clock.dateTime = now.toISOString()
  }

  function refresh(): void {
    if (!active) return
    const features = getFeatures()

    const vehicles: NearestVehicleView[] = []
    for (const feature of features) {
      const route = feature.properties?.route || ''
      if (AMTRAK_ROUTES.has(route)) continue
      const view = toVehicleView(feature, center)
      if (view) vehicles.push(view)
    }

    vehicles.sort((a, b) => a.distance - b.distance)
    totalResults = vehicles.length
    const top = vehicles.slice(0, resultLimit)
    onResults?.(totalResults > resultLimit)

    const nearbyFeatures = features.filter((feature) =>
      top.some((vehicle) => vehicle.id === String(feature.id))
    )
    if (Date.now() - predictionsReceivedAt < PREDICTION_MAX_AGE_MS) {
      for (const vehicle of top) {
        const feature = nearbyFeatures.find(
          (feature) => String(feature.id) === vehicle.id
        )
        if (feature) vehicle.stopEta = nearbyArrival(feature, predictions)
      }
    }

    setNearestVehicles(getUiStoreState(), top)
    const stopIds = [
      ...new Set(
        nearbyFeatures
          .map((feature) => feature.properties.stop_id)
          .filter((id): id is string => !!id)
      )
    ]
    if (
      stopIds.length &&
      !predictionRequest &&
      Date.now() - predictionsRequestedAt >= PREDICTION_REFRESH_MS
    ) {
      predictionsRequestedAt = Date.now()
      const request = new AbortController()
      predictionRequest = request
      const timeout = setTimeout(() => request.abort(), 10000)
      void fetchNearbyPredictions(stopIds, request.signal)
        .then((response) => {
          if (request.signal.aborted || !active) return
          predictions = response
          predictionsReceivedAt = Date.now()
          refresh()
        })
        .catch(() => {
          // Keep recent predictions briefly during transient network failures.
        })
        .finally(() => {
          clearTimeout(timeout)
          if (predictionRequest === request) predictionRequest = undefined
        })
    }
  }

  function loadMore(): void {
    if (!active || resultLimit >= totalResults) return
    resultLimit += PAGE_SIZE
    refresh()
  }

  return { start, refresh, loadMore, stop: stopRefreshing }
}
