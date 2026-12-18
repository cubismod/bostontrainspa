/**
 * Rider-facing destination label shared by every surface that shows a
 * headsign. Keeping the prefix in one place stops the map, lists, search and
 * tracking copy from drifting apart.
 */
export function formatHeadsign(headsign: string): string {
  const value = headsign.trim()
  return value ? `to ${value}` : ''
}
