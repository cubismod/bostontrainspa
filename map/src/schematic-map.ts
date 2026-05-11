import * as L from 'leaflet'

import { getConfig } from './config'
import { createVehicleSSE } from './sse'
import type { VehicleFeature } from './types'
import { buildVehiclePopupContent, getCachedAlerts } from './markers'
import { initPopupActions } from './popup-actions'
import { initUiStore } from './ui-store'
import { return_colors } from './utils'

type RapidRouteKey = 'red' | 'green' | 'blue' | 'orange'

type SchematicStop = {
  id: string
  routeKey: RapidRouteKey
  point: L.LatLng
}

type SchematicPosition = {
  point: L.LatLng
  bearing: number
}

type PositionedVehicle = {
  feature: VehicleFeature
  id: string
  position: SchematicPosition
}

const SVG_URL = '/images/mbta_line_map.svg'
const SVG_WIDTH = 257.96875
const SVG_HEIGHT = 443.17707
const OVERLAP_MAX_STEP_UNITS = 4
const OVERLAP_MAX_SPREAD_UNITS = 10

const routeLayerNames: RapidRouteKey[] = ['red', 'green', 'blue', 'orange']

const routeGraphs: Record<string, string[]> = {
  Red: [
    'place-alfcl',
    'place-davis',
    'place-portr',
    'place-harsq',
    'place-cntsq',
    'place-knncl',
    'place-chmnl',
    'place-pktrm',
    'place-dwnxg',
    'place-sstat',
    'place-brdwy',
    'place-andrw',
    'place-jfk',
    'place-nqncy',
    'place-wlsta',
    'place-qnctr',
    'place-qamnl',
    'place-brntn'
  ],
  'Red-Ashmont': [
    'place-alfcl',
    'place-davis',
    'place-portr',
    'place-harsq',
    'place-cntsq',
    'place-knncl',
    'place-chmnl',
    'place-pktrm',
    'place-dwnxg',
    'place-sstat',
    'place-brdwy',
    'place-andrw',
    'place-jfk',
    'place-shmnl',
    'place-fldcr',
    'place-smmnl',
    'place-asmnl'
  ],
  Mattapan: [
    'place-asmnl',
    'place-cedgr',
    'place-butlr',
    'place-miltt',
    'place-cenav',
    'place-valrd',
    'place-capst',
    'place-matt'
  ],
  Orange: [
    'place-ogmnl',
    'place-mlmnl',
    'place-welln',
    'place-astao',
    'place-sull',
    'place-ccmnl',
    'place-north',
    'place-haecl',
    'place-state',
    'place-dwnxg',
    'place-chncl',
    'place-tumnl',
    'place-bbsta',
    'place-masta',
    'place-rugg',
    'place-rcmnl',
    'place-jaksn',
    'place-sbmnl',
    'place-grnst',
    'place-forhl'
  ],
  Blue: [
    'place-wondl',
    'place-rbmnl',
    'place-bmmnl',
    'place-sdmnl',
    'place-orhte',
    'place-wimnl',
    'place-aport',
    'place-mvbcl',
    'place-aqucl',
    'place-state',
    'place-gover',
    'place-bomnl'
  ],
  'Green-B': [
    'place-mdftf',
    'place-balsq',
    'place-mgngl',
    'place-gilmn',
    'place-esomr',
    'place-lech',
    'place-spmnl',
    'place-north',
    'place-haecl',
    'place-gover',
    'place-pktrm',
    'place-boyls',
    'place-armnl',
    'place-coecl',
    'place-hymnl',
    'place-kencl',
    'place-bland',
    'place-buest',
    'place-bucen',
    'place-amory',
    'place-babck',
    'place-brico',
    'place-harvd',
    'place-grigg',
    'place-alsgr',
    'place-wrnst',
    'place-wascm',
    'place-sthld',
    'place-chswk',
    'place-chill',
    'place-sougr',
    'place-lake'
  ],
  'Green-C': [
    'place-mdftf',
    'place-balsq',
    'place-mgngl',
    'place-gilmn',
    'place-esomr',
    'place-lech',
    'place-spmnl',
    'place-north',
    'place-haecl',
    'place-gover',
    'place-pktrm',
    'place-boyls',
    'place-armnl',
    'place-coecl',
    'place-hymnl',
    'place-kencl',
    'place-smary',
    'place-hwsst',
    'place-kntst',
    'place-stpul',
    'place-cool',
    'place-sumav',
    'place-bndhl',
    'place-fbkst',
    'place-bcnwa',
    'place-tapst',
    'place-denrd',
    'place-engav',
    'place-clmnl'
  ],
  'Green-D': [
    'place-mdftf',
    'place-balsq',
    'place-mgngl',
    'place-gilmn',
    'place-esomr',
    'place-lech',
    'place-spmnl',
    'place-north',
    'place-haecl',
    'place-gover',
    'place-pktrm',
    'place-boyls',
    'place-armnl',
    'place-coecl',
    'place-hymnl',
    'place-kencl',
    'place-fenwy',
    'place-longw',
    'place-bvmnl',
    'place-brkhl',
    'place-bcnfd',
    'place-rsmnl',
    'place-chhil',
    'place-newto',
    'place-newtn',
    'place-eliot',
    'place-waban',
    'place-woodl',
    'place-river'
  ],
  'Green-E': [
    'place-mdftf',
    'place-balsq',
    'place-mgngl',
    'place-gilmn',
    'place-esomr',
    'place-lech',
    'place-spmnl',
    'place-north',
    'place-haecl',
    'place-gover',
    'place-pktrm',
    'place-boyls',
    'place-armnl',
    'place-prmnl',
    'place-symcl',
    'place-nuniv',
    'place-mfa',
    'place-lngmd',
    'place-brmnl',
    'place-fenwd',
    'place-mispk',
    'place-rvrwy',
    'place-bckhl',
    'place-hsmnl'
  ]
}

