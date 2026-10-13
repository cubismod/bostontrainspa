import type { DiffApiResponse, VehicleFeature } from './types'
import { retainLastStop } from './vehicle-stop'

export function isDeltaResponse(data: unknown): data is DiffApiResponse {
  return (
    data !== null &&
    typeof data === 'object' &&
    'updated' in data &&
    'removed' in data
  )
}

/**
 * Applies incremental vehicle updates to an in-memory state map keyed by
 * vehicle id, then returns the current snapshot as an array.
 *
 * @param state - Mutable vehicle state map persisted across SSE events.
 * @param delta - Incremental API payload with updated and removed vehicles.
 * @returns Current vehicle snapshot after delta reconciliation.
 */
export function applyDelta(
  state: Map<string, VehicleFeature>,
  delta: DiffApiResponse
): VehicleFeature[] {
  for (const [id, feature] of Object.entries(delta.updated)) {
    state.set(id, retainLastStop(feature, state.get(id)))
  }
  for (const id of delta.removed) {
    state.delete(id)
  }
  return Array.from(state.values())
}
