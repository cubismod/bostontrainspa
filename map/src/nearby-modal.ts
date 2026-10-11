import distance from '@turf/distance'
import * as L from 'leaflet'

import type { VehicleFeature } from './types'
import {
  getUiStoreState,
  setNearestVehicles,
  type NearestVehicleView
} from './ui-store'
import { closeDialog, openDialog } from './dialogs'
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
const MAX_RESULTS = 12
const REFRESH_INTERVAL_MS = 3000
const PREDICTION_REFRESH_MS = 15000
const PREDICTION_MAX_AGE_MS = 45000

function toVehicleView(
  feature: VehicleFeature,
  center: L.LatLng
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

export function initNearbyModal(
  map: L.Map,
  getFeatures: () => VehicleFeature[],
  onTrackVehicle: (id: string) => void
): void {
  const button = document.getElementById(
    'nearby-button'
  ) as HTMLButtonElement | null
  const modal = document.getElementById(
    'nearby-modal'
  ) as HTMLDialogElement | null
  if (!button || !modal) return
  const nearbyAnimations = initNearbyAnimations(modal)

  let refreshTimer: ReturnType<typeof setInterval> | undefined
  let predictionRequest: AbortController | undefined
  let predictions: PredictionResponse = { data: [] }
  let predictionsReceivedAt = 0
  let predictionsRequestedAt = -Infinity
  const stopRefreshing = (): void => {
    nearbyAnimations.stop()
    if (refreshTimer !== undefined) clearInterval(refreshTimer)
    refreshTimer = undefined
    predictionRequest?.abort()
    predictionRequest = undefined
  }
  modal.addEventListener('close', stopRefreshing)

  button.addEventListener('click', () => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        map.setView([lat, lng], Math.max(map.getZoom(), 15))
        showNearbyVehicles(L.latLng(lat, lng))
      },
      () => showNearbyVehicles(map.getCenter()),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    )
  })

  function showNearbyVehicles(center: L.LatLng): void {
    stopRefreshing()
    predictions = { data: [] }
    predictionsReceivedAt = 0
    predictionsRequestedAt = -Infinity
    updateNearbyVehicles(center)
    openDialog('nearbyOpen')
    nearbyAnimations.start()
    refreshTimer = setInterval(() => {
      if (!modal?.open) {
        stopRefreshing()
        return
      }
      updateNearbyVehicles(center)
    }, REFRESH_INTERVAL_MS)
  }

  function updateNearbyVehicles(center: L.LatLng): void {
    const features = getFeatures()

    const vehicles: NearestVehicleView[] = []
    for (const feature of features) {
      const route = feature.properties?.route || ''
      if (AMTRAK_ROUTES.has(route)) continue
      const view = toVehicleView(feature, center)
      if (view) vehicles.push(view)
    }

    vehicles.sort((a, b) => a.distance - b.distance)
    const top = vehicles.slice(0, MAX_RESULTS)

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
          if (request.signal.aborted || !modal?.open) return
          predictions = response
          predictionsReceivedAt = Date.now()
          updateNearbyVehicles(center)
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

  modal.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement | null
    if (!target) return
    const row = target.closest('[data-vehicle-id]') as HTMLElement | null
    if (!row) return

    const lat = parseFloat(row.getAttribute('data-lat') || '')
    const lng = parseFloat(row.getAttribute('data-lng') || '')
    if (Number.isNaN(lat) || Number.isNaN(lng)) return

    const vehicleId = row.getAttribute('data-vehicle-id')
    if (!vehicleId) return

    map.setView([lat, lng], Math.max(map.getZoom(), 16))
    closeDialog('nearbyOpen')
    onTrackVehicle(vehicleId)
  })
}