const stopAliases: Record<string, string> = {
  alewife: 'place-alfcl',
  davis: 'place-davis',
  porter: 'place-portr',
  harvard: 'place-harsq',
  central: 'place-cntsq',
  kendallmit: 'place-knncl',
  kendall: 'place-knncl',
  charlesmgh: 'place-chmnl',
  charles: 'place-chmnl',
  parkstreet: 'place-pktrm',
  downtowncrossing: 'place-dwnxg',
  southstation: 'place-sstat',
  broadway: 'place-brdwy',
  andrew: 'place-andrw',
  jfkumass: 'place-jfk',
  jfk: 'place-jfk',
  savinhill: 'place-shmnl',
  fieldscorner: 'place-fldcr',
  shawmut: 'place-smmnl',
  ashmont: 'place-asmnl',
  northquincy: 'place-nqncy',
  wollaston: 'place-wlsta',
  quincycenter: 'place-qnctr',
  quincyadams: 'place-qamnl',
  braintree: 'place-brntn',
  cedargrove: 'place-cedgr',
  butler: 'place-butlr',
  milton: 'place-miltt',
  centralavenue: 'place-cenav',
  valleyroad: 'place-valrd',
  capenstreet: 'place-capst',
  mattapan: 'place-matt',
  oakgrove: 'place-ogmnl',
  maldencenter: 'place-mlmnl',
  wellington: 'place-welln',
  assembly: 'place-astao',
  sullivansquare: 'place-sull',
  communitycollege: 'place-ccmnl',
  northstation: 'place-north',
  haymarket: 'place-haecl',
  state: 'place-state',
  chinatown: 'place-chncl',
  tuftsmedicalcenter: 'place-tumnl',
  backbay: 'place-bbsta',
  massachusettsavenue: 'place-masta',
  massave: 'place-masta',
  ruggles: 'place-rugg',
  roxburycrossing: 'place-rcmnl',
  jacksonsquare: 'place-jaksn',
  stonybrook: 'place-sbmnl',
  greenstreet: 'place-grnst',
  foresthills: 'place-forhl',
  wonderland: 'place-wondl',
  reverebeach: 'place-rbmnl',
  beachmont: 'place-bmmnl',
  suffolkdowns: 'place-sdmnl',
  orientheights: 'place-orhte',
  woodisland: 'place-wimnl',
  airport: 'place-aport',
  maverick: 'place-mvbcl',
  aquarium: 'place-aqucl',
  governmentcenter: 'place-gover',
  bowdoin: 'place-bomnl',
  medfordtufts: 'place-mdftf',
  ballsquare: 'place-balsq',
  magounsquare: 'place-mgngl',
  gilmansquare: 'place-gilmn',
  eastsomerville: 'place-esomr',
  lechmere: 'place-lech',
  unionsquare: 'place-unsqu',
  scienceparkwestend: 'place-spmnl',
  sciencepark: 'place-spmnl',
  boylston: 'place-boyls',
  arlington: 'place-armnl',
  copley: 'place-coecl',
  hynesconventioncenter: 'place-hymnl',
  hynes: 'place-hymnl',
  kenmore: 'place-kencl',
  blandfordstreet: 'place-bland',
  bueast: 'place-buest',
  bucentral: 'place-bucen',
  amory: 'place-amory',
  babcockstreet: 'place-babck',
  packardscorner: 'place-brico',
  harvardavenue: 'place-harvd',
  griggsstreet: 'place-grigg',
  allstonstreet: 'place-alsgr',
  warrenstreet: 'place-wrnst',
  washingtonstreet: 'place-wascm',
  sutherlandroad: 'place-sthld',
  chiswickroad: 'place-chswk',
  chestnuthillavenue: 'place-chill',
  southstreet: 'place-sougr',
  bostoncollege: 'place-lake',
  saintmarysstreet: 'place-smary',
  stmarysstreet: 'place-smary',
  hawesstreet: 'place-hwsst',
  kentstreet: 'place-kntst',
  saintpaulstreet: 'place-stpul',
  stpaulstreet: 'place-stpul',
  coolidgecorner: 'place-cool',
  summitavenue: 'place-sumav',
  brandonhall: 'place-bndhl',
  fairbanksstreet: 'place-fbkst',
  washingtonsquare: 'place-bcnwa',
  tappanstreet: 'place-tapst',
  deanroad: 'place-denrd',
  englewoodavenue: 'place-engav',
  clevelandcircle: 'place-clmnl',
  fenway: 'place-fenwy',
  longwood: 'place-longw',
  brooklinevillage: 'place-bvmnl',
  brooklinehills: 'place-brkhl',
  beaconsfield: 'place-bcnfd',
  reservoir: 'place-rsmnl',
  chestnuthill: 'place-chhil',
  newtoncentre: 'place-newto',
  newtoncenter: 'place-newto',
  newtonhighlands: 'place-newtn',
  eliot: 'place-eliot',
  waban: 'place-waban',
  woodland: 'place-woodl',
  riverside: 'place-river',
  prudential: 'place-prmnl',
  symphony: 'place-symcl',
  northeastern: 'place-nuniv',
  museumoffinearts: 'place-mfa',
  longwoodmedicalarea: 'place-lngmd',
  brighamcircle: 'place-brmnl',
  fenwoodroad: 'place-fenwd',
  missionpark: 'place-mispk',
  riverway: 'place-rvrwy',
  backofthehill: 'place-bckhl',
  heathstreet: 'place-hsmnl'
}

