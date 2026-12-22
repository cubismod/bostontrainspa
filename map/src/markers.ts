import {
  formatStopName,
  vehicleLastStop,
  vehicleStopPrefix
} from './vehicle-stop'
import { formatHeadsign } from './headsign'
import * as L from 'leaflet'
import { formatDistanceToNow } from 'date-fns'

import {
  Alert,
  fetchAlerts,
  getAlertsForRoute,
  formatAlertForPopup
} from './alerts'
import { getConfig } from './config'
import { getLeafletBottomOffset, getLeafletTopOffset } from './leaflet-offset'
import {
  getRouteAlignedBearing,
  getShapesFromLayerGroup
} from './geometry-utils'
import { getShapesLayerGroupForRoute } from './layer-groups'
import {
  sanitizePopupFragmentHtml,
  sanitizePopupTemplate,
  sanitizePopupText
} from './popup-sanitizer'
import { VehicleFeature } from './types'
import {
  DEFAULT_VEHICLE_ICON_MODE,
  isVehicleHeadingMode,
  type HeadingVehicleIconMode,
  type VehicleIconMode
} from './vehicle-icon-mode'
import {
  DEFAULT_VEHICLE_ICON_SIZE,
  DYNAMIC_ICON_BASE_ZOOM,
  quantizeIconZoom,
  scaleVehicleIconSize,
  type VehicleIconSize,
  type ZoomSizingOptions
} from './vehicle-icon-size'
import { getVehicleTypeIcon, isCommuterRailRoute } from './route-classification'
import {
  getRouteBadgeHtml,
  getRouteDisplayName,
  getVehicleColor,
  niceStatus
} from './utils'

const vehicles_url = getConfig().vehiclesUrl
const prideVehicleIds = new Set(getConfig().prideVehicleIds)
const PRIDE_CAMPAIGN_MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'numeric'
})
export const PRIDE_VEHICLE_POPUP_DESCRIPTION =
  'The MBTA Pride Train is wrapped in a lovely pride livery to celebrate the best month of the year.'
export const HOLIDAY_VEHICLE_POPUP_DESCRIPTION =
  'This vehicle is part of the MBTA holiday fleet.'
const HOLIDAY_EMBLEM =
  '<span class="material-symbols-rounded holiday-emblem" aria-hidden="true">ac_unit</span>'
const HOLIDAY_MARKER_LIGHTS =
  '<span class="holiday-marker-lights" aria-hidden="true"></span>'

let cachedAlerts: Alert[] = []
let alertsLoaded = false
let vehicleIconMode: VehicleIconMode = DEFAULT_VEHICLE_ICON_MODE
let vehicleIconSizePreference: VehicleIconSize = DEFAULT_VEHICLE_ICON_SIZE
let dynamicZoomIconSizingEnabled = false
let vehicleIconZoom: number = DYNAMIC_ICON_BASE_ZOOM

const iconCache = new Map<string, L.Icon | L.DivIcon>()
// Extra room for the popup tip and visual gap above the bottom dock.
const POPUP_BOTTOM_PADDING_PX = 32

type PopupColorClasses = {
  headingText: string
}

type PopupLayoutClasses = {
  shell: string
}

const popupColorClasses: PopupColorClasses = {
  headingText: 'text-slate-100'
}

function vehicleStatusChipClass(status: string): string {
  switch (status) {
    case 'INCOMING_AT':
      return 'popup-status--incoming'
    case 'IN_TRANSIT_TO':
      return 'popup-status--moving'
    case 'STOPPED_AT':
      return 'popup-status--stopped'
    default:
      return 'popup-status--stopped'
  }
}

const popupLayoutClasses: PopupLayoutClasses = {
  shell: 'popup-content-shell'
}

export function clearIconCache(): void {
  iconCache.clear()
}

export function setVehicleIconMode(mode: VehicleIconMode): void {
  if (vehicleIconMode === mode) return
  vehicleIconMode = mode
  clearIconCache()
}

export function getVehicleIconMode(): VehicleIconMode {
  return vehicleIconMode
}

