declare module 'leaflet-easybutton' {
  import * as L from 'leaflet'

  interface EasyButtonOptions {
    position?: L.ControlPosition
    id?: string
    type?: 'replace' | 'animate'
    states?: EasyButtonState[]
    leafletClasses?: boolean
    tagName?: string
  }

  interface EasyButtonState {
    stateName?: string
    onClick?: (btn: EasyButton, map: L.Map) => void
    title?: string
    icon?: string
  }

  class EasyButton extends L.Control {
    constructor(
      icon: string,
      onClick: (btn: EasyButton, map: L.Map) => void,
      title?: string,
      id?: string
    )
    state(stateName: string): EasyButton
    enable(): EasyButton
    disable(): EasyButton
  }

  export default EasyButton
}

declare module 'leaflet.fullscreen' {
  import * as L from 'leaflet'

  interface FullscreenOptions {
    position?: L.ControlPosition
    title?: string
    titleCancel?: string
    content?: string
    forceSeparateButton?: boolean
    forcePseudoFullscreen?: boolean
    fullscreenElement?: HTMLElement | false
  }

  module 'leaflet' {
    interface MapOptions {
      fullscreenControl?: boolean | FullscreenOptions
    }

    interface Map {
      isFullscreen(): boolean
      toggleFullscreen(options?: FullscreenOptions): void
    }
  }
}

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

interface ImportMetaEnv {
  readonly MODE: string
  readonly MT_KEY: string
  readonly VEHICLES_URL: string
  readonly BOS_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  __CONFIG__?: {
    vehiclesUrl: string
    bosUrl: string
    mtKey: string
  }
}
