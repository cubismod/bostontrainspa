import { applyAppTheme, DEFAULT_APP_THEME_SELECTION } from './app-theme'
import {
  getSavedAppTheme,
  getSavedCustomAppThemeColor
} from './map-preferences'
import { initStandalonePwaClass } from './pwa'
import { initUiStore } from './ui-store'
import { initNearbyPage } from './nearby-page'
import './styles/nearby.css'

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
initUiStore()
initNearbyPage()