function normalizeStopName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\([^)]*\)/g, '')
    .replace(/\b(station|stop|track|platform|bound|line)\b/g, '')
    .replace(/\b(red|orange|blue|green|mattapan|ashmont|braintree)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function getPrimaryStopName(value: string): string {
  return value.split(/\s+-\s+/)[0]?.trim() || value
}

export function getRapidRouteKey(route?: string): RapidRouteKey | null {
  if (!route) return null
  if (route.startsWith('Red') || route.startsWith('Mattapan')) return 'red'
  if (route.startsWith('Green')) return 'green'
  if (route.startsWith('Blue')) return 'blue'
  if (route.startsWith('Orange')) return 'orange'
  return null
}

function getGraphKey(feature: VehicleFeature): string | null {
  const route = feature.properties.route || ''
  const headsign = `${feature.properties.headsign || ''} ${feature.properties.stop || ''}`
  if (route.startsWith('Mattapan')) return 'Mattapan'
  if (route === 'Red' || route.startsWith('Red')) {
    return /ashmont/i.test(headsign) ? 'Red-Ashmont' : 'Red'
  }
  if (route.startsWith('Orange')) return 'Orange'
  if (route.startsWith('Blue')) return 'Blue'
  if (route.startsWith('Green-B')) return 'Green-B'
  if (route.startsWith('Green-C')) return 'Green-C'
  if (route.startsWith('Green-D')) return 'Green-D'
  if (route.startsWith('Green-E')) return 'Green-E'
  if (route.startsWith('Green')) return 'Green-B'
  return null
}

function resolveStopId(name?: string): string | null {
  if (!name) return null
  if (/^place-[a-z0-9]+$/i.test(name.trim())) return name.trim().toLowerCase()

  const normalized = normalizeStopName(getPrimaryStopName(name))
  if (stopAliases[normalized]) return stopAliases[normalized]

  const alias = Object.entries(stopAliases).find(
    ([key]) => normalized.includes(key) || key.includes(normalized)
  )
  return alias?.[1] ?? null
}

function getTranslate(transform: string | null): { x: number; y: number } {
  const match = transform?.match(/translate\(([-\d.]+)[,\s]+([-\d.]+)\)/)
  if (!match) return { x: 0, y: 0 }
  return { x: Number(match[1]), y: Number(match[2]) }
}

function svgPointToLatLng(x: number, y: number): L.LatLng {
  return L.latLng(-y, x)
}

export function extractSchematicStops(svgText: string): SchematicStop[] {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
  const stops: SchematicStop[] = []

  for (const routeKey of routeLayerNames) {
    const layer = Array.from(doc.querySelectorAll('g')).find(
      (el) => el.getAttribute('inkscape:label') === routeKey
    )
    if (!layer) continue

    const translate = getTranslate(layer.getAttribute('transform'))
    layer.querySelectorAll('ellipse').forEach((ellipse) => {
      const id = ellipse.getAttribute('inkscape:label')
      if (!id?.startsWith('place-')) return
      const cx = Number(ellipse.getAttribute('cx'))
      const cy = Number(ellipse.getAttribute('cy'))
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return

      stops.push({
        id,
        routeKey,
        point: svgPointToLatLng(cx + translate.x, cy + translate.y)
      })
    })
  }

  return stops
}

function midpoint(a: L.LatLng, b: L.LatLng): L.LatLng {
  return L.latLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2)
}

