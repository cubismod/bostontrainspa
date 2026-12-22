import { FERRY_COLOR } from './utils'

interface AppThemePreset {
  readonly key: string
  readonly label: string
  readonly color: string
  readonly colors?: readonly string[]
}

interface AppThemePresetGroup {
  readonly label: string
  readonly presets: readonly AppThemePreset[]
}

export const APP_THEME_PRESET_GROUPS: readonly AppThemePresetGroup[] = [
  {
    label: 'MBTA Colors',
    presets: [
      { key: 'blue', label: 'Blue', color: '#2F5DA6' },
      { key: 'green', label: 'Green', color: '#008150' },
      { key: 'orange', label: 'Orange', color: '#FD8A03' },
      { key: 'red', label: 'Red', color: '#FA2D27' },
      { key: 'silver', label: 'Silver', color: '#9A9C9D' },
      { key: 'boat', label: 'Boat', color: FERRY_COLOR },
      { key: 'capeflyer', label: 'CapeFLYER', color: '#78BC42' },
      { key: 'bus', label: 'Bus', color: '#FFFF00' },
      { key: 'commuter_rail', label: 'Commuter Rail', color: '#7B388C' }
    ]
  },
  {
    label: 'Pride Colors',
    presets: [
      {
        key: 'pride',
        label: 'Pride',
        color: '#E40303',
        colors: [
          '#E40303',
          '#FF8C00',
          '#FFED00',
          '#008026',
          '#24408E',
          '#732982'
        ]
      },
      {
        key: 'lesbian',
        label: 'Lesbian',
        color: '#D62900',
        colors: [
          '#D62900',
          '#EF7627',
          '#FF9B55',
          '#FFFFFF',
          '#D461A6',
          '#B55690',
          '#A50062'
        ]
      },
      {
        key: 'gay_mlm',
        label: 'Gay Man',
        color: '#078D70',
        colors: [
          '#078D70',
          '#26CEAA',
          '#98E8C1',
          '#FFFFFF',
          '#7BADE2',
          '#5049CC',
          '#3D1A78'
        ]
      },
      {
        key: 'bi',
        label: 'Bi',
        color: '#D60270',
        colors: ['#D60270', '#9B4F96', '#0038A8']
      },
      {
        key: 'transgender',
        label: 'Transgender',
        color: '#55CDFC',
        colors: ['#55CDFC', '#F7A8B8', '#FFFFFF', '#F7A8B8', '#55CDFC']
      },
      {
        key: 'pan',
        label: 'Pan',
        color: '#FF1B8D',
        colors: ['#FF1B8D', '#FFDA00', '#1BB3FF']
      },
      {
        key: 'asexual',
        label: 'Asexual',
        color: '#000000',
        colors: ['#000000', '#A4A4A4', '#FFFFFF', '#810081']
      },
      {
        key: 'aromantic',
        label: 'Aromantic',
        color: '#3AA63F',
        colors: ['#3AA63F', '#ABD47A', '#FFFFFF', '#AAAAAA', '#000000']
      },
      {
        key: 'nonbinary',
        label: 'Nonbinary',
        color: '#FFF430',
        colors: ['#FFF430', '#FFFFFF', '#9C59D1', '#000000']
      }
    ]
  },
  {
    label: 'Boston & Maine Colors',
    presets: [
      { key: 'boston_maine_gold', label: 'Gold', color: '#F3B620' },
      { key: 'boston_maine_maroon', label: 'Maroon', color: '#670E2C' }
    ]
  },
  {
    label: 'New York & New Haven',
    presets: [{ key: 'new_haven_orange', label: 'Orange', color: '#E86234' }]
  },
  {
    label: 'LRTA',
    presets: [{ key: 'lrta_red', label: 'Red', color: '#A01A2A' }]
  },
  {
    label: 'GATRA',
    presets: [
      { key: 'gatra_orange', label: 'Orange', color: '#F68E1C' },
      { key: 'gatra_blue', label: 'Blue', color: '#0256A4' }
    ]
  },
  {
    label: 'MEVA',
    presets: [
      { key: 'meva_coral', label: 'Coral', color: '#E86443' },
      { key: 'meva_yellow', label: 'Yellow', color: '#F8C83D' }
    ]
  },
  {
    label: 'MWRTA',
    presets: [
      { key: 'mwrta_green', label: 'Green', color: '#04B546' },
      { key: 'mwrta_indigo', label: 'Indigo', color: '#3A3B9C' }
    ]
  },
  {
    label: 'PVTA',
    presets: [
      { key: 'pvta_purple', label: 'Purple', color: '#231376' },
      { key: 'pvta_red', label: 'Red', color: '#A60025' }
    ]
  },
  {
    label: 'RIPTA',
    presets: [
      { key: 'ripta_blue', label: 'Blue', color: '#003656' },
      { key: 'ripta_teal', label: 'Teal', color: '#70ABB1' }
    ]
  },
  {
    label: 'WRTA',
    presets: [
      { key: 'wrta_blue', label: 'Blue', color: '#025294' },
      { key: 'wrta_red', label: 'Red', color: '#C22E1C' }
    ]
  },
  {
    label: 'Amtrak',
    presets: [
      { key: 'amtrak_deep_blue', label: 'Deep Blue', color: '#00537E' },
      { key: 'amtrak_blue', label: 'Blue', color: '#0078B9' },
      { key: 'amtrak_red', label: 'Red', color: '#EF3824' },
      { key: 'amtrak_cmyk_teal', label: 'CMYK Teal', color: '#005C7D' },
      { key: 'amtrak_cmyk_mint', label: 'CMYK Mint', color: '#81F0D7' },
      { key: 'amtrak_cmyk_aqua', label: 'CMYK Aqua', color: '#00B991' },
      { key: 'amtrak_cmyk_navy', label: 'CMYK Navy', color: '#002030' },
      { key: 'amtrak_green', label: 'Green', color: '#004833' },
      { key: 'amtrak_tan', label: 'Tan', color: '#BA9765' }
    ]
  }
] as const

