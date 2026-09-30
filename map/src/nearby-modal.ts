import distance from '@turf/distance'
import * as L from 'leaflet'

import type { VehicleFeature } from './types'
import {
  getUiStoreState,
  setModalState,
  setNearestVehicles,
  type NearestVehicleView
} from './ui-store'
import { getRouteDisplayName } from './utils'

const AMTRAK_ROUTES = new Set([
  'Amtrak',
  'Acela',
  'Northeast Regional',
  'Downeaster'
])
const MAX_RESULTS = 12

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
    stopEta: feature.properties?.stop_eta || '',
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
  const backdrop = document.getElementById(
    'nearby-modal-backdrop'
  ) as HTMLElement | null
  const modal = document.getElementById('nearby-modal') as HTMLElement | null
  const closeBtn = document.getElementById(
    'nearby-modal-close'
  ) as HTMLButtonElement | null

  if (!button || !backdrop || !modal || !closeBtn) return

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

    setNearestVehicles(getUiStoreState(), top)
    setModalState(getUiStoreState(), 'nearbyOpen', true)
  }

  closeBtn.addEventListener('click', () =>
    setModalState(getUiStoreState(), 'nearbyOpen', false)
  )
  backdrop.addEventListener('click', () =>
    setModalState(getUiStoreState(), 'nearbyOpen', false)
  )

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
    setModalState(getUiStoreState(), 'nearbyOpen', false)
    onTrackVehicle(vehicleId)
  })
}
