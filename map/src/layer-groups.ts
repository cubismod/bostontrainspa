import * as L from 'leaflet'
import * as Sentry from '@sentry/browser'

function createClusterIcon(cluster: any, lineType: string): L.DivIcon {
  const childCount = cluster.getChildCount()
  return new L.DivIcon({
    html: `<div><span>${childCount}</span></div>`,
    className: `marker-cluster-icon marker-cluster-${lineType}`,
    iconSize: new L.Point(40, 40),
    iconAnchor: new L.Point(20, 20)
  })
}

type MarkerClusterFactory = (options: {
  maxClusterRadius: number
  iconCreateFunction: (cluster: any) => L.DivIcon
}) => L.LayerGroup

type MarkerClusterSource = {
  markerClusterGroup?: unknown
}

type ClusterFactoryAvailabilityContext = {
  moduleHasFactory: boolean
  globalHasFactory: boolean
  hasWindowLeaflet: boolean
}

export function buildClusterFactoryAvailabilityContext(
  leafletModule: MarkerClusterSource,
  globalLeaflet: MarkerClusterSource | null
): ClusterFactoryAvailabilityContext {
  return {
    moduleHasFactory: typeof leafletModule.markerClusterGroup === 'function',
    globalHasFactory: Boolean(
      globalLeaflet && typeof globalLeaflet.markerClusterGroup === 'function'
    ),
    hasWindowLeaflet: Boolean(globalLeaflet)
  }
}

export function resolveMarkerClusterFactory(
  leafletModule: MarkerClusterSource,
  globalLeaflet: MarkerClusterSource | null
): MarkerClusterFactory | null {
  if (typeof leafletModule.markerClusterGroup === 'function') {
    return leafletModule.markerClusterGroup as MarkerClusterFactory
  }
  if (globalLeaflet && typeof globalLeaflet.markerClusterGroup === 'function') {
    return globalLeaflet.markerClusterGroup as MarkerClusterFactory
  }
  return null
}

export function createClusterLayerGroup(
  lineType: string,
  radius: number,
  markerClusterFactory: MarkerClusterFactory | null
): L.LayerGroup {
  if (!markerClusterFactory) {
    return L.layerGroup()
  }
  return markerClusterFactory({
    maxClusterRadius: radius,
    iconCreateFunction: (cluster: any) => createClusterIcon(cluster, lineType)
  })
}

let clusteringEnabled = false

export const layerGroups: Record<string, L.LayerGroup> = {
  red: L.layerGroup(),
  blue: L.layerGroup(),
  green: L.layerGroup(),
  orange: L.layerGroup(),
  silver: L.layerGroup(),
  commuter: L.layerGroup(),
  amtrak: L.layerGroup()
}

export const shapesLayerGroups = {
  red: L.layerGroup(),
  blue: L.layerGroup(),
  green: L.layerGroup(),
  orange: L.layerGroup(),
  silver: L.layerGroup(),
  commuter: L.layerGroup()
}

export function getLayerGroupForRoute(route: string): L.LayerGroup {
  if (route.startsWith('Red') || route.startsWith('Mattapan')) {
    return layerGroups.red
  }
  if (route.startsWith('Blue')) {
    return layerGroups.blue
  }
  if (route.startsWith('Green')) {
    return layerGroups.green
  }
  if (route.startsWith('Orange')) {
    return layerGroups.orange
  }
  if (
    route.startsWith('SL') ||
    route.startsWith('74') ||
    route.startsWith('75')
  ) {
    return layerGroups.silver
  }
  if (route.startsWith('CR')) {
    return layerGroups.commuter
  }
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  ) {
    return layerGroups.amtrak
  }
  return layerGroups.commuter
}

