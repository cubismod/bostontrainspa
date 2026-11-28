import {
  APP_THEME_PRESETS,
  DEFAULT_APP_THEME_SELECTION,
  applyAppTheme,
  getReadableForeground,
  getThemeColor,
  getThemeColors,
  getThemeLabel,
  normalizeHexColor,
  type AppThemeSelection
} from './app-theme'
import {
  getSavedAppTheme,
  getSavedCustomAppThemeColor,
  saveAppTheme,
  saveCustomAppThemeColor
} from './map-preferences'
import { getUiStoreState, setAppThemeDisplayState } from './ui-store'

export function initAppThemeControls(signal?: AbortSignal): void {
  let currentAppThemeSelection = getInitialAppThemeSelection()
  const refs = {
    themeModal: document.getElementById('theme-modal'),
    themeCustomColor: document.getElementById(
      'theme-custom-color'
    ) as HTMLInputElement | null,
    themeCustomApply: document.getElementById('theme-custom-apply')
  }
  function getInitialAppThemeSelection(): AppThemeSelection {
    const savedTheme = getSavedAppTheme()
    if (savedTheme?.mode === 'preset') {
      return { mode: 'preset', preset: savedTheme.preset }
    }

    if (savedTheme?.mode === 'custom') {
      const savedCustomColor = getSavedCustomAppThemeColor()
      if (savedCustomColor) {
        return { mode: 'custom', color: savedCustomColor }
      }
    }

    return DEFAULT_APP_THEME_SELECTION
  }

  function applyCurrentAppTheme(customError = ''): void {
    const activeColor = getThemeColor(currentAppThemeSelection)
    const activeColors = getThemeColors(currentAppThemeSelection)
    const customColor =
      currentAppThemeSelection.mode === 'custom'
        ? activeColor
        : getSavedCustomAppThemeColor() || activeColor

    applyAppTheme(currentAppThemeSelection)
    setAppThemeDisplayState(getUiStoreState(), {
      selectedValue:
        currentAppThemeSelection.mode === 'custom'
          ? 'custom'
          : `preset:${currentAppThemeSelection.preset}`,
      activeLabel: getThemeLabel(currentAppThemeSelection),
      activeColor,
      activeColors,
      activeForeground: getReadableForeground(activeColor),
      customColor,
      customError
    })
  }

  function selectPresetAppTheme(
    preset: AppThemeSelection & { mode: 'preset' }
  ): void {
    currentAppThemeSelection = preset
    saveAppTheme(preset)
    applyCurrentAppTheme()
  }

  function selectCustomAppTheme(color: string): void {
    const normalized = normalizeHexColor(color)
    if (!normalized) {
      applyCurrentAppTheme('Enter a valid hex color, like #7B388C.')
      return
    }

    currentAppThemeSelection = { mode: 'custom', color: normalized }
    saveCustomAppThemeColor(normalized)
    saveAppTheme({ mode: 'custom' })
    applyCurrentAppTheme()
  }

  function bindAppThemeControls(): void {
    refs.themeModal?.addEventListener(
      'change',
      (event) => {
        const input = event.target
        if (
          !(input instanceof HTMLInputElement) ||
          input.name !== 'app-theme-preset'
        ) {
          return
        }

        const preset = APP_THEME_PRESETS.find(
          (themePreset) => themePreset.key === input.value
        )
        if (!preset) return
        selectPresetAppTheme({ mode: 'preset', preset: preset.key })
      },
      { signal }
    )

    refs.themeCustomColor?.addEventListener(
      'input',
      () => {
        setAppThemeDisplayState(getUiStoreState(), {
          ...getUiStoreState().appTheme,
          customColor: refs.themeCustomColor?.value || '',
          customError: ''
        })
      },
      { signal }
    )

    refs.themeCustomApply?.addEventListener(
      'click',
      () => {
        selectCustomAppTheme(refs.themeCustomColor?.value || '')
      },
      { signal }
    )
  }

  applyCurrentAppTheme()
  bindAppThemeControls()
}
