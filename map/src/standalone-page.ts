import { applyAppTheme, DEFAULT_APP_THEME_SELECTION } from './app-theme'
import {
  getSavedAppTheme,
  getSavedCustomAppThemeColor
} from './map-preferences'
import { initStandalonePwaClass } from './pwa'

export function initStandalonePage(): void {
  const savedTheme = getSavedAppTheme()
  const customColor = getSavedCustomAppThemeColor()
  applyAppTheme(
    savedTheme?.mode === 'preset'
      ? savedTheme
      : savedTheme?.mode === 'custom' && customColor
        ? { mode: 'custom', color: customColor }
        : DEFAULT_APP_THEME_SELECTION
  )
  initStandalonePwaClass()
}
