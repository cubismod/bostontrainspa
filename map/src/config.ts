import { getSavedBeta } from './map-preferences'

interface AppConfig {
  vehiclesUrl: string
  timelapseUrl: string
  bosUrl: string
  stadiaKey: string
  prideVehicleIds: string[]
  compressionEnabled: boolean
}

let cached: AppConfig | null = null
const DEFAULT_PRIDE_VEHICLE_IDS = ['3706', '3865']

function parseVehicleIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((id) => String(id).trim()).filter((id) => id.length > 0)
  }

  if (typeof value === 'string') {
    return value
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
  }

  return []
}

const DEFAULT_VEHICLES_URL = 'https://api.bostontraintracker.com'
const BETA_VEHICLES_URL = 'https://dev.bostontraintracker.com'

export function getConfig(): AppConfig {
  if (cached) return cached
  const configuredPrideVehicleIds = parseVehicleIds(
    window.__CONFIG__?.prideVehicleIds || import.meta.env.PRIDE_VEHICLE_IDS
  )
  const betaEnabled = getSavedBeta() === 'true'
  cached = {
    vehiclesUrl: betaEnabled
      ? BETA_VEHICLES_URL
      : window.__CONFIG__?.vehiclesUrl ||
        import.meta.env.VEHICLES_URL ||
        DEFAULT_VEHICLES_URL,
    bosUrl:
      window.__CONFIG__?.bosUrl ||
      import.meta.env.BOS_URL ||
      'https://bos.ryanwallace.cloud',
    stadiaKey: window.__CONFIG__?.stadiaKey || import.meta.env.STADIA_KEY || '',
    prideVehicleIds:
      configuredPrideVehicleIds.length > 0
        ? configuredPrideVehicleIds
        : DEFAULT_PRIDE_VEHICLE_IDS,
    compressionEnabled: betaEnabled
      ? true
      : (window.__CONFIG__?.compressionEnabled ?? false),
    timelapseUrl:
      window.__CONFIG__?.timelapseUrl || import.meta.env.TIMELAPSE_URL || ''
  }
  cached.timelapseUrl ||= cached.vehiclesUrl
  return cached
}

/** Reset cached config (for testing only). */
export function resetConfigCache(): void {
  cached = null
}
