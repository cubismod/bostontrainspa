import type { VehicleFeature } from './types'

export function getFeaturesArray(
  features: VehicleFeature[] | Record<string, VehicleFeature> | null | undefined
): VehicleFeature[] {
  if (Array.isArray(features)) {
    return features
  } else if (features && typeof features === 'object') {
    return Object.values(features)
  }
  return []
}
