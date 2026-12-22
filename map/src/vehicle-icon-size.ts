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

const MIN_VEHICLE_ICON_SIZE = 12
const MAX_VEHICLE_ICON_SIZE = 64

/** Default map zoom, where dynamic zoom sizing leaves the selected size unchanged. */
export const DYNAMIC_ICON_BASE_ZOOM = 13
export const DYNAMIC_ICON_MIN_ZOOM = 10
export const DYNAMIC_ICON_MAX_ZOOM = 18
export const DYNAMIC_ICON_SCALE_PER_ZOOM = 0.12
export const DYNAMIC_ICON_MIN_SCALE = 0.65
export const DYNAMIC_ICON_MAX_SCALE = 1.6

export interface ZoomSizingOptions {
  enabled: boolean
  zoom: number
}

/** Quantize zoom into half-level buckets so panning/zooming does not thrash the icon cache. */
export function quantizeIconZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return DYNAMIC_ICON_BASE_ZOOM
  return Math.round(Math.max(0, zoom) * 2) / 2
}

/**
 * Zoom factor for dynamic icon sizing: 1 at the default zoom, growing or
 * shrinking by 12% per zoom level within a clamped band.
 */
export function getDynamicZoomScale(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1
  const clampedZoom = Math.min(
    DYNAMIC_ICON_MAX_ZOOM,
    Math.max(DYNAMIC_ICON_MIN_ZOOM, zoom)
  )
  const scale =
    1 + (clampedZoom - DYNAMIC_ICON_BASE_ZOOM) * DYNAMIC_ICON_SCALE_PER_ZOOM
  return Math.min(
    DYNAMIC_ICON_MAX_SCALE,
    Math.max(DYNAMIC_ICON_MIN_SCALE, scale)
  )
}

/**
 * Large keeps the original marker size; the other choices scale down from it.
 * When dynamic zoom sizing is enabled, the zoom factor applies on top of the
 * selected size so the manual choice remains the base scale.
 */
export function scaleVehicleIconSize(
  baseSize: number,
  size: VehicleIconSize,
  zoomSizing?: ZoomSizingOptions
): number {
  const manual = Math.max(
    MIN_VEHICLE_ICON_SIZE,
    Math.round(baseSize * SIZE_SCALES[size])
  )
  if (!zoomSizing?.enabled) return manual
  return Math.max(
    MIN_VEHICLE_ICON_SIZE,
    Math.min(
      MAX_VEHICLE_ICON_SIZE,
      Math.round(manual * getDynamicZoomScale(zoomSizing.zoom))
    )
  )
}