function bearingBetween(a: L.LatLng, b: L.LatLng): number {
  const deltaX = b.lng - a.lng
  const deltaY = a.lat - b.lat
  const radians = Math.atan2(deltaX, -deltaY)
  return ((radians * 180) / Math.PI + 360) % 360
}

export function getSchematicBearingForTest(a: L.LatLng, b: L.LatLng): number {
  return bearingBetween(a, b)
}

function getPositionKey(point: L.LatLng): string {
  return `${point.lat.toFixed(3)}:${point.lng.toFixed(3)}`
}

function offsetPointPerpendicular(
  point: L.LatLng,
  bearing: number,
  offset: number
): L.LatLng {
  const radians = (bearing * Math.PI) / 180
  const deltaX = Math.cos(radians) * offset
  const deltaY = Math.sin(radians) * offset
  return L.latLng(point.lat - deltaY, point.lng + deltaX)
}

export function offsetOverlappingPositionsForTest(
  positions: SchematicPosition[]
): SchematicPosition[] {
  return offsetOverlappingPositions(positions)
}

function offsetOverlappingPositions(
  positions: SchematicPosition[]
): SchematicPosition[] {
  const groups = new Map<string, number[]>()
  positions.forEach((position, index) => {
    const key = getPositionKey(position.point)
    const group = groups.get(key) ?? []
    group.push(index)
    groups.set(key, group)
  })

  const adjusted = positions.map((position) => ({ ...position }))
  for (const indexes of groups.values()) {
    if (indexes.length < 2) continue
    const groupBearing = positions[indexes[0]].bearing
    const step = Math.min(
      OVERLAP_MAX_STEP_UNITS,
      OVERLAP_MAX_SPREAD_UNITS / (indexes.length - 1)
    )
    indexes.forEach((positionIndex, groupIndex) => {
      const position = positions[positionIndex]
      const offset = ((indexes.length - 1) / 2 - groupIndex) * step
      adjusted[positionIndex] = {
        ...position,
        point: offsetPointPerpendicular(position.point, groupBearing, offset)
      }
    })
  }

  return adjusted
}

