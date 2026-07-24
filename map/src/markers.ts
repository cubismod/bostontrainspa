import * as L from 'leaflet'
import { formatDistanceToNow } from 'date-fns'

import {
  Alert,
  fetchAlerts,
  getAlertsForRoute,
  formatAlertForPopup
} from './alerts'
import { getConfig } from './config'
import {
  getRouteAlignedBearing,
  getShapesFromLayerGroup,
  snapVehicleToRoute
} from './geometry-utils'
import { getShapesLayerGroupForRoute } from './layer-groups'
import { sanitizePopupHtml, sanitizePopupText } from './popup-sanitizer'
import { VehicleFeature } from './types'
import { getRouteBadgeHtml, niceStatus, return_colors } from './utils'

const vehicles_url = getConfig().vehiclesUrl
const prideVehicleIds = new Set(getConfig().prideVehicleIds)
export const PRIDE_VEHICLE_POPUP_DESCRIPTION =
  'The MBTA Pride Train is wrapped in a lovely pride livery to celebrate the best month of the year.'

let cachedAlerts: Alert[] = []
let alertsLoaded = false
let vehicleIconMode: 'vehicle' | 'triangle' = 'vehicle'

const iconCache = new Map<string, L.Icon | L.DivIcon>()

type PopupColorClasses = {
  headingText: string
}

type PopupLayoutClasses = {
  shell: string
}

const popupColorClasses: PopupColorClasses = {
  headingText: 'text-slate-950'
}

function vehicleStatusChipClass(status: string): string {
  switch (status) {
    case 'INCOMING_AT':
      return 'bg-emerald-100 text-emerald-900'
    case 'IN_TRANSIT_TO':
      return 'bg-sky-100 text-sky-900'
    case 'STOPPED_AT':
      return 'bg-slate-200 text-slate-900'
    default:
      return 'bg-slate-100 text-slate-800'
  }
}

const popupLayoutClasses: PopupLayoutClasses = {
  shell: 'popup-content-shell'
}

export function clearIconCache(): void {
  iconCache.clear()
}

export function setVehicleIconMode(mode: 'vehicle' | 'triangle'): void {
  if (vehicleIconMode === mode) return
  vehicleIconMode = mode
  clearIconCache()
}

export function getVehicleIconMode(): 'vehicle' | 'triangle' {
  return vehicleIconMode
}

function getIconCacheKey(
  markerSymbol?: string,
  markerColor?: string,
  markerSize?: string,
  route?: string,
  bearing?: number,
  isPrideVehicle?: boolean
): string {
  let bearingKey = ''
  if (
    vehicleIconMode === 'triangle' &&
    bearing !== undefined &&
    Number.isFinite(bearing)
  ) {
    bearingKey = String(quantizeBearing(bearing))
  }
  return `${vehicleIconMode}|${markerSymbol ?? ''}|${markerColor ?? ''}|${markerSize ?? ''}|${route ?? ''}|${bearingKey}|${isPrideVehicle ? 'pride' : ''}`
}

function getVehicleIconSize(feature: VehicleFeature): number {
  let iconSize = 28
  if (feature.properties['marker-symbol'] === 'bus') {
    iconSize = 25
  }
  if (feature.properties['marker-size'] === 'small') {
    iconSize = 27
  }
  return iconSize
}

function getVehicleLineColor(feature: VehicleFeature): string {
  const color =
    feature.properties['marker-color'] ||
    return_colors(feature.properties.route || '')
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#3e2426'
}

export function isPrideVehicle(feature: VehicleFeature): boolean {
  const carriages = feature.properties.carriages
  if (!Array.isArray(carriages) || prideVehicleIds.size === 0) {
    return false
  }

  return carriages.some((carriage) => prideVehicleIds.has(String(carriage)))
}

function normalizeBearing(bearing: number): number {
  return ((bearing % 360) + 360) % 360
}

function quantizeBearing(bearing: number): number {
  return Math.round(bearing / 5) * 5
}

function getAngularDifference(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360) - 180)
}

