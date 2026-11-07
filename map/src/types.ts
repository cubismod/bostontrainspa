export interface NetworkStats {
  vehicles: number
  averageSpeed: number | null
}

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
    last_stop?: string
    update_time?: string
    speed?: number
    approximate_speed?: boolean
    occupancy_status?: string
    carriages?: string[] | null
    stop_eta?: string | null
    'stop-coordinates'?: number[] | null
    name?: string
    headsign?: string
    platform_prediction?: string
    platform_code?: string
    direction?: number
    bearing?: number
  }
}
export interface DiffApiResponse {
  updated: Record<string, VehicleFeature>
  removed: string[]
}

// jQuery typings removed; project uses fetch() now.
