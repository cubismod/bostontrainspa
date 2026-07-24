import type * as L from 'leaflet'

const overlayLabelToKey: Record<string, string> = {
  '🟥 Red Line': 'vehicles-red',
  '🟦 Blue Line': 'vehicles-blue',
  '🟩 Green Line': 'vehicles-green',
  '🟧 Orange Line': 'vehicles-orange',
  '🚍 Silver Line': 'vehicles-silver',
  '🟪 Commuter Rail': 'vehicles-commuter',
  '🚄 Amtrak': 'vehicles-amtrak',
  '🚌 Frequent Buses': 'vehicles-frequent-bus',
  '🔴 Red Line Routes': 'routes-red',
  '🔵 Blue Line Routes': 'routes-blue',
  '🟢 Green Line Routes': 'routes-green',
  '🟠 Orange Line Routes': 'routes-orange',
  '🚏 Silver Line Routes': 'routes-silver',
  '🟣 Commuter Rail Routes': 'routes-commuter',
  '🛣️ Frequent Bus Routes': 'routes-frequent-bus'
}

const vehicleLayerKeys = [
  'vehicles-red',
  'vehicles-blue',
  'vehicles-green',
  'vehicles-orange',
  'vehicles-silver',
  'vehicles-commuter',
  'vehicles-amtrak',
  'vehicles-frequent-bus'
]

const layersDefaultOff = new Set<string>([
  'vehicles-amtrak',
  'vehicles-frequent-bus',
  'routes-frequent-bus'
])

export function isLayerEnabled(
  layerStates: Record<string, boolean>,
  layerKey: string
): boolean {
  if (layersDefaultOff.has(layerKey)) {
    return layerStates[layerKey] === true
  }
  return layerStates[layerKey] !== false
}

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

export function createOverlayMaps(
  layerGroups: Record<string, L.LayerGroup>,
  shapesLayerGroups: Record<string, L.LayerGroup>
): Record<string, L.LayerGroup> {
  return {
    '🟥 Red Line': layerGroups.red,
    '🟦 Blue Line': layerGroups.blue,
    '🟩 Green Line': layerGroups.green,
    '🟧 Orange Line': layerGroups.orange,
    '🚍 Silver Line': layerGroups.silver,
    '🟪 Commuter Rail': layerGroups.commuter,
    '🚄 Amtrak': layerGroups.amtrak,
    '🚌 Frequent Buses': layerGroups.frequentBus,
    '🔴 Red Line Routes': shapesLayerGroups.red,
    '🔵 Blue Line Routes': shapesLayerGroups.blue,
    '🟢 Green Line Routes': shapesLayerGroups.green,
    '🟠 Orange Line Routes': shapesLayerGroups.orange,
    '🚏 Silver Line Routes': shapesLayerGroups.silver,
    '🟣 Commuter Rail Routes': shapesLayerGroups.commuter,
    '🛣️ Frequent Bus Routes': shapesLayerGroups.frequentBus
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
  const anyVisible = vehicleLayerKeys.some((key) =>
    isLayerEnabled(layerStates, key)
  )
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
