import * as L from 'leaflet'
import type { Alert } from './alerts'
import { getStopAlerts, isHighSeverityStopAlert } from './stop-alerts'
import type { VehicleFeature } from './types'
import type { NearestVehicleView } from './ui-store'
import { toVehicleView } from './nearby-view'
import { getRouteBadgesHtml, getRouteDisplayName, return_colors } from './utils'
import { getLeafletBottomOffset } from './leaflet-offset'
import { getVehicleTypeIcon } from './route-classification'
import { createStopPositioner, type StopRouteShape } from './stop-position'
import { formatHeadsign } from './headsign'
import { mapMotionArgs } from './accessibility'

const MAJOR_STATION_IDS = new Set(['place-north', 'place-sstat', 'place-bbsta'])

export interface RouteStop {
  id: string
  attributes: {
    name: string
    latitude?: number | null
    longitude?: number | null
    platform_name?: string | null
    platform_code?: string | null
  }
}

export interface MapStop extends RouteStop {
  routes: string[]
}

/** Match the reported current/next stop, including platform-to-station IDs. */
function servesStop(stop: MapStop, feature: VehicleFeature): boolean {
  const properties = feature.properties
  if (
    !stop.routes.includes(properties.route || '') ||
    !['STOPPED_AT', 'INCOMING_AT', 'IN_TRANSIT_TO'].includes(
      properties.status || ''
    )
  )
    return false
  if (properties.stop_id === stop.id || properties.parent_stop_id === stop.id)
    return true
  // IDs are authoritative when both endpoints identify the station or platform.
  if (
    properties.parent_stop_id ||
    (properties.stop_id && !stop.id.startsWith('place-'))
  )
    return false
  // Older feeds may omit a parent station ID. Require an exact normalized name.
  const normalize = (name: string) =>
    name.trim().replace(/\s+/g, ' ').toLowerCase()
  return (
    !!properties.stop &&
    normalize(properties.stop) === normalize(stop.attributes.name)
  )
}

/** Reuse nearby distances and ETAs for vehicles approaching or stopped here. */
export function getStopVehicles(stop: MapStop, features: VehicleFeature[]) {
  const center = {
    lat: stop.attributes.latitude!,
    lng: stop.attributes.longitude!
  }
  return features
    .filter((feature) => servesStop(stop, feature))
    .map((feature) => toVehicleView(feature, center, true))
    .filter(
      (view): view is NearestVehicleView =>
        view !== null && Number.isFinite(view.distance)
    )
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 6)
}

function textElement(
  tag: string,
  className: string,
  text: string
): HTMLElement {
  const element = document.createElement(tag)
  element.className = className
  element.textContent = text
  return element
}

export function buildStopPopup(
  stop: MapStop,
  features: VehicleFeature[],
  onVehicleSelect?: (id: string) => void,
  alerts: Alert[] = []
): HTMLElement {
  return renderStopPopup(
    stop,
    getStopVehicles(stop, features),
    onVehicleSelect,
    getStopAlerts(stop, alerts, features)
  )
}

