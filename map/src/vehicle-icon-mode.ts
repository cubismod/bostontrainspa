export type VehicleIconMode = 'vehicle' | 'triangle' | 'rounded'
export type HeadingVehicleIconMode = Extract<
  VehicleIconMode,
  'triangle' | 'rounded'
>

export const DEFAULT_VEHICLE_ICON_MODE: VehicleIconMode = 'vehicle'

export interface VehicleIconStyle {
  mode: VehicleIconMode
  buttonId: string
  label: string
  name: string
  symbol: string
}

/** Each style is a directly selectable tile, like the map style tiles. */
export const VEHICLE_ICON_STYLES: readonly VehicleIconStyle[] = [
  {
    mode: 'vehicle',
    buttonId: 'use-vehicle-icons',
    label: 'Icons',
    name: 'Standard vehicle icons',
    symbol: 'directions_subway'
  },
  {
    mode: 'triangle',
    buttonId: 'use-direction-arrows',
    label: 'Arrows',
    name: 'Directional arrows',
    symbol: 'navigation'
  },
  {
    mode: 'rounded',
    buttonId: 'use-rounded-rectangles',
    label: 'Rounded',
    name: 'Rounded rectangles',
    symbol: 'crop_landscape'
  }
]

export function isVehicleHeadingMode(
  mode: VehicleIconMode
): mode is HeadingVehicleIconMode {
  return mode === 'triangle' || mode === 'rounded'
}
