import type { VehicleFeature } from './types'
import { getCookie, setCookie } from './utils'
import { formatHeadsign } from './headsign'

const TRACKED_VEHICLE_COOKIE = 'tracked-vehicle-id'

export function saveTrackedVehicleId(id: string): void {
  setCookie(TRACKED_VEHICLE_COOKIE, encodeURIComponent(String(id)))
}

export function getSavedTrackedVehicleId(): string | null {
  const raw = getCookie(TRACKED_VEHICLE_COOKIE)
  if (!raw) return null

  const decoded = (() => {
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  })()

  const trimmed = decoded.trim()
  return trimmed ? trimmed : null
}

export function clearSavedTrackedVehicleId(): void {
  setCookie(TRACKED_VEHICLE_COOKIE, '', -1)
}

export function findActiveSavedTrackedVehicle(
  savedVehicleId: string,
  features: VehicleFeature[]
): VehicleFeature | null {
  return (
    features.find(
      (feature: VehicleFeature) => String(feature.id) === String(savedVehicleId)
    ) ?? null
  )
}

export function buildResumeTrackingPrompt(feature: VehicleFeature): string {
  const route = feature.properties?.route || 'Vehicle'
  const headsign =
    feature.properties?.headsign || feature.properties?.stop || ''
  const label = `${route} ${formatHeadsign(headsign)}`.trim()
  return `Continue tracking ${label}?`
}

type ResumeSavedTrackingArgs = {
  savedVehicleId: string | null
  features: VehicleFeature[]
  isTrackingActive: boolean
  confirmContinue: (message: string) => boolean | Promise<boolean>
  onResume: (id: string) => void
  onDecline: () => void
}

export async function maybeResumeSavedTracking({
  savedVehicleId,
  features,
  isTrackingActive,
  confirmContinue,
  onResume,
  onDecline
}: ResumeSavedTrackingArgs): Promise<boolean> {
  if (isTrackingActive || !savedVehicleId) return false

  const activeFeature = findActiveSavedTrackedVehicle(savedVehicleId, features)
  if (!activeFeature) return false

  const shouldResume = await confirmContinue(
    buildResumeTrackingPrompt(activeFeature)
  )
  if (shouldResume) {
    onResume(String(activeFeature.id))
    return true
  }

  onDecline()
  return true
}

/**
 * Give a shared vehicle link three freshness-filtered feed snapshots before
 * falling back to saved tracking. A live but stale-filtered vehicle can use
 * that same three-snapshot budget without matching.
 */
export function createRequestedVehicleTracking(id: string | null): {
  resolve: (features: VehicleFeature[]) => {
    id: string | null
    pending: boolean
  }
} {
  let requestedId = id
  let remainingFeeds = 3
  return {
    resolve(features) {
      if (!requestedId) return { id: null, pending: false }
      const match = findActiveSavedTrackedVehicle(requestedId, features)
      if (match) {
        const id = requestedId
        requestedId = null
        return { id, pending: false }
      }
      if (--remainingFeeds === 0) requestedId = null
      return { id: null, pending: Boolean(requestedId) }
    }
  }
}