export function getShapesLayerGroupForRoute(route: string): L.LayerGroup {
  if (route.startsWith('Red') || route.startsWith('Mattapan')) {
    return shapesLayerGroups.red
  }
  if (route.startsWith('Blue')) {
    return shapesLayerGroups.blue
  }
  if (route.startsWith('Green')) {
    return shapesLayerGroups.green
  }
  if (route.startsWith('Orange')) {
    return shapesLayerGroups.orange
  }
  if (
    route.startsWith('SL') ||
    route.startsWith('74') ||
    route.startsWith('75')
  ) {
    return shapesLayerGroups.silver
  }
  if (route.startsWith('CR')) {
    return shapesLayerGroups.commuter
  }
  return shapesLayerGroups.commuter
}

export function isClusteringEnabled(): boolean {
  return clusteringEnabled
}

export function createPlainVehicleLayerGroups(): Record<string, L.LayerGroup> {
  return {
    red: L.layerGroup(),
    blue: L.layerGroup(),
    green: L.layerGroup(),
    orange: L.layerGroup(),
    silver: L.layerGroup(),
    commuter: L.layerGroup(),
    amtrak: L.layerGroup()
  }
}

export async function enableClustering(map: L.Map): Promise<void> {
  if (clusteringEnabled) return
  // Load styles and plugin on demand to keep initial bundle light
  await Promise.all([
    import('leaflet.markercluster/dist/MarkerCluster.css'),
    import('leaflet.markercluster/dist/MarkerCluster.Default.css')
  ]).catch(() => {})
  await import('leaflet.markercluster')

  const globalLeaflet =
    typeof window !== 'undefined'
      ? ((window as unknown as { L?: MarkerClusterSource }).L ?? null)
      : null
  const markerClusterFactory = resolveMarkerClusterFactory(
    L as unknown as MarkerClusterSource,
    globalLeaflet
  )
  if (!markerClusterFactory) {
    Sentry.addBreadcrumb({
      type: 'debug',
      category: 'clustering',
      message:
        'MarkerCluster factory unavailable, falling back to plain layer groups',
      data: buildClusterFactoryAvailabilityContext(
        L as unknown as MarkerClusterSource,
        globalLeaflet
      ),
      level: 'warning'
    })
  }

  const makeClusterGroup = (lineType: string, radius: number) =>
    createClusterLayerGroup(lineType, radius, markerClusterFactory)

  const newGroups: Record<string, L.LayerGroup> = {
    red: makeClusterGroup('red', 30),
    blue: makeClusterGroup('blue', 30),
    green: makeClusterGroup('green', 50),
    orange: makeClusterGroup('orange', 30),
    silver: makeClusterGroup('silver', 50),
    commuter: makeClusterGroup('commuter', 30),
    amtrak: makeClusterGroup('amtrak', 80)
  }

  // Move layers from plain groups to cluster groups and swap
  for (const key of Object.keys(layerGroups)) {
    const oldGroup = layerGroups[key]
    const newGroup = newGroups[key]
    const wasOnMap = map.hasLayer(oldGroup)

    const layers: L.Layer[] = []
    oldGroup.eachLayer((l) => layers.push(l))
    oldGroup.clearLayers()

    layers.forEach((l) => newGroup.addLayer(l))

    if (wasOnMap) {
      map.removeLayer(oldGroup)
      newGroup.addTo(map)
    }

    layerGroups[key] = newGroup
  }

  clusteringEnabled = true
}

export function disableClustering(map: L.Map): void {
  if (!clusteringEnabled) return

  const newGroups = createPlainVehicleLayerGroups()

  for (const key of Object.keys(layerGroups)) {
    const oldGroup = layerGroups[key]
    const newGroup = newGroups[key]
    const wasOnMap = map.hasLayer(oldGroup)

    const layers: L.Layer[] = []
    oldGroup.eachLayer((layer) => layers.push(layer))
    oldGroup.clearLayers()

    layers.forEach((layer) => newGroup.addLayer(layer))

    if (wasOnMap) {
      map.removeLayer(oldGroup)
      newGroup.addTo(map)
    }

    layerGroups[key] = newGroup
  }

  clusteringEnabled = false
}
