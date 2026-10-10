import type * as L from 'leaflet'

const overlayDefinitions = [
  {
    group: 'red',
    name: 'Red Line',
    legacy: '🟥 Red Line',
    color: '#ef4444',
    icon: 'directions_subway'
  },
  {
    group: 'blue',
    name: 'Blue Line',
    legacy: '🟦 Blue Line',
    color: '#60a5fa',
    icon: 'directions_subway'
  },
  {
    group: 'green',
    name: 'Green Line',
    legacy: '🟩 Green Line',
    color: '#4ade80',
    icon: 'tram'
  },
  {
    group: 'orange',
    name: 'Orange Line',
    legacy: '🟧 Orange Line',
    color: '#fb923c',
    icon: 'directions_subway'
  },
  {
    group: 'silver',
    name: 'Silver Line',
    legacy: '🚍 Silver Line',
    color: '#cbd5e1',
    icon: 'directions_bus'
  },
  {
    group: 'boat',
    name: 'Ferry',
    legacy: '⛴️ Ferry',
    color: '#38bdf8',
    icon: 'directions_boat'
  },
  {
    group: 'commuter',
    name: 'Commuter Rail',
    legacy: '🟪 Commuter Rail',
    color: '#c084fc',
    icon: 'train'
  },
  {
    group: 'amtrak',
    name: 'Amtrak',
    legacy: '🚄 Amtrak',
    color: '#94a3b8',
    icon: 'train'
  }
].map((entry) => ({
  ...entry,
  key: `vehicles-${entry.group}`,
  label: `<span class="app-layer-label"><span class="app-layer-swatch" style="background-color: ${entry.color}" aria-hidden="true"></span><span class="material-symbols-rounded" aria-hidden="true">${entry.icon}</span><span>${entry.name}</span></span>`
}))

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
  return overlayDefinitions.find(
    (entry) =>
      entry.label === layerName ||
      entry.name === layerName ||
      entry.legacy === layerName
  )?.key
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
  return Object.fromEntries(
    overlayDefinitions.map((entry) => [entry.label, layerGroups[entry.group]])
  )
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
