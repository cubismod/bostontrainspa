import { beforeEach, describe, expect, it } from 'vitest'

import {
  APP_THEME_PRESET_GROUPS,
  APP_THEME_PRESETS,
  applyAppTheme,
  getContrastRatio,
  getReadableForeground,
  getThemeColor,
  getThemeColors,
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
      'Pride Colors',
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

  it('supports multi-color Pride theme presets', () => {
    expect(getThemeColor({ mode: 'preset', preset: 'pride' })).toBe('#E40303')
    expect(getThemeColors({ mode: 'preset', preset: 'pride' })).toEqual([
      '#E40303',
      '#FF8C00',
      '#FFED00',
      '#008026',
      '#24408E',
      '#732982'
    ])
    expect(getThemeLabel({ mode: 'preset', preset: 'pride' })).toBe('Pride')
  })

  it('includes additional pride flag theme palettes', () => {
    expect(getThemeColors({ mode: 'preset', preset: 'lesbian' })).toEqual([
      '#D62900',
      '#EF7627',
      '#FF9B55',
      '#FFFFFF',
      '#D461A6',
      '#B55690',
      '#A50062'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'gay_mlm' })).toEqual([
      '#078D70',
      '#26CEAA',
      '#98E8C1',
      '#FFFFFF',
      '#7BADE2',
      '#5049CC',
      '#3D1A78'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'bi' })).toEqual([
      '#D60270',
      '#9B4F96',
      '#0038A8'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'transgender' })).toEqual([
      '#55CDFC',
      '#F7A8B8',
      '#FFFFFF',
      '#F7A8B8',
      '#55CDFC'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'pan' })).toEqual([
      '#FF1B8D',
      '#FFDA00',
      '#1BB3FF'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'asexual' })).toEqual([
      '#000000',
      '#A4A4A4',
      '#FFFFFF',
      '#810081'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'aromantic' })).toEqual([
      '#3AA63F',
      '#ABD47A',
      '#FFFFFF',
      '#AAAAAA',
      '#000000'
    ])
    expect(getThemeColors({ mode: 'preset', preset: 'nonbinary' })).toEqual([
      '#FFF430',
      '#FFFFFF',
      '#9C59D1',
      '#000000'
    ])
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
    expect(style.getPropertyValue('--app-theme-color-stops')).toBe('#FFFF00')
    expect(style.getPropertyValue('--app-theme-surface')).toBe('#FFFF00')
    expect(style.getPropertyValue('--app-theme-accent-surface')).toBe('#FFFF00')
    expect(style.getPropertyValue('--app-theme-rgb')).toBe('255 255 0')
    expect(style.getPropertyValue('--app-theme-foreground')).toBe('#000000')
    expect(style.getPropertyValue('--app-theme-icon-filter')).toBe('none')
    expect(style.getPropertyValue('--app-theme-badge-bg')).toBe('#111827')
    expect(style.getPropertyValue('--app-theme-badge-fg')).toBe('#FFFFFF')
    expect(document.documentElement.dataset.appThemePalette).toBe('single')
  })

  it('applies multi-color theme CSS variables to the document root', () => {
    applyAppTheme({ mode: 'preset', preset: 'pride' })

    const style = document.documentElement.style
    expect(style.getPropertyValue('--app-theme-color')).toBe('#E40303')
    expect(style.getPropertyValue('--app-theme-color-stops')).toBe(
      '#E40303, #FF8C00, #FFED00, #008026, #24408E, #732982'
    )
    expect(style.getPropertyValue('--app-theme-surface')).toBe(
      'linear-gradient(90deg, #E40303, #FF8C00, #FFED00, #008026, #24408E, #732982)'
    )
    expect(style.getPropertyValue('--app-theme-accent-surface')).toBe(
      'linear-gradient(90deg, #E40303, #FF8C00, #FFED00, #008026, #24408E, #732982)'
    )
    expect(style.getPropertyValue('--app-theme-foreground')).toBe('#FFFFFF')
    expect(document.documentElement.dataset.appThemePalette).toBe('multi')
  })
})
