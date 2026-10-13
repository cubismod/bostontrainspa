import type { VehicleFeature } from './types'

/**
 * Normalizes vehicle collections from array or id-keyed object payloads into
 * a flat array for downstream rendering.
 *
 * @param features - Vehicle collection in snapshot or map form.
 * @returns Normalized feature array.
 */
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

/** Exclude stale positions using the same cutoffs on every live view. */
export function getFreshVehicleFeatures(
  features: VehicleFeature[]
): VehicleFeature[] {
  const staleCutoff = Date.now() - 20 * 60 * 1000
  const commuterCutoff = Date.now() - 60 * 60 * 1000
  return features.filter((feature) => {
    const updateTime = feature.properties.update_time
    if (!updateTime) return true
    const parsed = new Date(updateTime).getTime()
    if (isNaN(parsed)) return true
    const isCommuterRail = feature.properties.route?.startsWith('CR')
    return parsed >= (isCommuterRail ? commuterCutoff : staleCutoff)
  })
}
