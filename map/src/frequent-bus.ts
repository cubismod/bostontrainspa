import type { VehicleFeature } from './types'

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
  frequentMode: boolean
): boolean {
  return frequentMode
}

export function shouldLoadFrequentShapes(
  frequentMode: boolean
): boolean {
  return frequentMode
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