export function setVehicleIconSizePreference(size: VehicleIconSize): void {
  if (vehicleIconSizePreference === size) return
  vehicleIconSizePreference = size
  clearIconCache()
}

export function getVehicleIconSizePreference(): VehicleIconSize {
  return vehicleIconSizePreference
}

export function setDynamicZoomIconSizing(enabled: boolean): void {
  if (dynamicZoomIconSizingEnabled === enabled) return
  dynamicZoomIconSizingEnabled = enabled
  clearIconCache()
}

export function getDynamicZoomIconSizing(): boolean {
  return dynamicZoomIconSizingEnabled
}

/** Returns whether the quantized zoom bucket changed, so callers can redraw markers. */
export function setVehicleIconZoom(zoom: number): boolean {
  const quantized = quantizeIconZoom(zoom)
  if (vehicleIconZoom === quantized) return false
  vehicleIconZoom = quantized
  if (dynamicZoomIconSizingEnabled) clearIconCache()
  return true
}

export function getVehicleIconZoom(): number {
  return vehicleIconZoom
}

function getZoomSizingOptions(): ZoomSizingOptions | undefined {
  return dynamicZoomIconSizingEnabled
    ? { enabled: true, zoom: vehicleIconZoom }
    : undefined
}

function getIconCacheKey(
  markerSymbol?: string,
  markerColor?: string,
  markerSize?: string,
  route?: string,
  bearing?: number,
  isPrideVehicle?: boolean,
  isHolidayVehicle?: boolean
): string {
  let bearingKey = ''
  if (
    isVehicleHeadingMode(vehicleIconMode) &&
    bearing !== undefined &&
    Number.isFinite(bearing)
  ) {
    bearingKey = String(quantizeBearing(bearing))
  }
  return `${vehicleIconMode}|${vehicleIconSizePreference}|${dynamicZoomIconSizingEnabled ? vehicleIconZoom : 'off'}|${markerSymbol ?? ''}|${markerColor ?? ''}|${markerSize ?? ''}|${route ?? ''}|${bearingKey}|${isPrideVehicle ? 'pride' : ''}|${isHolidayVehicle ? 'holiday' : ''}`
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
  const color = getVehicleColor(feature.properties)
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#3e2426'
}

export function isPrideVehicle(
  feature: VehicleFeature,
  now = Date.now()
): boolean {
  const carriages = feature.properties.carriages
  if (!Array.isArray(carriages) || prideVehicleIds.size === 0) {
    return false
  }

  const matchesPrideFleet = carriages.some((carriage) =>
    prideVehicleIds.has(String(carriage))
  )
  if (!matchesPrideFleet) return false

  const month = Number(PRIDE_CAMPAIGN_MONTH_FORMATTER.format(now))
  return month >= 6 && month <= 8
}

// Midnight Jan 1 in Boston (EST), keeping the campaign active through Dec 31.
const HOLIDAY_CAMPAIGN_END = Date.parse('2027-01-01T05:00:00.000Z')
const BOSTON_MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  month: 'numeric'
})
// The live feed identifies a commuter rail train by its cab car, not by the
// locomotive in the consist. MBTA publishes no carriage IDs for commuter rail,
// so the locomotive numbers cannot be matched against the feed. Match on the
// commuter rail route type, not a specific line: equipment can switch between
// the north and south sides of the system. Restrict to December so these cab
// cars are not highlighted during ordinary service.
const HOLIDAY_COMMUTER_RAIL_CAB_CARS = new Set(['1800', '1801'])
const HOLIDAY_TRAIN_CARRIAGE_IDS = new Set([
  '700',
  '701',
  '714',
  '715',
  '762',
  '763',
  '1462',
  '1463',
  '1502',
  '1503',
  '1410',
  '1411',
  '1962',
  '1963',
  '1938',
  '1939',
  '1940',
  '1941',
  '3875',
  '3704'
])
const HOLIDAY_BUS_IDS = new Set(['2027', '1981'])

