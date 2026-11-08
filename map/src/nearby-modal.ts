import * as L from 'leaflet'
import type { VehicleFeature } from './types'
import { closeDialog, openDialog } from './dialogs'
import { createNearbyView } from './nearby-view'
import { mapMotionArgs } from './accessibility'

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
  const nearby = createNearbyView(modal, getFeatures)
  modal.addEventListener('close', nearby.stop)
  button.addEventListener('click', () => {
    const show = (center: L.LatLng): void => {
      map.setView(
        [center.lat, center.lng],
        Math.max(map.getZoom(), 15),
        ...mapMotionArgs()
      )
      openDialog('nearbyOpen')
      nearby.start(center)
    }
    if (!navigator.geolocation) {
      show(map.getCenter())
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        show(L.latLng(position.coords.latitude, position.coords.longitude)),
      () => show(map.getCenter()),
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    )
  })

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

    map.setView([lat, lng], Math.max(map.getZoom(), 16), ...mapMotionArgs())
    closeDialog('nearbyOpen')
    onTrackVehicle(vehicleId)
  })
}