export const APP_THEME_PRESETS: readonly AppThemePreset[] =
  APP_THEME_PRESET_GROUPS.flatMap((group) => group.presets)

export type AppThemePresetKey = string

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

function getPresetTheme(presetKey: AppThemePresetKey): AppThemePreset {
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

export function getThemeColors(selection: AppThemeSelection): string[] {
  if (selection.mode === 'custom') {
    return [getThemeColor(selection)]
  }

  const preset = getPresetTheme(selection.preset)
  const colors = preset.colors || [preset.color]
  const normalized = colors
    .map((color) => normalizeHexColor(color))
    .filter((color): color is string => color !== null)
  return normalized.length > 0 ? normalized : [getThemeColor(selection)]
}

export function getThemeLabel(selection: AppThemeSelection): string {
  if (selection.mode === 'custom') return 'Custom'
  return getPresetTheme(selection.preset).label
}

function hexToRgb(hexColor: string): {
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

function getRelativeLuminance(hexColor: string): number {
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

export function applyAppTheme(theme: string | AppThemeSelection): void {
  const themeColors =
    typeof theme === 'string'
      ? [normalizeHexColor(theme)].filter((color): color is string =>
          Boolean(color)
        )
      : getThemeColors(theme)
  const normalized =
    themeColors[0] || getThemeColor(DEFAULT_APP_THEME_SELECTION)
  const colorStops = themeColors.join(', ')
  const isMultiColorTheme = themeColors.length > 1
  const { r, g, b } = hexToRgb(normalized)
  const foreground = isMultiColorTheme
    ? '#FFFFFF'
    : getReadableForeground(normalized)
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
    '--app-theme-color-stops',
    colorStops
  )
  document.documentElement.style.setProperty(
    '--app-theme-surface',
    isMultiColorTheme ? `linear-gradient(90deg, ${colorStops})` : normalized
  )
  document.documentElement.style.setProperty(
    '--app-theme-accent-surface',
    isMultiColorTheme ? `linear-gradient(90deg, ${colorStops})` : normalized
  )
  document.documentElement.dataset.appThemePalette = isMultiColorTheme
    ? 'multi'
    : 'single'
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
