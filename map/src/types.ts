export interface VehicleFeature {
  id?: string | number
  geometry: {
    type: 'Point' | 'LineString'
    coordinates: number[]
  }
  properties: {
    'marker-symbol'?: string
    'marker-color'?: string
    'marker-size'?: string
    route?: string
    status?: string
    stop?: string
    mbta_stop_id?: string
    parent_stop_id?: string
    update_time?: string
    speed?: number
    approximate_speed?: boolean
    occupancy_status?: string
    carriages?: string[]
    stop_eta?: string
    'stop-coordinates'?: number[] | null
    name?: string
    headsign?: string
    platform_prediction?: string
    direction?: number
    bearing?: number
  }
}

export interface RouteMapping {
  svg: string
  alt: string
}

export interface DiffApiResponse {
  updated: Record<string, VehicleFeature>
  removed: string[]
}

// jQuery typings removed; project uses fetch() now.
