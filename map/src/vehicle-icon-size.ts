export type VehicleIconSize = 'small' | 'medium' | 'large'

export const DEFAULT_VEHICLE_ICON_SIZE: VehicleIconSize = 'large'

export interface VehicleIconSizeStyle {
  size: VehicleIconSize
  buttonId: string
  label: string
  name: string
  glyphClass: string
}

/** Each size is a directly selectable tile, like the map style tiles. */
export const VEHICLE_ICON_SIZE_STYLES: readonly VehicleIconSizeStyle[] = [
  {
    size: 'small',
    buttonId: 'use-small-vehicles',
    label: 'Small',
    name: 'Small vehicles',
    glyphClass: 'app-vehicle-size-glyph--small'
  },
  {
    size: 'medium',
    buttonId: 'use-medium-vehicles',
    label: 'Medium',
    name: 'Medium vehicles',
    glyphClass: 'app-vehicle-size-glyph--medium'
  },
  {
    size: 'large',
    buttonId: 'use-large-vehicles',
    label: 'Large',
    name: 'Large vehicles',
    glyphClass: 'app-vehicle-size-glyph--large'
  }
]

const SIZE_SCALES: Record<VehicleIconSize, number> = {
  small: 0.7,
  medium: 0.85,
  large: 1
}

/** Large keeps the original marker size; the other choices scale down from it. */
export function scaleVehicleIconSize(
  baseSize: number,
  size: VehicleIconSize
): number {
  return Math.max(12, Math.round(baseSize * SIZE_SCALES[size]))
}
