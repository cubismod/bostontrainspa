interface AppConfig {
  vehiclesUrl: string
  bosUrl: string
  mtKey: string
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

export function getConfig(): AppConfig {
  if (cached) return cached
  const configuredPrideVehicleIds = parseVehicleIds(
    window.__CONFIG__?.prideVehicleIds || import.meta.env.PRIDE_VEHICLE_IDS
  )
  cached = {
    vehiclesUrl:
      window.__CONFIG__?.vehiclesUrl ||
      import.meta.env.VEHICLES_URL ||
      'https://api.bostontraintracker.com',
    bosUrl:
      window.__CONFIG__?.bosUrl ||
      import.meta.env.BOS_URL ||
      'https://bos.ryanwallace.cloud',
    mtKey: window.__CONFIG__?.mtKey || import.meta.env.MT_KEY || '',
    prideVehicleIds:
      configuredPrideVehicleIds.length > 0
        ? configuredPrideVehicleIds
        : DEFAULT_PRIDE_VEHICLE_IDS,
    compressionEnabled: window.__CONFIG__?.compressionEnabled ?? false
  }
  return cached
}

/** Reset cached config (for testing only). */
export function resetConfigCache(): void {
  cached = null
}
