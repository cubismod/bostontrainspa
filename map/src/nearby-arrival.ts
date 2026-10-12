import type { VehicleFeature } from './types'
import { isBusRoute } from './route-classification'

/** Parse the proxy's human-readable ETA without inventing missing precision. */
function etaSeconds(eta: string): number | null {
  const duration = eta.toLowerCase().trim()
  const pattern =
    /(\d+(?:\.\d+)?|an?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g
  let seconds = 0
  let matched = false
  const remaining = duration.replace(
    pattern,
    (_, amount: string, unit: string) => {
      matched = true
      const value = /^an?$/.test(amount) ? 1 : Number(amount)
      seconds +=
        value * (unit.startsWith('h') ? 3600 : unit.startsWith('m') ? 60 : 1)
      return ''
    }
  )
  if (!matched || remaining.replace(/\band\b|[,\s]/g, '')) return null
  return seconds
}

/** Apply MBTA countdown display rules to ETAs already supplied by the proxy. */
export function nearbyArrival(feature: VehicleFeature): string {
  const {
    status,
    stop_eta: eta,
    route = '',
    platform_prediction: platform
  } = feature.properties
  if (status === 'STOPPED_AT' || !eta?.trim()) return ''
  const text = eta.trim()
  if (/^-\s*\d|\bago\b/i.test(text)) return ''
  const seconds = etaSeconds(text)
  const subway =
    ['Red', 'Orange', 'Blue', 'Mattapan'].includes(route) ||
    route.startsWith('Green')
  const bus = isBusRoute(route)
  const commuterRail = route.startsWith('CR-')

  // Retain the nearby view's ten-minute limit. Unknown estimates remain absent.
  if (seconds !== null && seconds > 600) return ''
  if (/^(unknown|unavailable|n\/a|cancelled|canceled|skipped)$/i.test(text))
    return ''

  // Already formatted prediction messages retain the proxy's wording.
  let display = text
  if (seconds !== null) {
    if ((subway || bus) && seconds <= 30) display = bus ? 'Now' : 'Arriving'
    else display = `${Math.max(1, Math.round(seconds / 60))} min`
  }

  // The feed has no raw departure timestamp or separate prediction status.
  // Keep its ETA for commuter rail instead of deriving a departure from arrival.
  if (commuterRail && platform && !display.includes(platform)) {
    return `${display} · ${platform}`
  }
  return display
}
