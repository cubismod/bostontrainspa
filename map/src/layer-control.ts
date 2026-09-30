import type * as L from 'leaflet'

const overlayLabelToKey: Record<string, string> = {
  '🟥 Red Line': 'vehicles-red',
  '🟦 Blue Line': 'vehicles-blue',
  '🟩 Green Line': 'vehicles-green',
  '🟧 Orange Line': 'vehicles-orange',
  '🚍 Silver Line': 'vehicles-silver',
  '⛴️ Ferry': 'vehicles-boat',
  '🟪 Commuter Rail': 'vehicles-commuter',
  '🚄 Amtrak': 'vehicles-amtrak'
}

const vehicleLayerKeys = [
  'vehicles-red',
  'vehicles-blue',
  'vehicles-green',
  'vehicles-orange',
  'vehicles-silver',
  'vehicles-boat',
  'vehicles-commuter',
  'vehicles-amtrak'
]

export function getLayerKeyFromDisplayName(
  layerName: string
): string | undefined {
  return overlayLabelToKey[layerName]
}

export function getVehicleLayerKeyForRoute(route: string): string {
  if (route.startsWith('Red') || route.startsWith('Mattapan')) {
    return 'vehicles-red'
  }
  if (route.startsWith('Blue')) {
    return 'vehicles-blue'
  }
  if (route.startsWith('Green')) {
    return 'vehicles-green'
  }
  if (route.startsWith('Orange')) {
    return 'vehicles-orange'
  }
  if (
    route.startsWith('SL') ||
    route.startsWith('74') ||
    route.startsWith('75')
  ) {
    return 'vehicles-silver'
  }
  if (route.startsWith('CR')) {
    return 'vehicles-commuter'
  }
  if (route.startsWith('Boat')) {
    return 'vehicles-boat'
  }
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  ) {
    return 'vehicles-amtrak'
  }
  return 'vehicles-commuter'
}

export function getRouteLayerKeyForVehicleKey(
  vehicleKey: string
): string | undefined {
  if (!vehicleKey.startsWith('vehicles-')) return undefined
  const group = vehicleKey.replace(/^vehicles-/, '')
  if (group === 'amtrak') return undefined
  return `routes-${group}`
}

export function createOverlayMaps(
  layerGroups: Record<string, L.LayerGroup>,
  _shapesLayerGroups: Record<string, L.LayerGroup>
): Record<string, L.LayerGroup> {
  void _shapesLayerGroups
  return {
    '🟥 Red Line': layerGroups.red,
    '🟦 Blue Line': layerGroups.blue,
    '🟩 Green Line': layerGroups.green,
    '🟧 Orange Line': layerGroups.orange,
    '🚍 Silver Line': layerGroups.silver,
    '⛴️ Ferry': layerGroups.boat,
    '🟪 Commuter Rail': layerGroups.commuter,
    '🚄 Amtrak': layerGroups.amtrak
  }
}

export function isOffHours(): boolean {
  const now = new Date()
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false
  })
  const parts = formatter.formatToParts(now)
  const hours = parseInt(parts.find((p) => p.type === 'hour')!.value, 10)
  const minutes = parseInt(parts.find((p) => p.type === 'minute')!.value, 10)
  const totalMinutes = hours * 60 + minutes
  // Off-hours: 1:30am (90 min) to 5:00am (300 min) Eastern Time
  return totalMinutes >= 90 && totalMinutes < 300
}

export function shouldShowOffHoursWarning(vehicleCount: number): boolean {
  return vehicleCount === 0 && isOffHours()
}

export function checkAllVehicleLayersHidden(
  layerStates: Record<string, boolean>
): boolean {
  const anyVisible = vehicleLayerKeys.some((key) => layerStates[key] !== false)
  return !anyVisible
}

export function checkAllVehicleLayerGroupsHidden(
  map: L.Map,
  layerGroups: Record<string, L.LayerGroup>
): boolean {
  const anyVisible = Object.values(layerGroups).some((group) =>
    map.hasLayer(group)
  )
  return !anyVisible
}
