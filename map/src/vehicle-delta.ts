import type { DiffApiResponse, VehicleFeature } from './types'

export function isDeltaResponse(data: unknown): data is DiffApiResponse {
  return (
    data !== null &&
    typeof data === 'object' &&
    'updated' in data &&
    'removed' in data
  )
}

export function applyDelta(
  state: Map<string, VehicleFeature>,
  delta: DiffApiResponse
): VehicleFeature[] {
  for (const [id, feature] of Object.entries(delta.updated)) {
    state.set(id, feature)
  }
  for (const id of delta.removed) {
    state.delete(id)
  }
  return Array.from(state.values())
}
