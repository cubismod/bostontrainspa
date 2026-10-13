/** MBTA bus route IDs include numeric routes, Silver Line, and Crosstown. */
export function isBusRoute(route: string): boolean {
  return /^(?:\d+|SL\d*|CT\d+)$/i.test(route)
}
