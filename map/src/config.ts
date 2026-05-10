export interface AppConfig {
  vehiclesUrl: string
  bosUrl: string
  mtKey: string
}

let cached: AppConfig | null = null

export function getConfig(): AppConfig {
  if (cached) return cached
  cached = {
    vehiclesUrl:
      window.__CONFIG__?.vehiclesUrl ||
      import.meta.env.VEHICLES_URL ||
      'https://api.bostontraintracker.com',
    bosUrl:
      window.__CONFIG__?.bosUrl ||
      import.meta.env.BOS_URL ||
      'https://bos.ryanwallace.cloud',
    mtKey: window.__CONFIG__?.mtKey || import.meta.env.MT_KEY || ''
  }
  return cached
}

/** Reset cached config (for testing only). */
export function resetConfigCache(): void {
  cached = null
}
