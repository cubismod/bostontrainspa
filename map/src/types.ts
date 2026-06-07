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
    update_time?: string
    speed?: number
    approximate_speed?: boolean
    occupancy_status?: string
    carriages?: string[]
    stop_eta?: string
    trip_id?: string
    trip?: string
    tripId?: string
    prediction_eta?: string
    prediction_time?: string
    prediction_stop_id?: string
    prediction_route_id?: string
    prediction_direction_id?: number
    prediction_source?: 'trip' | 'nearby'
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

export interface MbtaPredictionResource {
  id?: string
  type: 'prediction'
  attributes?: {
    arrival_time?: string | null
    departure_time?: string | null
    direction_id?: number | null
    revenue?: string | null
    status?: string | null
  }
  relationships?: {
    route?: { data?: { type?: string; id?: string } | null }
    stop?: { data?: { type?: string; id?: string } | null }
    trip?: { data?: { type?: string; id?: string } | null }
    vehicle?: { data?: { type?: string; id?: string } | null }
  }
}

export interface MbtaTripResource {
  id?: string
  type: 'trip'
  attributes?: {
    headsign?: string | null
    name?: string | null
  }
}

export interface MbtaPredictionsResponse {
  data: MbtaPredictionResource[]
  included?: MbtaTripResource[]
}

export interface PredictionView {
  id: string
  route: string
  headsign: string
  stop: string
  eta: string
  source: 'prediction' | 'schedule'
  detail: string
  updatedTime: string
  context: 'vehicle' | 'stop'
}

export interface StopResponse {
  stop_id: string
  mbta_stop_id: string
  parent_stop_id: string | null
  long: number
  lat: number
  platform_prediction: string | null
}

export interface StopFeature {
  id: string
  name: string
  mbtaStopId: string
  parentStopId: string | null
  lat: number
  lng: number
  platformPrediction: string | null
  routeIds: string[]
  routeColors: string[]
  headsignsByRouteDirection: Record<string, string>
  headsignsByTripId: Record<string, string>
}