function chooseNextStopId(
  graph: string[],
  stopId: string,
  direction?: number
): string | null {
  const index = graph.indexOf(stopId)
  if (index < 0) return null
  const nextIndex = direction === 1 ? index - 1 : index + 1
  if (nextIndex < 0 || nextIndex >= graph.length) return null
  return graph[nextIndex]
}

function choosePreviousStopId(
  graph: string[],
  stopId: string,
  direction?: number
): string | null {
  const index = graph.indexOf(stopId)
  if (index < 0) return null
  const previousIndex = direction === 1 ? index + 1 : index - 1
  if (previousIndex < 0 || previousIndex >= graph.length) return null
  return graph[previousIndex]
}

export function getSchematicPosition(
  feature: VehicleFeature,
  stopLookup: Map<string, SchematicStop>
): SchematicPosition | null {
  const routeKey = getRapidRouteKey(feature.properties.route)
  const graphKey = getGraphKey(feature)
  if (!routeKey || !graphKey) return null

  const graph = routeGraphs[graphKey]
  const stopId =
    resolveStopId(feature.properties.parent_stop_id) ??
    resolveStopId(feature.properties.mbta_stop_id) ??
    resolveStopId(feature.properties.stop)
  if (!graph || !stopId || !graph.includes(stopId)) return null

  const stop = stopLookup.get(`${routeKey}:${stopId}`)
  if (!stop) return null

  if (
    feature.properties.status !== 'IN_TRANSIT_TO' &&
    feature.properties.status !== 'INCOMING_AT'
  ) {
    const nextStopId =
      chooseNextStopId(graph, stopId, feature.properties.direction) ??
      choosePreviousStopId(graph, stopId, feature.properties.direction)
    const nextStop = nextStopId
      ? stopLookup.get(`${routeKey}:${nextStopId}`)
      : null

    return {
      point: stop.point,
      bearing: nextStop ? bearingBetween(stop.point, nextStop.point) : 0
    }
  }

  const previousStopId = choosePreviousStopId(
    graph,
    stopId,
    feature.properties.direction
  )
  const previousStop = previousStopId
    ? stopLookup.get(`${routeKey}:${previousStopId}`)
    : null
  if (!previousStop) {
    const nextStopId = chooseNextStopId(
      graph,
      stopId,
      feature.properties.direction
    )
    const nextStop = nextStopId
      ? stopLookup.get(`${routeKey}:${nextStopId}`)
      : null

    return {
      point: stop.point,
      bearing: nextStop ? bearingBetween(stop.point, nextStop.point) : 0
    }
  }

  return {
    point: midpoint(previousStop.point, stop.point),
    bearing: bearingBetween(previousStop.point, stop.point)
  }
}

function getFeaturesArray(
  features: VehicleFeature[] | Record<string, VehicleFeature> | null | undefined
): VehicleFeature[] {
  if (Array.isArray(features)) return features
  if (features && typeof features === 'object') return Object.values(features)
  return []
}

function createArrowIcon(feature: VehicleFeature, bearing: number): L.DivIcon {
  const color = return_colors(feature.properties.route || '')
  return L.divIcon({
    className: 'vehicle-triangle-icon schematic-vehicle-icon',
    iconSize: L.point(30, 30),
    iconAnchor: L.point(15, 15),
    html: `<span class="vehicle-triangle-icon__shape" style="--vehicle-icon-color: ${color}; --vehicle-icon-bearing: ${bearing}deg;"><span class="vehicle-triangle-icon__fill"></span></span>`
  })
}

