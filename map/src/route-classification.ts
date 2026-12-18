/** MBTA commuter rail routes are `CR` or `CR-<line>` in the vehicle feed. */
export function isCommuterRailRoute(route: string): boolean {
  return route === 'CR' || route.startsWith('CR-')
}

/** MBTA bus route IDs include numeric routes, Silver Line, and Crosstown. */
export function isBusRoute(route: string): boolean {
  return /^(?:\d+|SL\d*|CT\d+)$/i.test(route)
}

/** Shared Material Symbols for raw route IDs and their display names. */
export function getVehicleTypeIcon(route: string): string {
  if (/^(Red|Orange|Blue)\b/.test(route)) return 'directions_subway'
  if (route.startsWith('Green') || route.startsWith('Mattapan')) return 'tram'
  if (isBusRoute(route) || route.startsWith('Silver Line'))
    return 'directions_bus'
  if (route.startsWith('Boat') || route.includes('Ferry'))
    return 'directions_boat'
  return 'train'
}
