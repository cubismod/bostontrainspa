import type { VehicleFeature } from './types'

const FREQUENT_VEHICLES_KEY = 'vehicles-frequent-bus'
const FREQUENT_ROUTES_KEY = 'routes-frequent-bus'

export function buildVehiclesStreamUrl(
  baseUrl: string,
  frequentBuses: boolean
): string {
  const url = new URL('/vehicles/stream', baseUrl)
  url.searchParams.set('delta', 'true')
  if (frequentBuses) {
    url.searchParams.set('frequent_buses', 'true')
  }
  return url.toString()
}

export function buildShapesUrl(
  baseUrl: string,
  frequentBuses: boolean
): string {
  const url = new URL('/shapes', baseUrl)
  if (frequentBuses) {
    url.searchParams.set('frequent_buses', 'true')
  }
  return url.toString()
}

export function shouldStartFrequentVehiclesStream(
  layerStates: Record<string, boolean>
): boolean {
  return layerStates[FREQUENT_VEHICLES_KEY] === true
}

export function shouldLoadFrequentShapes(
  layerStates: Record<string, boolean>
): boolean {
  return layerStates[FREQUENT_ROUTES_KEY] === true
}

export function markFeaturesAsFrequentBus(
  features: VehicleFeature[]
): VehicleFeature[] {
  return features.map((feature) => ({
    ...feature,
    properties: {
      ...feature.properties,
      frequent_bus: true
    }
  }))
}

export function createFeatureArrayFromMergedSources(
  mainFeatures: VehicleFeature[],
  frequentFeatures: VehicleFeature[]
): VehicleFeature[] {
  const merged = new Map<string, VehicleFeature>()

  for (const [index, feature] of mainFeatures.entries()) {
    const id = feature.id
    const key = id === undefined || id === null ? `main-${index}` : String(id)
    merged.set(key, feature)
  }

  for (const [index, feature] of frequentFeatures.entries()) {
    const id = feature.id
    const key =
      id === undefined || id === null ? `frequent-${index}` : String(id)
    merged.set(key, feature)
  }

  return Array.from(merged.values())
}