export function isHolidayVehicle(
  feature: VehicleFeature,
  now = Date.now()
): boolean {
  if (now >= HOLIDAY_CAMPAIGN_END) return false

  const vehicleId = String(feature.id ?? '')
  if (
    feature.properties['marker-symbol'] === 'bus' &&
    HOLIDAY_BUS_IDS.has(vehicleId)
  ) {
    return true
  }

  const cabCarId = String(feature.id ?? '').replace(/^0+(?=\d)/, '')
  if (
    HOLIDAY_COMMUTER_RAIL_CAB_CARS.has(cabCarId) &&
    isCommuterRailRoute(feature.properties.route ?? '') &&
    Number(BOSTON_MONTH_FORMATTER.format(now)) === 12
  ) {
    return true
  }

  const carriages = feature.properties.carriages
  return (
    Array.isArray(carriages) &&
    carriages.some((carriage) =>
      HOLIDAY_TRAIN_CARRIAGE_IDS.has(String(carriage).replace(/^0+(?=\d)/, ''))
    )
  )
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
  if (
    isVehicleHeadingMode(vehicleIconMode) &&
    !hasVehicleBearing(feature) &&
    feature.properties.route &&
    feature.properties['marker-symbol'] !== 'building' &&
    feature.properties.status !== 'STOPPED_AT'
  ) {
    try {
      const shapesGroup = getShapesLayerGroupForRoute(feature.properties.route)
      const routeShapes = getShapesFromLayerGroup(shapesGroup)

      return {
        feature: withRouteAlignedBearing(feature, latlng, routeShapes),
        latlng
      }
    } catch (error) {
      console.warn('Error aligning vehicle bearing to route:', error)
      return { feature, latlng }
    }
  }

  return { feature, latlng }
}

