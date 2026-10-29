import * as L from 'leaflet'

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
  disableClusteringAtZoom?: number
  iconCreateFunction: (cluster: any) => L.DivIcon
}) => L.LayerGroup

type MarkerClusterSource = {
  markerClusterGroup?: unknown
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
  markerClusterFactory: MarkerClusterFactory | null,
  disableAtZoom?: number
): L.LayerGroup {
  if (!markerClusterFactory) {
    return L.layerGroup()
  }
  return markerClusterFactory({
    maxClusterRadius: radius,
    disableClusteringAtZoom: disableAtZoom,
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
  boat: L.layerGroup(),
  commuter: L.layerGroup(),
  amtrak: L.layerGroup()
}

export const shapesLayerGroups = {
  red: L.layerGroup(),
  blue: L.layerGroup(),
  green: L.layerGroup(),
  orange: L.layerGroup(),
  silver: L.layerGroup(),
  boat: L.layerGroup(),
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
  if (route.startsWith('Boat')) {
    return layerGroups.boat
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
  if (route.startsWith('Boat')) {
    return shapesLayerGroups.boat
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
    boat: L.layerGroup(),
    commuter: L.layerGroup(),
    amtrak: L.layerGroup()
  }
}

export async function runClusteringInitialization<T>(
  prepareClusterGroups: () => Promise<T>,
  replaceLayerGroups: (prepared: T) => void,
  setOverlayEventsSuppressed: (suppressed: boolean) => void
): Promise<void> {
  const prepared = await prepareClusterGroups()
  setOverlayEventsSuppressed(true)
  try {
    replaceLayerGroups(prepared)
  } finally {
    setOverlayEventsSuppressed(false)
  }
}

let clusteringEnablePromise: Promise<void> | null = null

export function enableClustering(
  map: L.Map,
  setOverlayEventsSuppressed: (suppressed: boolean) => void = () => {}
): Promise<void> {
  if (clusteringEnabled) return Promise.resolve()
  if (clusteringEnablePromise) return clusteringEnablePromise

  clusteringEnablePromise = runClusteringInitialization(
    async () => {
      // Load styles and plugin on demand to keep initial bundle light
      await Promise.all([
        import('leaflet.markercluster/dist/MarkerCluster.css'),
        import('leaflet.markercluster/dist/MarkerCluster.Default.css')
      ]).catch(() => {})
      const leafletModule = await import('leaflet.markercluster')

      const globalLeaflet =
        typeof window !== 'undefined'
          ? ((window as unknown as { L?: MarkerClusterSource }).L ?? null)
          : null
      const markerClusterFactory = resolveMarkerClusterFactory(
        leafletModule as unknown as MarkerClusterSource,
        globalLeaflet
      )
      const makeClusterGroup = (lineType: string, radius: number) =>
        createClusterLayerGroup(lineType, radius, markerClusterFactory, 16)

      const newGroups: Record<string, L.LayerGroup> = {
        red: makeClusterGroup('red', 30),
        blue: makeClusterGroup('blue', 30),
        green: makeClusterGroup('green', 50),
        orange: makeClusterGroup('orange', 30),
        silver: makeClusterGroup('silver', 50),
        boat: makeClusterGroup('boat', 30),
        commuter: makeClusterGroup('commuter', 30),
        amtrak: makeClusterGroup('amtrak', 80)
      }
      return newGroups
    },
    (newGroups) => {
      // Move layers from plain groups to cluster groups and swap. The callback
      // suppresses only these synchronous programmatic overlay events, never
      // user checkbox changes while the plugin is loading.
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

      clusteringEnabled = true
    },
    setOverlayEventsSuppressed
  ).finally(() => {
    clusteringEnablePromise = null
  })

  return clusteringEnablePromise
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
