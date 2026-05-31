export const APP_THEME_PRESETS = [
  { key: 'blue', label: 'Blue', color: '#2F5DA6' },
  { key: 'green', label: 'Green', color: '#008150' },
  { key: 'orange', label: 'Orange', color: '#FD8A03' },
  { key: 'red', label: 'Red', color: '#FA2D27' },
  { key: 'silver', label: 'Silver', color: '#9A9C9D' },
  { key: 'boat', label: 'Boat', color: '#0066FF' },
  { key: 'capeflyer', label: 'CapeFLYER', color: '#78BC42' },
  { key: 'bus', label: 'Bus', color: '#FFFF00' },
  { key: 'commuter_rail', label: 'Commuter Rail', color: '#7B388C' }
] as const

export type AppThemePresetKey = (typeof APP_THEME_PRESETS)[number]['key']

export type AppThemeSelection =
  | { mode: 'preset'; preset: AppThemePresetKey }
  | { mode: 'custom'; color: string }

export const DEFAULT_APP_THEME_SELECTION: AppThemeSelection = {
  mode: 'preset',
  preset: 'commuter_rail'
}

export function isAppThemePresetKey(value: string): value is AppThemePresetKey {
  return APP_THEME_PRESETS.some((preset) => preset.key === value)
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim()
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed)
  if (!match) return null

  const hex = match[1]
  if (hex.length === 3) {
    return `#${hex
      .split('')
      .map((char) => `${char}${char}`)
      .join('')
      .toUpperCase()}`
  }

  return `#${hex.toUpperCase()}`
}

export function getPresetTheme(
  presetKey: AppThemePresetKey
): (typeof APP_THEME_PRESETS)[number] {
  return (
    APP_THEME_PRESETS.find((preset) => preset.key === presetKey) ||
    APP_THEME_PRESETS[APP_THEME_PRESETS.length - 1]
  )
}

export function getThemeColor(selection: AppThemeSelection): string {
  if (selection.mode === 'custom') {
    return (
      normalizeHexColor(selection.color) ||
      getThemeColor(DEFAULT_APP_THEME_SELECTION)
    )
  }
  return getPresetTheme(selection.preset).color
}

export function getThemeLabel(selection: AppThemeSelection): string {
  if (selection.mode === 'custom') return 'Custom'
  return getPresetTheme(selection.preset).label
}

export function hexToRgb(hexColor: string): {
  r: number
  g: number
  b: number
} {
  const color = normalizeHexColor(hexColor) || '#7B388C'
  return {
    r: parseInt(color.slice(1, 3), 16),
    g: parseInt(color.slice(3, 5), 16),
    b: parseInt(color.slice(5, 7), 16)
  }
}

function toLinearRgbChannel(value: number): number {
  const normalized = value / 255
  if (normalized <= 0.03928) return normalized / 12.92
  return ((normalized + 0.055) / 1.055) ** 2.4
}

export function getRelativeLuminance(hexColor: string): number {
  const { r, g, b } = hexToRgb(hexColor)
  return (
    0.2126 * toLinearRgbChannel(r) +
    0.7152 * toLinearRgbChannel(g) +
    0.0722 * toLinearRgbChannel(b)
  )
}

export function getContrastRatio(
  firstHexColor: string,
  secondHexColor: string
): number {
  const first = getRelativeLuminance(firstHexColor)
  const second = getRelativeLuminance(secondHexColor)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

export function getReadableForeground(hexColor: string): '#000000' | '#FFFFFF' {
  const blackContrast = getContrastRatio(hexColor, '#000000')
  const whiteContrast = getContrastRatio(hexColor, '#FFFFFF')
  return blackContrast >= whiteContrast ? '#000000' : '#FFFFFF'
}

export function applyAppTheme(color: string): void {
  const normalized =
    normalizeHexColor(color) || getThemeColor(DEFAULT_APP_THEME_SELECTION)
  const { r, g, b } = hexToRgb(normalized)
  const foreground = getReadableForeground(normalized)
  const foregroundRgb = foreground === '#000000' ? '0 0 0' : '255 255 255'
  const iconFilter = foreground === '#000000' ? 'none' : 'invert(1)'
  const focusColor = foreground === '#000000' ? '#111827' : '#FFFFFF'
  const focusRgb = foreground === '#000000' ? '17 24 39' : '255 255 255'
  const badgeBackground = foreground === '#000000' ? '#111827' : '#FFFFFF'
  const badgeBackgroundRgb =
    foreground === '#000000' ? '17 24 39' : '255 255 255'
  const badgeForeground = getReadableForeground(badgeBackground)

  document.documentElement.style.setProperty('--app-theme-color', normalized)
  document.documentElement.style.setProperty(
    '--app-theme-rgb',
    `${r} ${g} ${b}`
  )
  document.documentElement.style.setProperty(
    '--app-theme-foreground',
    foreground
  )
  document.documentElement.style.setProperty(
    '--app-theme-foreground-rgb',
    foregroundRgb
  )
  document.documentElement.style.setProperty(
    '--app-theme-icon-filter',
    iconFilter
  )
  document.documentElement.style.setProperty('--app-theme-focus', focusColor)
  document.documentElement.style.setProperty('--app-theme-focus-rgb', focusRgb)
  document.documentElement.style.setProperty(
    '--app-theme-badge-bg',
    badgeBackground
  )
  document.documentElement.style.setProperty(
    '--app-theme-badge-bg-rgb',
    badgeBackgroundRgb
  )
  document.documentElement.style.setProperty(
    '--app-theme-badge-fg',
    badgeForeground
  )
  document
    .querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    ?.setAttribute('content', normalized)
}