function getBearingBetweenPoints(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number | null {
  if (
    !Number.isFinite(fromLat) ||
    !Number.isFinite(fromLng) ||
    !Number.isFinite(toLat) ||
    !Number.isFinite(toLng)
  ) {
    return null
  }

  const fromLatRad = (fromLat * Math.PI) / 180
  const toLatRad = (toLat * Math.PI) / 180
  const deltaLngRad = ((toLng - fromLng) * Math.PI) / 180
  const y = Math.sin(deltaLngRad) * Math.cos(toLatRad)
  const x =
    Math.cos(fromLatRad) * Math.sin(toLatRad) -
    Math.sin(fromLatRad) * Math.cos(toLatRad) * Math.cos(deltaLngRad)

  return normalizeBearing((Math.atan2(y, x) * 180) / Math.PI)
}

function hasValidCoordinatePair(
  coordinates: number[] | null | undefined
): coordinates is number[] {
  return (
    Array.isArray(coordinates) &&
    coordinates.length >= 2 &&
    Number.isFinite(coordinates[0]) &&
    Number.isFinite(coordinates[1])
  )
}

function getNextStopBearing(feature: VehicleFeature): number | null {
  if (
    feature.properties.status !== 'IN_TRANSIT_TO' &&
    feature.properties.status !== 'INCOMING_AT'
  ) {
    return null
  }

  const vehicleCoords = feature.geometry.coordinates
  const stopCoords = feature.properties['stop-coordinates']
  if (
    !hasValidCoordinatePair(vehicleCoords) ||
    !hasValidCoordinatePair(stopCoords)
  ) {
    return null
  }

  const vehicleLatLng = L.latLng(vehicleCoords[1], vehicleCoords[0])
  const stopLatLng = L.latLng(stopCoords[1], stopCoords[0])
  const distanceToStopMeters = vehicleLatLng.distanceTo(stopLatLng)
  if (distanceToStopMeters < 15) {
    return null
  }

  return getBearingBetweenPoints(
    vehicleLatLng.lat,
    vehicleLatLng.lng,
    stopLatLng.lat,
    stopLatLng.lng
  )
}

function getVehicleBearing(feature: VehicleFeature): number {
  const bearing = feature.properties.bearing
  if (typeof bearing !== 'number' || !Number.isFinite(bearing)) return 0
  const normalizedBearing = normalizeBearing(bearing)
  const nextStopBearing = getNextStopBearing(feature)

  if (
    nextStopBearing !== null &&
    getAngularDifference(normalizedBearing, nextStopBearing) > 135
  ) {
    return normalizeBearing(normalizedBearing + 180)
  }

  return normalizedBearing
}

function hasVehicleBearing(feature: VehicleFeature): boolean {
  const bearing = feature.properties.bearing
  return typeof bearing === 'number' && Number.isFinite(bearing)
}

export function withRouteAlignedBearing(
  feature: VehicleFeature,
  latlng: L.LatLng,
  precomputedShapes?: L.Polyline[]
): VehicleFeature {
  if (
    !feature.properties.route ||
    feature.properties['marker-symbol'] === 'building'
  ) {
    return feature
  }

  if (hasVehicleBearing(feature)) {
    return feature
  }

  try {
    const routeShapes =
      precomputedShapes ??
      getShapesFromLayerGroup(
        getShapesLayerGroupForRoute(feature.properties.route)
      )
    const routeBearing = getRouteAlignedBearing(
      latlng,
      routeShapes,
      feature.properties.status,
      feature.properties.route,
      feature.properties.direction
    )

    if (routeBearing === null) {
      return feature
    }

    return {
      ...feature,
      properties: {
        ...feature.properties,
        bearing: routeBearing
      }
    }
  } catch (_error) {
    return feature
  }
}

export function getVehicleRenderState(
  feature: VehicleFeature,
  latlng: L.LatLng
): { feature: VehicleFeature; latlng: L.LatLng } {
  let adjustedLatLng = latlng
  let renderFeature = feature

  if (
    feature.properties.route &&
    feature.properties['marker-symbol'] !== 'building' &&
    feature.properties.status !== 'STOPPED_AT'
  ) {
    try {
      const shapesGroup = getShapesLayerGroupForRoute(feature.properties.route)
      const routeShapes = getShapesFromLayerGroup(shapesGroup)

      adjustedLatLng = snapVehicleToRoute(
        latlng,
        routeShapes,
        feature.properties.status,
        feature.properties.route,
        feature.properties.direction,
        feature.id
      )
      renderFeature = withRouteAlignedBearing(
        feature,
        adjustedLatLng,
        routeShapes
      )
    } catch (error) {
      console.warn('Error snapping vehicle to route:', error)
      adjustedLatLng = latlng
    }
  }

  return { feature: renderFeature, latlng: adjustedLatLng }
}

function createTriangleIcon(
  feature: VehicleFeature,
  isPride?: boolean
): L.DivIcon {
  const iconSize = Math.max(getVehicleIconSize(feature) + 8, 34)
  const color = getVehicleLineColor(feature)
  const bearing = quantizeBearing(getVehicleBearing(feature))
  const prideVehicle = isPride ?? isPrideVehicle(feature)
  const prideClass = prideVehicle ? ' vehicle-triangle-icon--pride' : ''

  return L.divIcon({
    className: `vehicle-triangle-icon${prideClass}`,
    iconSize: L.point(iconSize, iconSize),
    iconAnchor: L.point(iconSize / 2, iconSize / 2),
    html: `<span class="vehicle-triangle-icon__shape" style="--vehicle-icon-color: ${color}; --vehicle-icon-bearing: ${bearing}deg;"><span class="vehicle-triangle-icon__fill"></span></span>`
  })
}

export function getCachedAlerts(): Alert[] {
  return cachedAlerts
}

function ensureAlertsLoaded(): void {
  if (alertsLoaded) return
  alertsLoaded = true
  fetchAlerts(vehicles_url).then((alerts) => {
    cachedAlerts = alerts
  })
}

if (
  typeof window !== 'undefined' &&
  typeof requestIdleCallback === 'function'
) {
  requestIdleCallback(() => ensureAlertsLoaded(), { timeout: 3000 })
} else if (typeof window !== 'undefined') {
  window.setTimeout(() => ensureAlertsLoaded(), 3000)
}

export function getIconName(props: {
  'marker-color'?: string
  'marker-symbol'?: string
  route?: string
}): string {
  if (
    props.route &&
    (props.route === 'Amtrak' ||
      props.route.startsWith('Acela') ||
      props.route.includes('Northeast Regional'))
  ) {
    return 'rail-amtrak'
  }
  if (props.route && props.route.startsWith('SL')) {
    return 'bus-silver'
  }
  switch (props['marker-color']) {
    case '#008150':
      return 'rail-light'
    case '#2F5DA6':
      return 'rail-metro-blue'
    case '#FA2D27':
      return 'rail-metro-red'
    case '#FD8A03':
      return 'rail-metro-orange'
    case '#7B388C':
      return 'rail'
    default:
      return 'bus-yellow'
  }
}

/**
 * Builds a Leaflet marker for one feature, including optional geometry
 * snapping to route shapes and route-specific icon selection.
 *
 * @param feature - Vehicle or stop feature to render.
 * @param latlng - Raw feature position.
 * @returns Leaflet marker configured for map display.
 */
export function pointToLayer(
  feature: VehicleFeature,
  latlng: L.LatLng,
  precomputedRenderState?: { feature: VehicleFeature; latlng: L.LatLng }
): L.Marker {
  const renderState =
    precomputedRenderState ?? getVehicleRenderState(feature, latlng)
  const adjustedLatLng = renderState.latlng
  const renderFeature = renderState.feature
  let icon_size = 30
  let icon = 'bus-yellow'
  let zIndex = 0
  let status = ''
  let station = ''

  if (feature.properties['marker-symbol'] === 'building') {
    icon = 'entrance-alt1'
    icon_size = 18
    zIndex = -10
  } else {
    if (feature.properties['marker-symbol'] === 'bus') {
      icon_size = 25
    }
    if (feature.properties['marker-size'] === 'small') {
      icon_size = 27
    }
    icon = getIconName(feature.properties)
  }

  if (
    feature.geometry.type === 'Point' &&
    feature.properties['marker-symbol'] !== 'building'
  ) {
    status = feature.properties.status || ''
    station = feature.properties.stop || ''
  }

  const leafletIcon =
    feature.properties['marker-symbol'] === 'building'
      ? L.icon({
          iconUrl: `/images/icons/${icon}.svg`,
          iconSize: L.point(icon_size, icon_size)
        })
      : createIconForFeature(renderFeature)

  return L.marker(adjustedLatLng, {
    icon: leafletIcon || undefined,
    title: [feature.id, feature.properties.route, status, station]
      .filter(Boolean)
      .join(' '),
    opacity: 1.0,
    zIndexOffset: zIndex,
    riseOnHover: true,
    riseOffset: 2000
  })
}

export function createIconForFeature(
  feature: VehicleFeature
): L.Icon | L.DivIcon | null {
  if (feature.properties['marker-symbol'] === 'building') {
    return null
  }

  const prideVehicle = isPrideVehicle(feature)

  const cacheKey = getIconCacheKey(
    feature.properties['marker-symbol'],
    feature.properties['marker-color'],
    feature.properties['marker-size'],
    feature.properties.route,
    feature.properties.bearing,
    prideVehicle
  )

  const cached = iconCache.get(cacheKey)
  if (cached) {
    return cached
  }

  const newIcon =
    vehicleIconMode === 'triangle'
      ? createTriangleIcon(feature, prideVehicle)
      : createVehicleIcon(feature, prideVehicle)

  if (iconCache.size > 100) {
    const firstKey = iconCache.keys().next().value
    if (firstKey) iconCache.delete(firstKey)
  }
  iconCache.set(cacheKey, newIcon)

  return newIcon
}

function createVehicleIcon(
  feature: VehicleFeature,
  isPride?: boolean
): L.Icon | L.DivIcon {
  const icon_size = getVehicleIconSize(feature)
  let icon = 'bus-yellow'
  icon = getIconName(feature.properties)

  const prideVehicle = isPride ?? isPrideVehicle(feature)

  if (prideVehicle) {
    return L.divIcon({
      className: 'vehicle-pride-icon',
      iconSize: L.point(icon_size, icon_size),
      iconAnchor: L.point(icon_size / 2, icon_size / 2),
      html: `<span class="vehicle-pride-icon__ring"><img class="vehicle-pride-icon__image" src="/images/icons/${icon}.svg" alt="" width="${icon_size}" height="${icon_size}" /></span>`
    })
  }

  return L.icon({
    iconUrl: `/images/icons/${icon}.svg`,
    iconSize: L.point(icon_size, icon_size)
  }) as L.Icon
}

// Global variable to store all vehicle features for stop predictions
let allVehicleFeatures: VehicleFeature[] = []

type PopupVehicleState = {
  id: string
  route: string
  routeBadge: string
  prideVehicle: boolean
  prideDescription: string
  stopHtml: string
  stopLabel: string
  destination: string
  showDestination: boolean
  status: string
  vehicleId: string
  eta: string
  speed: string
  occupancy: string
  platform: string
  updatedTimestamp: string
  formattedUpdatedTime: string
  alertsHtml: string
  alertsCount: number
  alertsVisible: boolean
  showTrack: boolean
  trackAction: 'track-vehicle' | 'untrack-vehicle'
  trackLabel: string
}

function ensurePopupStateFactory(): void {
  if (typeof window === 'undefined') return
  const popupWindow = window as typeof window & {
    __popupState?: (encoded: string) => Record<string, unknown>
  }
  if (typeof popupWindow.__popupState === 'function') return
  popupWindow.__popupState = (encoded: string): Record<string, unknown> => {
    const state = JSON.parse(decodeURIComponent(encoded)) as PopupVehicleState
    return {
      ...state,
      formattedUpdatedTime: formatDistanceToNow(state.updatedTimestamp, {
        addSuffix: true
      }),
      init() {
        const s = this as unknown as {
          updatedTimestamp: string
          formattedUpdatedTime: string
          _updateTimer?: ReturnType<typeof setInterval>
        }
        if (s._updateTimer) clearInterval(s._updateTimer)
        s._updateTimer = setInterval(() => {
          s.formattedUpdatedTime = formatDistanceToNow(s.updatedTimestamp, {
            addSuffix: true
          })
        }, 30_000)
      },
      destroy() {
        const s = this as unknown as {
          _updateTimer?: ReturnType<typeof setInterval>
        }
        if (s._updateTimer) {
          clearInterval(s._updateTimer)
        }
      }
    }
  }
}

export function updateVehicleFeatures(features: VehicleFeature[]): void {
  allVehicleFeatures = features
}

function buildStopPopupContent(stopName: string): string {
  const incomingVehicles = getIncomingVehicles(stopName)
  let vehicleInfo = ''
  if (incomingVehicles.length > 0) {
    vehicleInfo =
      '<div class="mt-3 border-t border-slate-200 pt-2"><span class="text-xs font-semibold uppercase tracking-wide text-slate-700">Incoming Vehicles</span>'
    incomingVehicles.forEach((vehicle) => {
      const route = sanitizePopupText(vehicle.properties.route || 'Unknown')
      const eta = sanitizePopupText(vehicle.properties.stop_eta || 'Unknown')
      const headsign = sanitizePopupText(
        vehicle.properties.headsign ||
          vehicle.properties.stop ||
          'Unknown destination'
      )
      const vehicleCoords = vehicle.geometry.coordinates
      if (vehicleCoords && vehicleCoords.length >= 2) {
        vehicleInfo += `<div class="mt-1"><a href="#" data-action="move-to-stop" data-lat="${vehicleCoords[1]}" data-lng="${vehicleCoords[0]}" class="popup-link font-medium">${route}</a> <span class="text-slate-800">to ${headsign}</span> <span class="text-xs text-slate-700">ETA: ${eta}</span></div>`
      } else {
        vehicleInfo += `<div class="mt-1"><span class="popup-link font-medium">${route}</span> <span class="text-slate-800">to ${headsign}</span> <span class="text-xs text-slate-700">ETA: ${eta}</span></div>`
      }
    })
    vehicleInfo += '</div>'
  }
  return sanitizePopupHtml(
    `<div class="${popupLayoutClasses.shell}"><div class="font-semibold ${popupColorClasses.headingText}">${sanitizePopupText(stopName)} Stop</div>${vehicleInfo}</div>`
  )
}

function isAmtrakRoute(route: string | undefined): boolean {
  if (!route) return false
  return (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional')
  )
}

// Function to get incoming vehicles for a stop
function getIncomingVehicles(stopName: string): VehicleFeature[] {
  if (!stopName) return []

  return allVehicleFeatures
    .filter(
      (vehicle) =>
        vehicle.properties.stop &&
        vehicle.properties.stop
          .toLowerCase()
          .includes(stopName.toLowerCase()) &&
        vehicle.properties.stop_eta &&
        vehicle.properties['marker-symbol'] !== 'building'
    )
    .slice(0, 3) // Limit to next 3 incoming vehicles
}

/**
 * Produces popup HTML for a vehicle by assembling display fields, route alert
 * fragments, and serialized Alpine state used by event-delegated popup
 * actions.
 *
 * @param feature - Vehicle feature represented by the popup.
 * @param alerts - Cached service alerts used for route matching.
 * @param isTracking - Whether this vehicle is currently tracked.
 * @returns Popup HTML markup.
 */
export function buildVehiclePopupContent(
  feature: VehicleFeature,
  alerts: Alert[],
  isTracking: boolean = false
): string {
  ensurePopupStateFactory()

  const update_time = new Date(feature.properties['update_time'] || Date.now())

  let speed = ''
  if (
    feature.properties['speed'] &&
    feature.properties['status'] != 'STOPPED_AT'
  ) {
    speed = sanitizePopupText(`${feature.properties.speed} mph`)
  }

  let occupancy = ''
  if (feature.properties['occupancy_status']) {
    occupancy = sanitizePopupText(feature.properties['occupancy_status'])
  }

  let eta = ''
  if (feature.properties['stop_eta']) {
    eta = sanitizePopupText(feature.properties['stop_eta'])
  }

  let platform_prediction = ''
  if (
    !feature.properties.stop?.toLowerCase().includes('track') &&
    feature.properties['platform_prediction']
  ) {
    platform_prediction = sanitizePopupText(
      feature.properties['platform_prediction']
    )
  }

  const stopText = sanitizePopupText(feature.properties.stop || '')
  let stopDisplay = stopText
  if (feature.properties.stop && feature.properties['stop-coordinates']) {
    const coords = feature.properties['stop-coordinates']
    if (coords && coords.length >= 2) {
      stopDisplay = `<a href="#" data-action="move-to-stop" data-lat="${coords[1]}" data-lng="${coords[0]}" class="popup-link">${stopText}</a>`
    }
  }

  const routeAlerts = getAlertsForRoute(alerts, feature.properties.route || '')
  const alertsHtml =
    routeAlerts.length > 0
      ? routeAlerts.map((a) => formatAlertForPopup(a)).join('')
      : ''

  const idStr = String(feature.id ?? '')
  const trackLabel = isTracking ? 'Stop tracking' : 'Track vehicle'
  const prideVehicle = isPrideVehicle(feature)
  const popupShellClass = prideVehicle
    ? `${popupLayoutClasses.shell} popup-content-shell--pride`
    : popupLayoutClasses.shell
  const statusChipClass = vehicleStatusChipClass(
    feature.properties.status || ''
  )

  const popupState: PopupVehicleState = {
    id: sanitizePopupText(idStr),
    route: sanitizePopupText(feature.properties.route || ''),
    routeBadge: getRouteBadgeHtml(feature.properties.route || ''),
    prideVehicle,
    prideDescription: sanitizePopupText(PRIDE_VEHICLE_POPUP_DESCRIPTION),
    stopHtml: stopDisplay,
    stopLabel:
      feature.properties.status === 'STOPPED_AT'
        ? 'Stopped at'
        : 'Next stop is',
    destination: sanitizePopupText(
      feature.properties.headsign || feature.properties.stop || ''
    ),
    showDestination: true,
    status: niceStatus(feature.properties.status || ''),
    vehicleId: feature?.id ? sanitizePopupText(String(feature.id)) : '',
    eta,
    speed,
    occupancy,
    platform: platform_prediction,
    updatedTimestamp: update_time.toISOString(),
    formattedUpdatedTime: '',
    alertsHtml,
    alertsCount: routeAlerts.length,
    alertsVisible: false,
    showTrack: !isAmtrakRoute(feature.properties.route),
    trackAction: isTracking ? 'untrack-vehicle' : 'track-vehicle',
    trackLabel
  }
  const sanitizedPopupState: PopupVehicleState = {
    ...popupState,
    stopHtml: sanitizePopupHtml(popupState.stopHtml),
    alertsHtml: sanitizePopupHtml(popupState.alertsHtml)
  }
  const encodedState = encodeURIComponent(
    JSON.stringify(sanitizedPopupState)
  ).replace(/'/g, '%27')

  return sanitizePopupHtml(`<div class="${popupShellClass}" x-data="window.__popupState('${encodedState}')">
    <div class="mb-3 flex flex-wrap items-center gap-1.5">
      <span class="inline-flex items-center" x-html="routeBadge"></span>
      <span class="popup-pride-badge" x-show="prideVehicle">Pride</span>
    </div>
    <div class="popup-pride-row mb-2" x-show="prideVehicle">
      <span class="text-sm text-slate-900" x-text="prideDescription"></span>
    </div>
    <div class="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <div x-show="stopHtml" class="flex items-start gap-2">
        <span class="material-symbols-rounded mt-0.5 text-[18px] text-slate-400">location_on</span>
        <div class="min-w-0">
          <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500" x-text="stopLabel"></div>
          <div class="text-sm font-semibold text-slate-900"><span x-html="stopHtml"></span></div>
        </div>
      </div>
      <div x-show="showDestination" class="mt-1.5 flex items-center gap-2 text-slate-700">
        <span class="material-symbols-rounded text-[18px] text-slate-400">alt_route</span>
        <span class="text-sm" x-text="destination"></span>
      </div>
    </div>
    <div class="mt-2 grid grid-cols-2 gap-1">
      <div class="rounded-md border border-slate-200 ${statusChipClass} px-1.5 py-1">
        <div class="flex items-center gap-0.5 opacity-70">
          <span class="material-symbols-rounded text-[11px]">device_hub</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">Status</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight" x-text="status"></div>
      </div>
      <div x-show="speed" class="rounded-md border border-slate-200 bg-white px-1.5 py-1">
        <div class="flex items-center gap-0.5 text-slate-500">
          <span class="material-symbols-rounded text-[11px]">speed</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">Speed</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight text-slate-900" x-text="speed"></div>
      </div>
      <div x-show="eta" class="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-1">
        <div class="flex items-center gap-0.5 text-emerald-700">
          <span class="material-symbols-rounded text-[11px]">schedule</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">ETA</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight text-emerald-900" x-text="eta"></div>
      </div>
      <div x-show="occupancy" class="rounded-md border border-slate-200 bg-white px-1.5 py-1">
        <div class="flex items-center gap-0.5 text-slate-500">
          <span class="material-symbols-rounded text-[11px]">groups</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">Occupancy</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight text-slate-900" x-text="occupancy"></div>
      </div>
      <div x-show="platform" class="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-1">
        <div class="flex items-center gap-0.5 text-amber-700">
          <span class="material-symbols-rounded text-[11px]">signpost</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">Platform</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight text-amber-900" x-text="platform"></div>
      </div>
      <div x-show="vehicleId" class="rounded-md border border-slate-200 bg-white px-1.5 py-1">
        <div class="flex items-center gap-0.5 text-slate-500">
          <span class="material-symbols-rounded text-[11px]">tag</span>
          <span class="text-[9px] font-semibold uppercase tracking-wide">Vehicle</span>
        </div>
        <div class="mt-px text-xs font-bold leading-tight text-slate-900" x-text="vehicleId"></div>
      </div>
    </div>
    <template x-if="alertsCount > 0">
      <div class="mt-2">
        <button @click.prevent="alertsVisible = !alertsVisible" class="flex w-full items-center gap-2 rounded-lg border border-amber-300 bg-amber-100 px-2.5 py-1.5 text-left text-amber-900 transition hover:bg-amber-200">
          <span class="material-symbols-rounded text-[18px]">warning</span>
          <span class="text-xs font-semibold uppercase tracking-wide">Service Alerts (<span x-text="alertsCount"></span>)</span>
          <span class="ml-auto material-symbols-rounded text-[18px]" x-text="alertsVisible ? 'expand_less' : 'expand_more'"></span>
        </button>
        <div x-show="alertsVisible" x-transition class="mt-1.5 space-y-1" x-html="alertsHtml"></div>
      </div>
    </template>
    <div class="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
      <span class="material-symbols-rounded text-[14px]">update</span>
      <span>Updated <span x-text="formattedUpdatedTime"></span></span>
    </div>
    <div x-show="showTrack" class="mt-2">
      <a href="#" x-show="trackAction === 'track-vehicle'" data-action="track-vehicle" :data-vehicle-id="id" class="popup-action-btn popup-action-btn--track flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition">
        <span class="material-symbols-rounded text-[18px]">my_location</span>
        <span x-text="trackLabel"></span>
      </a>
      <a href="#" x-show="trackAction === 'untrack-vehicle'" data-action="untrack-vehicle" class="popup-action-btn popup-action-btn--untrack flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition">
        <span class="material-symbols-rounded text-[18px]">location_disabled</span>
        <span x-text="trackLabel"></span>
      </a>
    </div>
  </div>`)
}

export function onEachFeature(feature: VehicleFeature, layer: L.Layer): void {
  if (feature.geometry.type === 'LineString' && feature.properties.route) {
    layer.bindPopup(sanitizePopupHtml(`<b>${feature.properties.route}</b>`))
  }
  if (feature.geometry.type === 'Point') {
    if (feature.properties['marker-symbol'] === 'building') {
      const stopName = feature.properties.name || 'Unknown Stop'
      layer.bindPopup(() => buildStopPopupContent(stopName))
    } else {
      const popup = L.popup({ autoPan: true, closeOnEscapeKey: true })
      popup.setContent(buildVehiclePopupContent(feature, cachedAlerts))
      layer.bindPopup(popup)
    }
  }
}
