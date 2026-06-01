import { beforeEach, describe, expect, it } from 'vitest'

import {
  APP_THEME_PRESET_GROUPS,
  APP_THEME_PRESETS,
  applyAppTheme,
  getContrastRatio,
  getReadableForeground,
  getThemeColor,
  getThemeLabel,
  normalizeHexColor
} from '../app-theme'

describe('app theme helpers', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('style')
  })

  it('normalizes valid hex colors', () => {
    expect(normalizeHexColor('#7b388c')).toBe('#7B388C')
    expect(normalizeHexColor('abc')).toBe('#AABBCC')
    expect(normalizeHexColor('#ABCDEF')).toBe('#ABCDEF')
  })

  it('rejects invalid hex colors', () => {
    expect(normalizeHexColor('not-a-color')).toBeNull()
    expect(normalizeHexColor('#1234')).toBeNull()
    expect(normalizeHexColor('#FFFFFG')).toBeNull()
  })

  it('returns preset and custom theme metadata', () => {
    expect(getThemeColor({ mode: 'preset', preset: 'commuter_rail' })).toBe(
      '#7B388C'
    )
    expect(getThemeLabel({ mode: 'preset', preset: 'commuter_rail' })).toBe(
      'Commuter Rail'
    )
    expect(getThemeColor({ mode: 'custom', color: '#123abc' })).toBe('#123ABC')
    expect(getThemeLabel({ mode: 'custom', color: '#123ABC' })).toBe('Custom')
  })

  it('includes grouped regional and Amtrak theme presets', () => {
    expect(APP_THEME_PRESET_GROUPS.map((group) => group.label)).toMatchObject([
      'MBTA Colors',
      'Boston & Maine Colors',
      'New York & New Haven',
      'LRTA',
      'GATRA',
      'MEVA',
      'MWRTA',
      'PVTA',
      'RIPTA',
      'WRTA',
      'Amtrak'
    ])
    expect(getThemeColor({ mode: 'preset', preset: 'lrta_red' })).toBe(
      '#A01A2A'
    )
    expect(getThemeColor({ mode: 'preset', preset: 'amtrak_cmyk_teal' })).toBe(
      '#005C7D'
    )
  })

  it('chooses readable foreground colors', () => {
    expect(getReadableForeground('#7B388C')).toBe('#FFFFFF')
    expect(getReadableForeground('#FFFF00')).toBe('#000000')
  })

  it('keeps every MBTA preset above WCAG AA contrast for normal text', () => {
    APP_THEME_PRESETS.forEach((preset) => {
      const foreground = getReadableForeground(preset.color)
      expect(getContrastRatio(preset.color, foreground)).toBeGreaterThanOrEqual(
        4.5
      )
    })
  })

  it('applies CSS variables to the document root', () => {
    applyAppTheme('#FFFF00')

    const style = document.documentElement.style
    expect(style.getPropertyValue('--app-theme-color')).toBe('#FFFF00')
    expect(style.getPropertyValue('--app-theme-rgb')).toBe('255 255 0')
    expect(style.getPropertyValue('--app-theme-foreground')).toBe('#000000')
    expect(style.getPropertyValue('--app-theme-icon-filter')).toBe('none')
    expect(style.getPropertyValue('--app-theme-badge-bg')).toBe('#111827')
    expect(style.getPropertyValue('--app-theme-badge-fg')).toBe('#FFFFFF')
  })
})
