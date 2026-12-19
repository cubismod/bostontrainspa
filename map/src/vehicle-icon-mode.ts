export type VehicleIconMode = 'vehicle' | 'triangle' | 'rounded'
export type HeadingVehicleIconMode = Extract<
  VehicleIconMode,
  'triangle' | 'rounded'
>

export const DEFAULT_VEHICLE_ICON_MODE: VehicleIconMode = 'vehicle'

const VEHICLE_ICON_STYLES = [
  { mode: 'vehicle', label: 'Use Vehicle Icons', text: 'Icons' },
  { mode: 'triangle', label: 'Use Direction Arrows', text: 'Arrows' },
  { mode: 'rounded', label: 'Use Rounded Rectangles', text: 'Rounded' }
] as const satisfies ReadonlyArray<{
  mode: VehicleIconMode
  label: string
  text: string
}>

export function isVehicleHeadingMode(
  mode: VehicleIconMode
): mode is HeadingVehicleIconMode {
  return mode === 'triangle' || mode === 'rounded'
}

export function nextVehicleIconMode(mode: VehicleIconMode): VehicleIconMode {
  return nextStyle(mode).mode
}

function nextStyle(mode: VehicleIconMode) {
  const index = VEHICLE_ICON_STYLES.findIndex((style) => style.mode === mode)
  return VEHICLE_ICON_STYLES[(index + 1) % VEHICLE_ICON_STYLES.length]
}

export function vehicleIconToggleLabelFor(mode: VehicleIconMode): string {
  return nextStyle(mode).label
}

export function vehicleIconToggleTextFor(mode: VehicleIconMode): string {
  return nextStyle(mode).text
}