function createHeadingIcon(
  shape: HeadingVehicleIconMode,
  feature: VehicleFeature,
  isPride?: boolean,
  isHoliday?: boolean
): L.DivIcon {
  const iconSize = scaleVehicleIconSize(
    Math.max(getVehicleIconSize(feature) + 8, 34),
    vehicleIconSizePreference,
    getZoomSizingOptions()
  )
  const color = getVehicleLineColor(feature)
  const bearing = quantizeBearing(getVehicleBearing(feature))
  const prideVehicle = isPride ?? isPrideVehicle(feature)
  const holidayVehicle = isHoliday ?? isHolidayVehicle(feature)
  const prideClass = prideVehicle ? ` vehicle-${shape}-icon--pride` : ''
  const holidayClass = holidayVehicle ? ` vehicle-${shape}-icon--holiday` : ''

  return L.divIcon({
    className: `vehicle-${shape}-icon${prideClass}${holidayClass}`,
    iconSize: L.point(iconSize, iconSize),
    iconAnchor: L.point(iconSize / 2, iconSize / 2),
    html: `<span class="vehicle-${shape}-icon__shape" style="--vehicle-icon-color: ${color}; --vehicle-icon-bearing: ${bearing}deg;"><span class="vehicle-${shape}-icon__fill"></span>${holidayVehicle ? HOLIDAY_MARKER_LIGHTS : ''}</span>`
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
  if (props.route && props.route.startsWith('Boat')) {
    return 'ferry'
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
 * Builds a Leaflet marker for one feature, including route-aligned bearing
 * and route-specific icon selection.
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
    station = formatStopName(feature.properties.stop || '')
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
    title: [
      feature.id,
      getRouteDisplayName(feature.properties.route || ''),
      status,
      station
    ]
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
  const holidayVehicle = isHolidayVehicle(feature)

  const cacheKey = getIconCacheKey(
    feature.properties['marker-symbol'],
    feature.properties['marker-color'],
    feature.properties['marker-size'],
    feature.properties.route,
    feature.properties.bearing,
    prideVehicle,
    holidayVehicle
  )

  const cached = iconCache.get(cacheKey)
  if (cached) {
    return cached
  }

  const newIcon = isVehicleHeadingMode(vehicleIconMode)
    ? createHeadingIcon(vehicleIconMode, feature, prideVehicle, holidayVehicle)
    : createVehicleIcon(feature, prideVehicle, holidayVehicle)

  if (iconCache.size > 100) {
    const firstKey = iconCache.keys().next().value
    if (firstKey) iconCache.delete(firstKey)
  }
  iconCache.set(cacheKey, newIcon)

  return newIcon
}

function createVehicleIcon(
  feature: VehicleFeature,
  isPride?: boolean,
  isHoliday?: boolean
): L.Icon | L.DivIcon {
  const icon_size = scaleVehicleIconSize(
    getVehicleIconSize(feature),
    vehicleIconSizePreference,
    getZoomSizingOptions()
  )
  let icon = 'bus-yellow'
  icon = getIconName(feature.properties)

  const prideVehicle = isPride ?? isPrideVehicle(feature)
  const holidayVehicle = isHoliday ?? isHolidayVehicle(feature)

  if (holidayVehicle) {
    return L.divIcon({
      className: 'vehicle-holiday-icon',
      iconSize: L.point(icon_size, icon_size),
      iconAnchor: L.point(icon_size / 2, icon_size / 2),
      html: `<span class="vehicle-holiday-icon__ring"><img class="vehicle-holiday-icon__image" src="/images/icons/${icon}.svg" alt="" width="${icon_size}" height="${icon_size}" />${HOLIDAY_MARKER_LIGHTS}</span>`
    })
  }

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
  holidayVehicle: boolean
  holidayDescription: string
  stopHtml: string
  stopLabel: string
  lastStop: string
  destination: string
  status: string
  vehicleId: string
  speed: string
  occupancy: string
  platform: string
  platformCode: string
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
      '<div class="mt-3 border-t border-slate-200 pt-2"><span class="text-xs font-semibold uppercase tracking-wide text-slate-300">Incoming Vehicles</span>'
    incomingVehicles.forEach((vehicle) => {
      const route = sanitizePopupText(
        getRouteDisplayName(vehicle.properties.route || 'Unknown')
      )
      const eta = sanitizePopupText(vehicle.properties.stop_eta || 'Unknown')
      const headsign = sanitizePopupText(
        vehicle.properties.headsign ||
          formatStopName(vehicle.properties.stop || '') ||
          'Unknown destination'
      )
      const vehicleCoords = vehicle.geometry.coordinates
      if (vehicleCoords && vehicleCoords.length >= 2) {
        vehicleInfo += `<div class="mt-1"><a href="#" data-action="move-to-stop" data-lat="${vehicleCoords[1]}" data-lng="${vehicleCoords[0]}" class="popup-link font-medium">${route}</a> <span class="text-slate-200">${formatHeadsign(headsign)}</span> <span class="text-xs text-slate-300">ETA: ${eta}</span></div>`
      } else {
        vehicleInfo += `<div class="mt-1"><span class="popup-link font-medium">${route}</span> <span class="text-slate-200">${formatHeadsign(headsign)}</span> <span class="text-xs text-slate-300">ETA: ${eta}</span></div>`
      }
    })
    vehicleInfo += '</div>'
  }
  return sanitizePopupFragmentHtml(
    `<div class="${popupLayoutClasses.shell}"><div class="font-semibold ${popupColorClasses.headingText}">${sanitizePopupText(formatStopName(stopName))} Stop</div>${vehicleInfo}</div>`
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

  let platform_prediction = ''
  if (
    !feature.properties.stop?.toLowerCase().includes('track') &&
    feature.properties['platform_prediction']
  ) {
    platform_prediction = sanitizePopupText(
      feature.properties['platform_prediction']
    )
  }

  const stopText = sanitizePopupText(
    formatStopName(feature.properties.stop || '')
  )
  let stopDisplay = stopText
  if (feature.properties.stop && feature.properties['stop-coordinates']) {
    const coords = feature.properties['stop-coordinates']
    if (coords && coords.length >= 2) {
      stopDisplay = `<a href="#" data-action="move-to-stop" data-lat="${coords[1]}" data-lng="${coords[0]}" class="popup-link">${stopText}</a>`
    }
  }

  // MBTA severity 7+ represents high-priority disruptions shown in popups.
  const routeAlerts = getAlertsForRoute(
    alerts,
    feature.properties.route || ''
  ).filter(
    (alert) =>
      typeof alert.attributes.severity === 'number' &&
      Number.isFinite(alert.attributes.severity) &&
      alert.attributes.severity >= 7
  )
  const alertsHtml =
    routeAlerts.length > 0
      ? routeAlerts.map((a) => formatAlertForPopup(a)).join('')
      : ''

  const idStr = String(feature.id ?? '')
  const trackLabel = isTracking ? 'Stop tracking' : 'Track vehicle'
  const prideVehicle = isPrideVehicle(feature)
  const holidayVehicle = isHolidayVehicle(feature)
  const popupShellClass = [
    popupLayoutClasses.shell,
    prideVehicle ? 'popup-content-shell--pride' : '',
    holidayVehicle ? 'popup-content-shell--holiday' : ''
  ]
    .filter(Boolean)
    .join(' ')
  const statusChipClass = vehicleStatusChipClass(
    feature.properties.status || ''
  )

  const popupState: PopupVehicleState = {
    id: sanitizePopupText(idStr),
    route: sanitizePopupText(
      getRouteDisplayName(feature.properties.route || '')
    ),
    routeBadge: getRouteBadgeHtml(feature.properties.route || ''),
    prideVehicle,
    prideDescription: sanitizePopupText(PRIDE_VEHICLE_POPUP_DESCRIPTION),
    holidayVehicle,
    holidayDescription: sanitizePopupText(HOLIDAY_VEHICLE_POPUP_DESCRIPTION),
    stopHtml: stopDisplay,
    stopLabel: vehicleStopPrefix(feature.properties.status || ''),
    lastStop: sanitizePopupText(formatStopName(vehicleLastStop(feature))),
    destination: formatHeadsign(
      sanitizePopupText(
        feature.properties.headsign ||
          formatStopName(feature.properties.stop || '')
      )
    ),
    status: niceStatus(feature.properties.status || ''),
    vehicleId: feature?.id ? sanitizePopupText(String(feature.id)) : '',
    speed,
    occupancy,
    platform: platform_prediction,
    platformCode:
      feature.properties.status === 'STOPPED_AT'
        ? sanitizePopupText(feature.properties.platform_code || '')
        : '',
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
    stopHtml: sanitizePopupFragmentHtml(popupState.stopHtml),
    alertsHtml: sanitizePopupFragmentHtml(popupState.alertsHtml)
  }
  const encodedState = encodeURIComponent(
    JSON.stringify(sanitizedPopupState)
  ).replace(/'/g, '%27')

  return sanitizePopupTemplate(`<div class="${popupShellClass}" x-data="window.__popupState('${encodedState}')">
    <div class="popup-heading">
      <span class="material-symbols-rounded popup-vehicle-type" aria-hidden="true">${getVehicleTypeIcon(feature.properties.route || '')}</span>
      <span class="popup-route" x-html="routeBadge"></span>
      <span class="popup-pride-badge" x-show="prideVehicle">Pride</span>
      <div class="popup-destination" x-show="destination">
        <span class="popup-destination-name" x-text="destination"></span>
      </div>
    </div>
    <div class="popup-pride-row" x-show="prideVehicle">
      <span x-text="prideDescription"></span>
    </div>
    <div x-show="stopHtml || status" class="popup-stop">
      <span class="material-symbols-rounded" aria-hidden="true">location_on</span>
      <div x-show="stopHtml" class="popup-stop-details">
        <div class="popup-caption" x-text="stopLabel"></div>
        <div class="popup-stop-name" x-html="stopHtml"></div>
        <div class="popup-caption" x-show="lastStop">From <span x-text="lastStop"></span></div>
      </div>
      <span class="popup-status ${statusChipClass}">
        <span class="popup-status-dot" aria-hidden="true"></span>
        <span x-text="status"></span>
      </span>
    </div>
    <div class="popup-metrics">
      <div x-show="speed" class="popup-metric">
        <div class="popup-metric-label"><span class="material-symbols-rounded" aria-hidden="true">speed</span>Speed</div>
        <div class="popup-metric-value" x-text="speed"></div>
      </div>
      <div x-show="occupancy" class="popup-metric">
        <div class="popup-metric-label"><span class="material-symbols-rounded" aria-hidden="true">groups</span>Occupancy</div>
        <div class="popup-metric-value" x-text="occupancy"></div>
      </div>
      <div x-show="platform" class="popup-metric">
        <div class="popup-metric-label"><span class="material-symbols-rounded" aria-hidden="true">signpost</span>Platform</div>
        <div class="popup-metric-value" x-text="platform"></div>
      </div>
      <div x-show="platformCode" class="popup-metric">
        <div class="popup-metric-label"><span class="material-symbols-rounded" aria-hidden="true">signpost</span>Platform</div>
        <div class="popup-metric-value" x-text="platformCode"></div>
      </div>
      <div x-show="vehicleId" class="popup-metric">
        <div class="popup-metric-label"><span class="material-symbols-rounded" aria-hidden="true">tag</span>Vehicle</div>
        <div class="popup-metric-value popup-vehicle-id" x-text="vehicleId"></div>
      </div>
    </div>
    <template x-if="alertsCount > 0">
      <div class="popup-alerts">
        <button type="button" data-action="toggle-alerts" :aria-expanded="alertsVisible" class="popup-alerts-toggle">
          <span class="material-symbols-rounded" aria-hidden="true">warning</span>
          <span>Service alerts (<span x-text="alertsCount"></span>)</span>
          <span class="material-symbols-rounded popup-alerts-chevron" aria-hidden="true" x-text="alertsVisible ? 'expand_less' : 'expand_more'"></span>
        </button>
        <div x-show="alertsVisible" class="popup-alerts-content" x-html="alertsHtml"></div>
      </div>
    </template>
    <div class="popup-holiday-row" x-show="holidayVehicle">
      ${HOLIDAY_EMBLEM}
      <span x-text="holidayDescription"></span>
    </div>
    <div class="popup-updated">
      <span class="material-symbols-rounded" aria-hidden="true">update</span>
      <span>Updated <span x-text="formattedUpdatedTime"></span></span>
    </div>
    <div x-show="showTrack" class="popup-actions">
      <button type="button" x-show="trackAction === 'track-vehicle'" data-action="track-vehicle" :data-vehicle-id="id" class="popup-action-btn popup-action-btn--track">
        <span class="material-symbols-rounded" aria-hidden="true">my_location</span>
        <span x-text="trackLabel"></span>
      </button>
      <button type="button" x-show="trackAction === 'untrack-vehicle'" data-action="untrack-vehicle" class="popup-action-btn popup-action-btn--untrack">
        <span class="material-symbols-rounded" aria-hidden="true">location_disabled</span>
        <span x-text="trackLabel"></span>
      </button>
    </div>
  </div>`)
}

export function onEachFeature(feature: VehicleFeature, layer: L.Layer): void {
  if (feature.geometry.type === 'LineString' && feature.properties.route) {
    layer.bindPopup(
      sanitizePopupFragmentHtml(
        `<b>${sanitizePopupText(getRouteDisplayName(feature.properties.route))}</b>`
      )
    )
  }
  if (feature.geometry.type === 'Point') {
    if (feature.properties['marker-symbol'] === 'building') {
      const stopName = feature.properties.name || 'Unknown Stop'
      layer.bindPopup(() => buildStopPopupContent(stopName))
    } else {
      const topOffset = getLeafletTopOffset()
      const popup = L.popup({
        autoPan: true,
        closeOnEscapeKey: true,
        autoPanPaddingTopLeft: L.point(16, topOffset + 16),
        autoPanPaddingBottomRight: L.point(
          16,
          getLeafletBottomOffset() + POPUP_BOTTOM_PADDING_PX
        )
      })
      popup.setContent(buildVehiclePopupContent(feature, cachedAlerts))
      layer.bindPopup(popup)
      layer.on('popupopen', (event: L.PopupEvent) => {
        event.popup.options.autoPanPaddingTopLeft = L.point(
          16,
          getLeafletTopOffset() + 16
        )
        event.popup.options.autoPanPaddingBottomRight = L.point(
          16,
          getLeafletBottomOffset() + POPUP_BOTTOM_PADDING_PX
        )
        event.popup.update()
      })
    }
  }
}