function renderStopPopup(
  stop: MapStop,
  vehicles: NearestVehicleView[],
  onVehicleSelect?: (id: string) => void,
  alerts: Alert[] = []
): HTMLElement {
  const root = document.createElement('div')
  root.className = 'popup-content-shell stop-popup'
  function appendAlerts(): void {
    for (const alert of alerts)
      root.append(
        textElement(
          'p',
          `alert-stop-popup-item${isHighSeverityStopAlert(alert) ? ' alert-stop-popup-item--high' : ''}`,
          alert.attributes.header
        )
      )
  }
  if (!vehicles.length) {
    root.append(
      textElement(
        'h2',
        'popup-heading popup-destination-name',
        stop.attributes.name
      )
    )
    appendAlerts()
    return root
  }
  const badges = document.createElement('div')
  badges.className = 'popup-heading route-badges'
  badges.innerHTML = getRouteBadgesHtml(stop.routes)
  root.append(badges)
  const station = document.createElement('div')
  station.className = 'popup-stop'
  const stationIcon = textElement(
    'span',
    'material-symbols-rounded',
    'location_on'
  )
  stationIcon.setAttribute('aria-hidden', 'true')
  const stationDetails = document.createElement('div')
  stationDetails.className = 'popup-stop-details'
  stationDetails.append(
    textElement('div', 'popup-caption', 'Stop'),
    textElement('h2', 'popup-stop-name', stop.attributes.name)
  )
  const platform =
    stop.attributes.platform_name || stop.attributes.platform_code
  if (platform)
    stationDetails.append(
      textElement('div', 'popup-caption', `Platform ${platform}`)
    )
  station.append(stationIcon, stationDetails)
  root.append(station)
  const list = document.createElement('ul')
  list.className = 'popup-metrics stop-popup-vehicles'
  list.setAttribute('role', 'list')
  for (const vehicle of vehicles) {
    const row = document.createElement('li')
    row.className = 'stop-popup-vehicle'
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'stop-popup-vehicle-button'
    button.dataset.vehicleId = vehicle.id
    button.addEventListener('click', () => onVehicleSelect?.(vehicle.id))
    const vehicleIcon = textElement(
      'span',
      'material-symbols-rounded popup-vehicle-type',
      getVehicleTypeIcon(vehicle.route)
    )
    vehicleIcon.setAttribute('aria-hidden', 'true')
    const details = document.createElement('div')
    details.className = 'popup-stop-details stop-popup-vehicle-details'
    const stopped = vehicle.status === 'STOPPED_AT'
    const status = document.createElement('div')
    status.className = `popup-status stop-popup-status${stopped ? '' : ' popup-status--incoming'}`
    const icon = textElement(
      'span',
      'material-symbols-rounded',
      stopped ? 'pin_drop' : 'login'
    )
    icon.setAttribute('aria-hidden', 'true')
    const label = stopped ? 'Stopped' : 'Arriving'
    const eta =
      !stopped && !/^(arriving|now)$/i.test(vehicle.stopEta)
        ? vehicle.stopEta
        : ''
    const statusText = `${label}${eta ? ` · ${eta}` : ''}`
    button.setAttribute(
      'aria-label',
      `${statusText}. View ${vehicle.route} vehicle ${vehicle.id} ${formatHeadsign(vehicle.headsign || 'its destination')} on the map`
    )
    status.append(icon, textElement('span', '', statusText))
    details.append(
      textElement(
        'div',
        'popup-destination-name',
        vehicle.headsign
          ? `${vehicle.route} to ${vehicle.headsign}`
          : vehicle.route
      )
    )
    details.append(status)
    details.append(
      textElement(
        'div',
        'popup-caption',
        `${vehicle.id} · ${vehicle.distance.toFixed(1)} mi away`
      )
    )
    const chevron = textElement(
      'span',
      'material-symbols-rounded',
      'chevron_right'
    )
    chevron.setAttribute('aria-hidden', 'true')
    button.append(vehicleIcon, details, chevron)
    row.append(button)
    list.append(row)
  }
  root.append(list)
  appendAlerts()
  return root
}