function setStatus(state: 'streaming' | 'connecting' | 'offline'): void {
  const status = document.getElementById('schematic-sse-status')
  if (!status) return
  status.textContent =
    state === 'streaming'
      ? 'Streaming'
      : state === 'connecting'
        ? 'Connecting'
        : 'Offline'
  status.className =
    'inline-flex h-8 items-center rounded-md border px-3 text-xs ' +
    (state === 'streaming'
      ? 'border-emerald-300/50 bg-emerald-500/20 text-emerald-50'
      : state === 'connecting'
        ? 'border-sky-300/50 bg-sky-500/20 text-sky-50'
        : 'border-red-300/50 bg-red-500/20 text-red-50')
}

function hideLoadingOverlay(): void {
  const overlay = document.getElementById('map-loading-overlay')
  if (!overlay) return
  overlay.classList.add('opacity-0', 'pointer-events-none')
  window.setTimeout(() => overlay.remove(), 300)
}

export async function initSchematicMap(): Promise<void> {
  initUiStore()

  const map = L.map('map', {
    crs: L.CRS.Simple,
    minZoom: -2,
    maxZoom: 3,
    zoomControl: false,
    attributionControl: false
  })

  L.control.zoom({ position: 'topleft' }).addTo(map)

  const bounds = L.latLngBounds(
    L.latLng(-SVG_HEIGHT, 0),
    L.latLng(0, SVG_WIDTH)
  )
  L.imageOverlay(SVG_URL, bounds).addTo(map)
  map.fitBounds(bounds, { padding: [16, 16] })

  const svgText = await fetch(SVG_URL).then((res) => res.text())
  const stops = extractSchematicStops(svgText)
  const stopLookup = new Map(
    stops.map((stop) => [`${stop.routeKey}:${stop.id}`, stop])
  )
  const markers = new Map<string, L.Marker>()

  function updateMarkers(features: VehicleFeature[]): void {
    const seen = new Set<string>()
    const positionedVehicles: PositionedVehicle[] = []

    for (const feature of features) {
      if (feature.properties['marker-symbol'] === 'building') continue
      const position = getSchematicPosition(feature, stopLookup)
      if (!position) continue

      const id = String(
        feature.id ??
          `${feature.properties.route}-${feature.properties.stop}-${feature.properties.headsign}`
      )
      positionedVehicles.push({ feature, id, position })
    }

    const adjustedPositions = offsetOverlappingPositions(
      positionedVehicles.map((vehicle) => vehicle.position)
    )

    positionedVehicles.forEach((vehicle, index) => {
      const { feature, id } = vehicle
      const position = adjustedPositions[index]

      const icon = createArrowIcon(feature, position.bearing)
      const existing = markers.get(id)
      seen.add(id)
      if (existing) {
        existing.setLatLng(position.point)
        existing.setIcon(icon)
        existing.setPopupContent(
          buildVehiclePopupContent(feature, getCachedAlerts())
        )
      } else {
        const marker = L.marker(position.point, {
          icon,
          title: `${feature.id ?? ''} ${feature.properties.route ?? ''} ${feature.properties.stop ?? ''}`,
          riseOnHover: true,
          riseOffset: 2000
        }).addTo(map)
        marker.bindPopup(buildVehiclePopupContent(feature, getCachedAlerts()))
        markers.set(id, marker)
      }
    })

    for (const [id, marker] of markers.entries()) {
      if (!seen.has(id)) {
        map.removeLayer(marker)
        markers.delete(id)
      }
    }
  }

  initPopupActions(document.getElementById('map')!, {
    moveToStop: () => {},
    trackVehicle: () => {},
    untrackVehicle: () => {}
  })

  const { vehiclesUrl } = getConfig()
  const sse = createVehicleSSE(`${vehiclesUrl}/vehicles/stream?delta=true`, {
    onData: (data) => updateMarkers(getFeaturesArray(data?.features)),
    onStatusChange: setStatus,
    getFeaturesArray,
    setLatestFeatures: () => {}
  })

  document.addEventListener('visibilitychange', sse.handleVisibilityChange)
  sse.start()
  hideLoadingOverlay()
}
