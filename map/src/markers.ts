import * as L from 'leaflet'

import {
  Alert,
  fetchAlerts,
  getAlertsForRoute,
  formatAlertForPopup
} from './alerts'
import { getShapesFromLayerGroup, snapVehicleToRoute } from './geometry-utils'
import { getShapesLayerGroupForRoute } from './layer-groups'
import { VehicleFeature } from './types'
import { niceStatus } from './utils'

const vehicles_url: string =
  window.__CONFIG__?.vehiclesUrl || 'https://imt.ryanwallace.cloud'

let cachedAlerts: Alert[] = []
let alertsLoaded = false

const iconCache = new Map<string, L.Icon>()

export function clearIconCache(): void {
  iconCache.clear()
}

function getIconCacheKey(
  markerSymbol?: string,
  markerColor?: string,
  markerSize?: string,
  route?: string
): string {
  return `${markerSymbol ?? ''}|${markerColor ?? ''}|${markerSize ?? ''}|${route ?? ''}`
}

export function ensureAlertsLoaded(): void {
  if (alertsLoaded) return
  alertsLoaded = true
  fetchAlerts(vehicles_url).then((alerts) => {
    cachedAlerts = alerts
    ;(window as any).cachedAlerts = alerts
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

export function pointToLayer(
  feature: VehicleFeature,
  latlng: L.LatLng
): L.Marker {
  let adjustedLatLng = latlng

  // Enable vehicle snapping to improve positioning accuracy
  if (
    feature.properties.route &&
    feature.properties['marker-symbol'] !== 'building'
  ) {
    try {
      const shapesGroup = getShapesLayerGroupForRoute(feature.properties.route)
      const routeShapes = getShapesFromLayerGroup(shapesGroup)

      adjustedLatLng = snapVehicleToRoute(
        latlng,
        routeShapes,
        feature.properties.status,
        feature.properties.route,
        feature.properties.direction
      )
    } catch (error) {
      console.warn('Error snapping vehicle to route:', error)
      adjustedLatLng = latlng
    }
  }
  let icon_size = 30
  let icon = 'bus-yellow.svg'
  let opacity = 1.0
  let zIndex = 0
  let status = ''
  let station = ''
  let stopOrGo = ''

  if (feature.properties['marker-symbol'] === 'building') {
    icon = 'entrance-alt1'
    icon_size = 18
    opacity = 1
    zIndex = -10
  } else {
    if (feature.properties['marker-symbol'] === 'bus') {
      opacity = 0.8
      icon_size = 25
    }
    if (feature.properties['marker-size'] === 'small') {
      icon_size = 27
    }
    if (feature.properties['marker-color'] === '#008150') {
      icon = 'rail-light'
    }
    if (feature.properties['marker-color'] === '#2F5DA6') {
      icon = 'rail-metro-blue'
    }
    if (feature.properties['marker-color'] === '#FA2D27') {
      icon = 'rail-metro-red'
      if (feature.properties['route'] === 'Mattapan') {
      } else {
      }
    }
    if (feature.properties['marker-color'] === '#FD8A03') {
      icon = 'rail-metro-orange'
    }
    if (feature.properties['marker-color'] === '#7B388C') {
      icon = 'rail'
    }
    if (
      feature.properties.route &&
      (feature.properties.route === 'Amtrak' ||
        feature.properties.route.startsWith('Acela') ||
        feature.properties.route.includes('Northeast Regional'))
    ) {
      icon = 'rail-amtrak'
    }
    if (feature.properties.route && feature.properties.route.startsWith('SL')) {
      icon = 'bus-silver'
    }
  }

  if (
    feature.geometry.type === 'Point' &&
    feature.properties['marker-symbol'] !== 'building'
  ) {
    status = feature.properties.status || ''
    station = feature.properties.stop || ''
  }

  const leafletIcon = L.icon({
    iconUrl: `/images/icons/${icon}${stopOrGo}.svg`,
    iconSize: L.point(icon_size, icon_size)
  })

  return L.marker(adjustedLatLng, {
    icon: leafletIcon,
    title: `${feature.id} ${feature.properties.route} ${status} ${station}`,
    opacity: opacity,
    zIndexOffset: zIndex,
    riseOnHover: true,
    riseOffset: 2000
  })
}

export function createIconForFeature(feature: VehicleFeature): L.Icon | null {
  if (feature.properties['marker-symbol'] === 'building') {
    return null
  }

  const cacheKey = getIconCacheKey(
    feature.properties['marker-symbol'],
    feature.properties['marker-color'],
    feature.properties['marker-size'],
    feature.properties.route
  )

  const cached = iconCache.get(cacheKey)
  if (cached) {
    return cached
  }

  let icon_size = 28
  let icon = 'bus-yellow.svg'

  if (feature.properties['marker-symbol'] === 'bus') {
    icon_size = 25
  }
  if (feature.properties['marker-size'] === 'small') {
    icon_size = 27
  }
  if (feature.properties['marker-color'] === '#008150') {
    icon = 'rail-light'
  }
  if (feature.properties['marker-color'] === '#2F5DA6') {
    icon = 'rail-metro-blue'
  }
  if (feature.properties['marker-color'] === '#FA2D27') {
    icon = 'rail-metro-red'
  }
  if (feature.properties['marker-color'] === '#FD8A03') {
    icon = 'rail-metro-orange'
  }
  if (feature.properties['marker-color'] === '#7B388C') {
    icon = 'rail'
  }
  if (
    feature.properties.route &&
    (feature.properties.route === 'Amtrak' ||
      feature.properties.route.startsWith('Acela') ||
      feature.properties.route.includes('Northeast Regional'))
  ) {
    icon = 'rail-amtrak'
  }
  if (feature.properties.route && feature.properties.route.startsWith('SL')) {
    icon = 'bus-silver'
  }

  const newIcon = L.icon({
    iconUrl: `/images/icons/${icon}.svg`,
    iconSize: L.point(icon_size, icon_size)
  }) as L.Icon

  if (iconCache.size > 100) {
    const firstKey = iconCache.keys().next().value
    if (firstKey) iconCache.delete(firstKey)
  }
  iconCache.set(cacheKey, newIcon)

  return newIcon
}

// Global variable to store all vehicle features for stop predictions
let allVehicleFeatures: VehicleFeature[] = []

// Function to update vehicle features data and refresh stop popups
export function updateVehicleFeatures(features: VehicleFeature[]): void {
  allVehicleFeatures = features
  // Update stop popup content if building markers exist
  if (typeof window !== 'undefined' && (window as any).buildingMarkers) {
    ;(window as any).buildingMarkers.eachLayer((layer: any) => {
      if (
        layer.feature &&
        layer.feature.properties['marker-symbol'] === 'building'
      ) {
        const stopName = layer.feature.properties.name || 'Unknown Stop'
        const incomingVehicles = getIncomingVehicles(stopName)

        let vehicleInfo = ''
        if (incomingVehicles.length > 0) {
          vehicleInfo =
            '<div class="mt-3 pt-2 border-t border-gray-200"><span class="text-xs font-semibold text-gray-500 uppercase">Incoming Vehicles</span>'
          incomingVehicles.forEach((vehicle) => {
            const route = vehicle.properties.route || 'Unknown'
            const eta = vehicle.properties.stop_eta || 'Unknown'
            const headsign =
              vehicle.properties.headsign ||
              vehicle.properties.stop ||
              'Unknown destination'
            const vehicleCoords = vehicle.geometry.coordinates
            if (vehicleCoords && vehicleCoords.length >= 2) {
              vehicleInfo += `<div class="mt-1"><a href="#" onclick="window.moveMapToStop(${vehicleCoords[1]}, ${vehicleCoords[0]}); return false;" class="popup-link font-medium">${route}</a> <span class="text-gray-600">to ${headsign}</span> <span class="text-xs text-gray-400">ETA: ${eta}</span></div>`
            } else {
              vehicleInfo += `<div class="mt-1"><span class="popup-link font-medium">${route}</span> <span class="text-gray-600">to ${headsign}</span> <span class="text-xs text-gray-400">ETA: ${eta}</span></div>`
            }
          })
          vehicleInfo += '</div>'
        } else {
          vehicleInfo = ''
        }

        const newContent = `<div class="min-w-[180px]"><div class="font-semibold text-gray-800">${stopName} Stop</div>${vehicleInfo}</div>`
        layer.setPopupContent(newContent)
      }
    })
  }
}

export function isAmtrakRoute(route: string | undefined): boolean {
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

export function onEachFeature(feature: VehicleFeature, layer: L.Layer): void {
  if (feature.geometry.type === 'LineString' && feature.properties.route) {
    layer.bindPopup(`<b>${feature.properties.route}</b>`)
  }
  if (feature.geometry.type === 'Point') {
    if (feature.properties['marker-symbol'] === 'building') {
      const stopName = feature.properties.name || 'Unknown Stop'
      const incomingVehicles = getIncomingVehicles(stopName)

      let vehicleInfo = ''
      if (incomingVehicles.length > 0) {
        vehicleInfo =
          '<div class="mt-3 pt-2 border-t border-gray-200"><span class="text-xs font-semibold text-gray-500 uppercase">Incoming Vehicles</span>'
        incomingVehicles.forEach((vehicle) => {
          const route = vehicle.properties.route || 'Unknown'
          const eta = vehicle.properties.stop_eta || 'Unknown'
          const headsign =
            vehicle.properties.headsign ||
            vehicle.properties.stop ||
            'Unknown destination'
          const vehicleCoords = vehicle.geometry.coordinates
          if (vehicleCoords && vehicleCoords.length >= 2) {
            vehicleInfo += `<div class="mt-1"><a href="#" onclick="window.moveMapToStop(${vehicleCoords[1]}, ${vehicleCoords[0]}); return false;" class="popup-link font-medium">${route}</a> <span class="text-gray-600">to ${headsign}</span> <span class="text-xs text-gray-400">ETA: ${eta}</span></div>`
          } else {
            vehicleInfo += `<div class="mt-1"><span class="popup-link font-medium">${route}</span> <span class="text-gray-600">to ${headsign}</span> <span class="text-xs text-gray-400">ETA: ${eta}</span></div>`
          }
        })
        vehicleInfo += '</div>'
      } else {
        vehicleInfo = ''
      }

      layer.bindPopup(
        `<div class="min-w-[180px]"><div class="font-semibold text-gray-800">${stopName} Stop</div>${vehicleInfo}</div>`
      )
    } else {
      const update_time = new Date(
        feature.properties['update_time'] || Date.now()
      )
      let speed = ''
      if (
        feature.properties['speed'] &&
        feature.properties['status'] != 'STOPPED_AT'
      ) {
        speed = `<div><span class="text-gray-500 font-medium">Speed:</span> <span class="text-gray-700">${feature.properties.speed} mph</span>${feature.properties['approximate_speed'] ? ' <span class="text-xs text-amber-600">(approximate)</span>' : ''}</div>`
      }
      let occupancy = ''
      if (feature.properties['occupancy_status']) {
        occupancy = `<div><span class="text-gray-500 font-medium">Occupancy:</span> <span class="text-gray-700">${feature.properties['occupancy_status']}</span></div>`
      }
      let eta = ''
      if (feature.properties['stop_eta']) {
        eta = `<div><span class="text-gray-500 font-medium">ETA:</span> <span class="inline-flex items-center px-2 py-0.5 rounded text-sm font-medium bg-green-100 text-green-800">${feature.properties['stop_eta']}</span></div>`
      }
      let platform_prediction = ''
      if (
        !feature.properties.stop?.toLowerCase().includes('track') &&
        feature.properties['platform_prediction']
      ) {
        platform_prediction = `<div><span class="text-gray-500 font-medium">Platform:</span> <span class="text-gray-700">${feature.properties['platform_prediction']}</span></div>`
      }

      let stopDisplay = feature.properties.stop || ''
      if (feature.properties.stop && feature.properties['stop-coordinates']) {
        const coords = feature.properties['stop-coordinates']
        if (coords && coords.length >= 2) {
          const lat = coords[1]
          const lng = coords[0]
          stopDisplay = `<a href="#" onclick="window.moveMapToStop(${lat}, ${lng}); return false;" class="popup-link">${feature.properties.stop}</a>`
        }
      } else if (feature.properties.stop) {
        stopDisplay = feature.properties.stop
      }

      const buildContent = () => {
        const routeAlerts = getAlertsForRoute(
          cachedAlerts,
          feature.properties.route || ''
        )
        const alertsHtml =
          routeAlerts.length > 0
            ? `<div class="mt-3 pt-2 border-t border-amber-200 bg-amber-50 rounded px-2 py-1"><span class="text-xs font-semibold text-amber-700 uppercase">Service Alerts</span>${routeAlerts.map((a) => formatAlertForPopup(a)).join('')}</div>`
            : ''
        const idStr = String(feature.id ?? '')
        const isTracking = (window as any).isTrackingVehicleId
          ? (window as any).isTrackingVehicleId(feature.id as any)
          : false
        const trackLabel = isTracking ? 'Stop tracking' : 'Track vehicle'
        const trackAction = isTracking
          ? `window.untrackVehicle()`
          : `window.trackVehicleById(${JSON.stringify(idStr)})`
        const trackLink = isAmtrakRoute(feature.properties.route)
          ? ''
          : `<div class="mt-3 pt-2 border-t border-gray-100"><a href="#" class="popup-link text-sm" onclick='${trackAction}; return false;'>${trackLabel}</a></div>`
        return `<div class="min-w-[200px]">
          <h4 class="text-lg font-bold text-gray-800 border-b pb-2 mb-2">${feature.properties.route}</h4>
          <div class="space-y-1 text-sm">
            <div><span class="text-gray-500 font-medium">Stop:</span> ${stopDisplay}</div>
            <div><span class="text-gray-500 font-medium">Destination:</span> ${feature.properties.headsign || feature.properties.stop}</div>
            <div><span class="text-gray-500 font-medium">Status:</span> <span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">${niceStatus(feature.properties.status || '')}</span></div>
            <div><span class="text-gray-500 font-medium">Vehicle ID:</span> <span class="text-gray-700">${feature.id}</span></div>
            ${eta}${speed}${occupancy}${platform_prediction}
          </div>
          ${alertsHtml}
          <div class="mt-2 text-xs text-gray-400">Updated: ${update_time.toLocaleTimeString()}</div>
          ${trackLink}
        </div>`
      }
      const popup = L.popup({ autoPan: true, closeOnEscapeKey: true })
      popup.setContent(buildContent())
      layer.bindPopup(popup)
    }
  }
}
