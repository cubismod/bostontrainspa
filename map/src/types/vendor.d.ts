declare module '@petoc/leaflet-double-touch-drag-zoom' {
  import * as L from 'leaflet'

  module 'leaflet' {
    interface MapOptions {
      doubleTouchDragZoom?: boolean | string
    }
  }
}

declare module '@petoc/leaflet-double-touch-drag-zoom/src/leaflet-double-touch-drag-zoom.css' {
  const content: string
  export default content
}

declare module 'leaflet.markercluster' {
  import * as L from 'leaflet'

  module 'leaflet' {
    class MarkerClusterGroup extends L.FeatureGroup {
      constructor(options?: MarkerClusterGroupOptions)
      addLayer(layer: L.Layer): this
      removeLayer(layer: L.Layer): this
      clearLayers(): this
      refreshClusters(layersArray?: L.Marker[]): this
      getVisibleParent(marker: L.Marker): L.Marker | L.MarkerCluster
      disableClusteringAtZoom(zoom: number): void
    }

    interface MarkerClusterGroupOptions extends L.LayerOptions {
      showCoverageOnHover?: boolean
      zoomToBoundsOnClick?: boolean
      spiderfyOnMaxZoom?: boolean
      removeOutsideVisibleBounds?: boolean
      animate?: boolean
      animateAddingMarkers?: boolean
      disableClusteringAtZoom?: number
      maxClusterRadius?: number | ((zoom: number) => number)
      polygonOptions?: L.PolylineOptions
      singleMarkerMode?: boolean
      spiderLegPolylineOptions?: L.PolylineOptions
      spiderfyDistanceMultiplier?: number
      iconCreateFunction?: (cluster: MarkerCluster) => L.Icon | L.DivIcon
      chunkedLoading?: boolean
      chunkInterval?: number
      chunkDelay?: number
      chunkProgress?: (
        processed: number,
        total: number,
        elapsed: number
      ) => void
    }

    class MarkerCluster extends L.Marker {
      getChildCount(): number
      getAllChildMarkers(): L.Marker[]
      spiderfy(): void
      unspiderfy(): void
    }
  }
}

declare module 'leaflet.markercluster/dist/MarkerCluster.css' {
  const content: string
  export default content
}

declare module 'leaflet.markercluster/dist/MarkerCluster.Default.css' {
  const content: string
  export default content
}

declare module 'alpinejs' {
  interface AlpineLike {
    start: () => void
    initTree: (element: HTMLElement) => void
    destroyTree: (element: HTMLElement) => void
    nextTick: () => Promise<void>
    $data: <T extends object>(element: HTMLElement) => T
    store: <T>(name: string, value?: T) => T
  }

  const Alpine: AlpineLike
  export default Alpine
}

interface ImportMetaEnv {
  readonly MODE: string
  readonly STADIA_KEY: string
  readonly VEHICLES_URL: string
  readonly TIMELAPSE_URL: string
  readonly BOS_URL: string
  readonly PRIDE_VEHICLE_IDS: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  __CONFIG__?: {
    vehiclesUrl: string
    timelapseUrl?: string
    bosUrl: string
    stadiaKey: string
    prideVehicleIds?: string | string[]
    compressionEnabled?: boolean
  }
}