/** Lazy, cached stop requests; station IDs shared by routes become one marker. */
export function createStopsLayer(options: {
  map: L.Map
  baseUrl: string
  getFeatures: () => VehicleFeature[]
  isRouteVisible: (route: string) => boolean
  onStatus: (message: string) => void
  onVehicleSelect?: (id: string) => void
}) {
  const { map } = options
  const pane = map.createPane('stops')
  // Above Leaflet's vehicle marker pane (600), below tooltips (650) and popups (700).
  pane.style.zIndex = '610'
  pane.classList.add('stop-markers-pane')
  const stops = new Map<string, MapStop>()
  const markers = new Map<string, L.Marker>()
  const markerRoutes = new Map<string, string>()
  const positions = new Map<string, { routes: string; latlng: L.LatLng }>()
  const icons = new Map<string, L.DivIcon>()
  const routes = new Set<string>()
  const loaded = new Set<string>()
  const pending = new Set<string>()
  const failed = new Set<string>()
  const stopListeners = new Set<() => void>()
  let positionStop = createStopPositioner([])
  let alerts: Alert[] = []
  let alertTimer: ReturnType<typeof setInterval> | undefined
  let alertRequest: AbortController | undefined
  let enabled = false
  let selectedStopId: string | null = null
  let searchRequested = false
  let activeRequests = 0
  let openStop: MapStop | null = null
  let openRoot: HTMLElement | null = null
  let popupHash = ''
  let lastOpacity = -1
  let visibilityFrame: number | undefined
  let fadeTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  // City-wide views stay clear; stops fade in over two zoom levels.
  function zoomOpacity(zoom = map.getZoom()): number {
    return Math.max(0, Math.min(1, (zoom - 13) / 2))
  }

  function scheduleVisibility(): void {
    if (disposed || visibilityFrame !== undefined) return
    visibilityFrame = L.Util.requestAnimFrame(() => {
      visibilityFrame = undefined
      syncVisibility()
    })
  }

  function updateZoomVisibility(zoom = map.getZoom()): void {
    const opacity = selectedStopId ? 1 : enabled ? zoomOpacity(zoom) : 0
    if (opacity === lastOpacity) return
    if (fadeTimer !== undefined) clearTimeout(fadeTimer)
    fadeTimer = undefined
    if (enabled && opacity === 0 && lastOpacity > 0) {
      // Keep existing circles for the short fade, then release their DOM nodes.
      fadeTimer = setTimeout(() => {
        fadeTimer = undefined
        scheduleVisibility()
      }, 200)
    }
    lastOpacity = opacity
    pane.style.setProperty('--stop-opacity', String(opacity))
    pane.dataset.hidden = String(opacity === 0)
    pane.inert = opacity === 0
    if (opacity === 0 && openStop) markers.get(openStop.id)?.closePopup()
  }

  map.on('zoom', () => updateZoomVisibility())
  map.on('zoomend', () => {
    updateZoomVisibility()
    scheduleVisibility()
    loadRoutes()
  })
  map.on('moveend resize', scheduleVisibility)
  map.on('zoomanim', (event: L.ZoomAnimEvent) =>
    updateZoomVisibility(event.zoom)
  )
  map.on('unload', () => {
    disposed = true
    stopAlertRefresh()
    if (visibilityFrame !== undefined) L.Util.cancelAnimFrame(visibilityFrame)
    if (fadeTimer !== undefined) clearTimeout(fadeTimer)
  })
  updateZoomVisibility()

  function visibleStop(stop: MapStop): MapStop {
    return {
      ...stop,
      routes:
        selectedStopId === stop.id
          ? stop.routes
          : stop.routes.filter(options.isRouteVisible)
    }
  }

  function getPopupHash(stop: MapStop, vehicles: NearestVehicleView[]): string {
    return JSON.stringify([
      stop.attributes,
      stop.routes,
      stopAlerts(stop).map((alert) => [alert.id, alert.attributes.header]),
      vehicles.map((vehicle) => [
        vehicle.id,
        vehicle.route,
        vehicle.headsign,
        vehicle.status,
        vehicle.stopEta,
        vehicle.distance.toFixed(1)
      ])
    ])
  }

  function refreshPopup(): void {
    if (!openStop || !openRoot) return
    const stop = visibleStop(openStop)
    const vehicles = getStopVehicles(stop, options.getFeatures())
    const hash = getPopupHash(stop, vehicles)
    if (hash === popupHash) return
    popupHash = hash
    const expandedGroups = new Set(
      Array.from(
        openRoot.querySelectorAll<HTMLDetailsElement>(
          'details[data-route-group][open]'
        ),
        (details) => details.dataset.routeGroup
      )
    )
    const focusedGroup = openRoot.contains(document.activeElement)
      ? document.activeElement?.closest<HTMLDetailsElement>(
          'details[data-route-group]'
        )?.dataset.routeGroup
      : undefined
    const focusedId = openRoot.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.vehicleId
      : undefined
    const content = renderStopPopup(
      stop,
      vehicles,
      options.onVehicleSelect,
      stopAlerts(stop)
    )
    for (const details of content.querySelectorAll<HTMLDetailsElement>(
      'details[data-route-group]'
    )) {
      details.open = expandedGroups.has(details.dataset.routeGroup)
    }
    openRoot.replaceChildren(...Array.from(content.childNodes))
    if (focusedGroup) {
      Array.from(
        openRoot.querySelectorAll<HTMLDetailsElement>(
          'details[data-route-group]'
        )
      )
        .find((details) => details.dataset.routeGroup === focusedGroup)
        ?.querySelector('summary')
        ?.focus({ preventScroll: true })
    }
    if (focusedId) {
      Array.from(
        openRoot.querySelectorAll<HTMLButtonElement>('button[data-vehicle-id]')
      )
        .find((button) => button.dataset.vehicleId === focusedId)
        ?.focus({ preventScroll: true })
    }
  }

  function getStopPosition(stop: MapStop, routes: string[]): L.LatLng {
    const signature = routes.join('|')
    const cached = positions.get(stop.id)
    if (cached?.routes === signature) return cached.latlng
    const latlng = positionStop(
      L.latLng(stop.attributes.latitude!, stop.attributes.longitude!),
      routes
    )
    positions.set(stop.id, { routes: signature, latlng })
    return latlng
  }

  let alertFeatures: VehicleFeature[] | undefined
  let platformParents = new Map<string, string>()
  function stopAlerts(stop: MapStop): Alert[] {
    const features = options.getFeatures()
    if (features !== alertFeatures) {
      alertFeatures = features
      platformParents = new Map(
        features.flatMap(({ properties: p }) =>
          p.stop_id && p.parent_stop_id ? [[p.stop_id, p.parent_stop_id]] : []
        )
      )
    }
    return getStopAlerts(stop, alerts, platformParents)
  }

  function getStopIcon(stop: MapStop, hasAlerts: boolean): L.DivIcon {
    const colors = [...new Set(stop.routes.map(return_colors))]
    const major = MAJOR_STATION_IDS.has(stop.id)
    const key = `${major}|${colors.join('|')}|${hasAlerts}`
    const cached = icons.get(key)
    if (cached) return cached
    const segments = colors.map(
      (color, i) =>
        `${color} ${(i * 100) / colors.length}% ${((i + 1) * 100) / colors.length}%`
    )
    const background =
      colors.length === 1 ? colors[0] : `conic-gradient(${segments.join(',')})`
    const icon = L.divIcon({
      // Use markup, not a shared HTMLElement: Leaflet needs one node per marker.
      html: `<span class="stop-marker-symbol${major ? ' stop-marker-symbol--major' : ''}${hasAlerts ? ' stop-marker-symbol--alert' : ''}" style="background:${hasAlerts ? '#fbbf24' : background}" aria-hidden="true">${hasAlerts ? '<span class="stop-marker-warning"></span>' : ''}</span>`,
      className: 'stop-marker',
      iconSize: hasAlerts ? [32, 32] : [24, 24],
      iconAnchor: hasAlerts ? [16, 16] : [12, 12]
    })
    icons.set(key, icon)
    return icon
  }

  function createMarker(stop: MapStop, latlng: L.LatLng): L.Marker {
    const marker = L.marker(latlng, { pane: 'stops', riseOnHover: true })
    marker.bindPopup(
      () => {
        const visible = visibleStop(stop)
        const vehicles = getStopVehicles(visible, options.getFeatures())
        popupHash = getPopupHash(visible, vehicles)
        openRoot = renderStopPopup(
          visible,
          vehicles,
          options.onVehicleSelect,
          stopAlerts(visible)
        )
        return openRoot
      },
      {
        autoPanPaddingTopLeft: L.point(16, 100),
        autoPanPaddingBottomRight: L.point(16, getLeafletBottomOffset() + 16)
      }
    )
    marker.on('popupopen', () => {
      openStop = stop
    })
    marker.on('popupclose', () => {
      if (openStop === stop) {
        openStop = null
        openRoot = null
        popupHash = ''
      }
      if (selectedStopId === stop.id) {
        selectedStopId = null
        if (!enabled) stopAlertRefresh()
        updateZoomVisibility()
        scheduleVisibility()
      }
    })
    markers.set(stop.id, marker)
    return marker
  }

  function syncVisibility(): void {
    if (disposed) return
    if (
      !selectedStopId &&
      (!enabled || (zoomOpacity() === 0 && fadeTimer === undefined))
    ) {
      for (const marker of markers.values()) {
        if (map.hasLayer(marker)) map.removeLayer(marker)
      }
      return
    }
    // Read bounds once, then mutate markers. Overscan covers ordinary panning
    // without doing work on every animation frame or pointer move.
    const bounds = map.getBounds().pad(0.4)
    for (const [id, stop] of stops) {
      if (
        id !== selectedStopId &&
        (!enabled || (zoomOpacity() === 0 && fadeTimer === undefined))
      ) {
        const marker = markers.get(id)
        if (marker && map.hasLayer(marker)) map.removeLayer(marker)
        continue
      }
      const visible = visibleStop(stop)
      let marker = markers.get(id)
      if (!visible.routes.length) {
        if (marker && map.hasLayer(marker)) map.removeLayer(marker)
        continue
      }
      const latlng = getStopPosition(stop, visible.routes)
      const keepOpen =
        id === selectedStopId ||
        marker?.isPopupOpen() ||
        marker?.getElement() === document.activeElement
      if (!bounds.contains(latlng) && !keepOpen) {
        if (marker && map.hasLayer(marker)) map.removeLayer(marker)
        continue
      }
      const alertCount = stopAlerts(visible).filter(
        isHighSeverityStopAlert
      ).length
      const signature = `${visible.routes.join('|')}|${alertCount}`
      marker ??= createMarker(stop, latlng)
      if (markerRoutes.get(id) !== signature) {
        markerRoutes.set(id, signature)
        if (!marker.getLatLng().equals(latlng)) marker.setLatLng(latlng)
        const icon = getStopIcon(visible, alertCount > 0)
        if (marker.getIcon() !== icon) marker.setIcon(icon)
        const label = `${stop.attributes.name} stop · ${visible.routes.map(getRouteDisplayName).join(', ')}${alertCount ? ` · ${alertCount} high severity ${alertCount === 1 ? 'alert' : 'alerts'}` : ''}`
        marker.options.title = label
        marker.options.alt = label
      }
      if (!map.hasLayer(marker)) marker.addTo(map)
      const element = marker.getElement()
      const label = marker.options.title!
      if (element?.getAttribute('aria-label') !== label)
        element?.setAttribute('aria-label', label)
      if (element?.getAttribute('title') !== label)
        element?.setAttribute('title', label)
    }
    refreshPopup()
  }

  function addStops(route: string, data: RouteStop[]): void {
    if (disposed) return
    for (const item of data) {
      const { latitude: lat, longitude: lng } = item.attributes
      if (
        typeof lat !== 'number' ||
        typeof lng !== 'number' ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180
      )
        continue
      const existing = stops.get(item.id)
      if (existing) {
        if (!existing.routes.includes(route)) existing.routes.push(route)
        continue
      }
      const stop: MapStop = { ...item, routes: [route] }
      stops.set(stop.id, stop)
    }
    scheduleVisibility()
    for (const listener of stopListeners) listener()
  }

  function reportStatus(): void {
    if (disposed) return
    if (!enabled) return options.onStatus('')
    options.onStatus(
      activeRequests
        ? 'Loading stops…'
        : failed.size
          ? 'Some stops could not load. Turn stops off and on to retry.'
          : ''
    )
  }

  function loadRoutes(): void {
    if (disposed || (!searchRequested && (!enabled || zoomOpacity() === 0)))
      return
    for (const route of routes) {
      if (activeRequests >= 4) break
      if (
        loaded.has(route) ||
        pending.has(route) ||
        failed.has(route) ||
        (!searchRequested && !options.isRouteVisible(route))
      )
        continue
      pending.add(route)
      activeRequests++
      void fetch(
        `${options.baseUrl.replace(/\/$/, '')}/stops/${encodeURIComponent(route)}`
      )
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const data = (await response.json()) as { data: RouteStop[] }
          if (!Array.isArray(data.data))
            throw new Error('Invalid stops response')
          addStops(route, data.data)
          loaded.add(route)
        })
        .catch((error: unknown) => {
          failed.add(route)
          console.warn(`Failed to load stops for ${route}:`, error)
        })
        .finally(() => {
          pending.delete(route)
          activeRequests--
          loadRoutes()
          reportStatus()
        })
    }
    reportStatus()
  }

  async function refreshAlerts(): Promise<void> {
    if ((!enabled && !selectedStopId) || disposed || alertRequest) return
    const request = new AbortController()
    alertRequest = request
    try {
      const response = await fetch(
        `${options.baseUrl.replace(/\/$/, '')}/alerts`,
        { signal: request.signal }
      )
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const payload = await response.json()
      if (request.signal.aborted || disposed || (!enabled && !selectedStopId))
        return
      alerts = Array.isArray(payload) ? payload : payload.data || []
      syncVisibility()
    } catch (error) {
      if (!request.signal.aborted)
        console.warn('Failed to load stop alerts:', error)
    } finally {
      if (alertRequest === request) alertRequest = undefined
    }
  }

  function stopAlertRefresh(): void {
    if (alertTimer !== undefined) clearInterval(alertTimer)
    alertTimer = undefined
    alertRequest?.abort()
    alertRequest = undefined
    alerts = []
  }

  return {
    requestStops(): void {
      searchRequested = true
      failed.clear()
      loadRoutes()
    },
    onStopsChanged(listener: () => void): void {
      stopListeners.add(listener)
    },
    getStops(): MapStop[] {
      return [...stops.values()]
    },
    showStop(id: string): boolean {
      const stop = stops.get(id)
      if (!stop) return false
      selectedStopId = id
      void refreshAlerts()
      updateZoomVisibility()
      map.setView(
        getStopPosition(stop, stop.routes),
        Math.max(map.getZoom(), 16),
        ...mapMotionArgs()
      )
      syncVisibility()
      markers.get(id)?.openPopup()
      return true
    },
    setShapes(shapes: StopRouteShape[]): void {
      positionStop = createStopPositioner(shapes)
      markerRoutes.clear()
      positions.clear()
      syncVisibility()
    },
    setEnabled(next: boolean): void {
      const wasEnabled = enabled
      enabled = next
      if (next && !wasEnabled) {
        void refreshAlerts()
        alertTimer = setInterval(() => {
          void refreshAlerts()
        }, 60_000)
      } else if (!next) stopAlertRefresh()
      if (!next && selectedStopId) {
        markers.get(selectedStopId)?.closePopup()
        selectedStopId = null
      }
      updateZoomVisibility()
      if (next) failed.clear()
      syncVisibility()
      loadRoutes()
      reportStatus()
    },
    addRoutes(nextRoutes: string[]): void {
      const previousSize = routes.size
      nextRoutes.filter(Boolean).forEach((route) => routes.add(route))
      if (routes.size !== previousSize) loadRoutes()
    },
    syncVisibility(): void {
      syncVisibility()
      loadRoutes()
    },
    refreshPopup
  }
}
