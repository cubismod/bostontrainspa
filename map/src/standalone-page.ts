import { applyAppTheme, DEFAULT_APP_THEME_SELECTION } from './app-theme'
import {
  getSavedAppTheme,
  getSavedCustomAppThemeColor
} from './map-preferences'
import { initStandalonePwaClass } from './pwa'
import { initNotifications } from './notifications'

export function initStandalonePage(): void {
  initNotifications()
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
