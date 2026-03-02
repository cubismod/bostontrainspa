import type * as L from 'leaflet'

export const overlayLabelToKey: Record<string, string> = {
  '🟥 Red Line': 'vehicles-red',
  '🟦 Blue Line': 'vehicles-blue',
  '🟩 Green Line': 'vehicles-green',
  '🟧 Orange Line': 'vehicles-orange',
  '🚍 Silver Line': 'vehicles-silver',
  '🟪 Commuter Rail': 'vehicles-commuter',
  '🚄 Amtrak': 'vehicles-amtrak',
  '🔴 Red Line Routes': 'routes-red',
  '🔵 Blue Line Routes': 'routes-blue',
  '🟢 Green Line Routes': 'routes-green',
  '🟠 Orange Line Routes': 'routes-orange',
  '🚏 Silver Line Routes': 'routes-silver',
  '🟣 Commuter Rail Routes': 'routes-commuter'
}

const vehicleLayerKeys = [
  'vehicles-red',
  'vehicles-blue',
  'vehicles-green',
  'vehicles-orange',
  'vehicles-silver',
  'vehicles-commuter',
  'vehicles-amtrak'
]

export function getLayerKeyFromDisplayName(
  layerName: string
): string | undefined {
  return overlayLabelToKey[layerName]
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
    '🔴 Red Line Routes': shapesLayerGroups.red,
    '🔵 Blue Line Routes': shapesLayerGroups.blue,
    '🟢 Green Line Routes': shapesLayerGroups.green,
    '🟠 Orange Line Routes': shapesLayerGroups.orange,
    '🚏 Silver Line Routes': shapesLayerGroups.silver,
    '🟣 Commuter Rail Routes': shapesLayerGroups.commuter
  }
}

export function checkAllVehicleLayersHidden(
  layerStates: Record<string, boolean>
): boolean {
  const anyVisible = vehicleLayerKeys.some((key) => layerStates[key] !== false)
  return !anyVisible
}

export function updateLayersWarning(
  layerStates: Record<string, boolean>
): void {
  let warning = document.getElementById('layers-hidden-warning')
  if (checkAllVehicleLayersHidden(layerStates)) {
    if (!warning) {
      warning = document.createElement('div')
      warning.id = 'layers-hidden-warning'
      warning.className =
        'absolute left-1/2 -translate-x-1/2 z-[700] bg-amber-500/90 text-white px-4 py-2 rounded-md shadow-lg text-sm font-medium'
      warning.textContent =
        '⚠️ All vehicle layers are hidden. Open the layers control (top right) to display transit vehicles.'
      document.getElementById('map')?.appendChild(warning)
    }
  } else {
    warning?.remove()
  }
}
