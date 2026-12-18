import distance from '@turf/distance'
import { formatDistanceToNow } from 'date-fns'
import type { LatLng } from 'leaflet'

import type { VehicleFeature } from './types'
import {
  getUiStoreState,
  setNearestVehicles,
  type NearestVehicleView
} from './ui-store'
import { getRouteDisplayName, getRouteBadgeHtml } from './utils'
import { getVehicleTypeIcon } from './route-classification'
import { initNearbyAnimations } from './nearby-animations'
import { nearbyArrival } from './nearby-arrival'
import {
  formatStopName,
  vehicleLastStop,
  vehicleStopPrefix
} from './vehicle-stop'
import { formatHeadsign } from './headsign'

const AMTRAK_ROUTES = new Set([
  'Amtrak',
  'Acela',
  'Northeast Regional',
  'Downeaster'
])
const PAGE_SIZE = 12
const REFRESH_INTERVAL_MS = 3000
const currentClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short'
})

export function toVehicleView(
  feature: VehicleFeature,
  center: Pick<LatLng, 'lat' | 'lng'>,
  canTrackOnMap: boolean
): NearestVehicleView | null {
  const coords = feature.geometry?.coordinates
  if (!coords || coords.length < 2) return null

  const [lng, lat] = coords
  const dist = distance([center.lng, center.lat], [lng, lat], {
    units: 'miles'
  })
  const updateTime = feature.properties?.update_time
  const updatedAtMs = updateTime ? Date.parse(updateTime) : NaN

  return {
    id: String(feature.id),
    canTrackOnMap,
    route: getRouteDisplayName(feature.properties?.route || ''),
    routeBadgeHtml: getRouteBadgeHtml(feature.properties?.route || ''),
    vehicleTypeIcon: getVehicleTypeIcon(feature.properties?.route || ''),
    headsign: feature.properties?.headsign || '',
    headsignText: formatHeadsign(feature.properties?.headsign || ''),
    stop: formatStopName(feature.properties?.stop || ''),
    stopEta: nearbyArrival(feature),
    platformCode:
      feature.properties?.status === 'STOPPED_AT'
        ? feature.properties.platform_code || undefined
        : undefined,
    stopId: feature.properties?.stop_id || '',
    platformName: feature.properties?.platform_name || '',
    updatedAt: Number.isFinite(updatedAtMs)
      ? formatDistanceToNow(updatedAtMs, { addSuffix: true })
      : '',
    stopPrefix: vehicleStopPrefix(feature.properties.status || ''),
    lastStop: formatStopName(vehicleLastStop(feature)),
    lat,
    lng,
    distance: dist,
    speed: feature.properties?.speed ?? null,
    status: feature.properties?.status || ''
  }
}

/** Shared live nearby ranking, vehicle ETAs and animations. */
export function createNearbyView(
  root: HTMLElement,
  getFeatures: () => VehicleFeature[],
  onResults?: (hasMore: boolean) => void,
  /** Mark entries unavailable to select on the map, based on their source. */
  canTrackFeature: (feature: VehicleFeature) => boolean = () => true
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
  const stopRefreshing = (): void => {
    active = false
    nearbyAnimations.stop()
    if (refreshTimer !== undefined) clearInterval(refreshTimer)
    refreshTimer = undefined
    if (clockTimer !== undefined) clearInterval(clockTimer)
    clockTimer = undefined
  }
  function start(nextCenter: Pick<LatLng, 'lat' | 'lng'>): void {
    stopRefreshing()
    center = nextCenter
    active = true
    updateClock()
    if (clock) clockTimer = setInterval(updateClock, 1000)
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
      const view = toVehicleView(feature, center, canTrackFeature(feature))
      if (view) vehicles.push(view)
    }

    vehicles.sort((a, b) => a.distance - b.distance)
    totalResults = vehicles.length
    const top = vehicles.slice(0, resultLimit)
    onResults?.(totalResults > resultLimit)

    setNearestVehicles(getUiStoreState(), top)
  }

  function loadMore(): void {
    if (!active || resultLimit >= totalResults) return
    resultLimit += PAGE_SIZE
    refresh()
  }

  return { start, refresh, loadMore, stop: stopRefreshing }
}
