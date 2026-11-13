import { getCookie, setCookie } from './utils'
import { setAccessibilityState, type UiStoreState } from './ui-store'

export const A11Y_OPTIONS = [
  'reduceMotion',
  'highContrast',
  'largerText',
  'strongFocus',
  'reduceTransparency'
] as const

export type A11yOption = (typeof A11Y_OPTIONS)[number]
export type A11yOptionState = Record<A11yOption, boolean>

/**
 * Cookie and root-class names. The inline script in layouts/_default/baseof.html
 * repeats these names so the options apply before first paint; keep both in sync
 * (the accessibility test checks the template and stylesheet for each name).
 */
export const A11Y_MODE_COOKIE = 'a11y-mode'
export const A11Y_KEYS: Record<A11yOption, string> = {
  reduceMotion: 'a11y-reduce-motion',
  highContrast: 'a11y-high-contrast',
  largerText: 'a11y-larger-text',
  strongFocus: 'a11y-strong-focus',
  reduceTransparency: 'a11y-reduce-transparency'
}

export const A11Y_TOGGLE_IDS: Record<A11yOption, string> = {
  reduceMotion: 'toggle-a11y-reduce-motion',
  highContrast: 'toggle-a11y-high-contrast',
  largerText: 'toggle-a11y-larger-text',
  strongFocus: 'toggle-a11y-strong-focus',
  reduceTransparency: 'toggle-a11y-reduce-transparency'
}

export function getSavedA11yMode(): boolean {
  return getCookie(A11Y_MODE_COOKIE) === 'on'
}

/**
 * Switching the mode clears per-option overrides, so every option follows the
 * mode until the user sets that option individually again.
 */
export function saveA11yMode(on: boolean): void {
  setCookie(A11Y_MODE_COOKIE, on ? 'on' : 'off')
  for (const option of A11Y_OPTIONS) {
    setCookie(A11Y_KEYS[option], '', -1)
  }
}

/** Explicit per-option setting, or null when the option follows the mode. */
export function getSavedA11yOverride(option: A11yOption): boolean | null {
  const value = getCookie(A11Y_KEYS[option])
  if (value === 'on') return true
  if (value === 'off') return false
  return null
}

export function saveA11yOption(option: A11yOption, on: boolean): void {
  setCookie(A11Y_KEYS[option], on ? 'on' : 'off')
}

/**
 * Effective option values. An explicit per-option cookie wins. Otherwise the
 * option follows the mode, and reduced motion and high contrast fall back to
 * the operating system preference when the mode is off.
 */
export function resolveA11yOptions(
  mode: boolean = getSavedA11yMode(),
  systemPrefers: (query: string) => boolean = systemMediaMatches
): A11yOptionState {
  const system: Partial<A11yOptionState> = {
    reduceMotion: systemPrefers('(prefers-reduced-motion: reduce)'),
    highContrast: systemPrefers('(prefers-contrast: more)')
  }
  const resolved = {} as A11yOptionState
  for (const option of A11Y_OPTIONS) {
    const override = getSavedA11yOverride(option)
    if (override !== null) {
      resolved[option] = override
    } else if (mode) {
      resolved[option] = true
    } else {
      resolved[option] = system[option] ?? false
    }
  }
  return resolved
}

function systemMediaMatches(query: string): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.(query).matches
}

export function applyA11yClasses(
  options: A11yOptionState,
  root: HTMLElement = document.documentElement
): void {
  for (const option of A11Y_OPTIONS) {
    root.classList.toggle(A11Y_KEYS[option], options[option])
  }
}

/**
 * Trailing Leaflet options for programmatic pans and zooms. Spread the result
 * so that, with reduced motion off, the call keeps its original arguments.
 */
export function mapMotionArgs(): [] | [{ animate: false }] {
  const options = mapMotionOptions()
  return options ? [options] : []
}

/** Leaflet options for a single pan. Undefined keeps Leaflet's default animation. */
export function mapMotionOptions(): { animate: false } | undefined {
  return resolveA11yOptions().reduceMotion ? { animate: false } : undefined
}

export function prefersReducedMotion(): boolean {
  return resolveA11yOptions().reduceMotion
}

export function syncAccessibilityState(state: UiStoreState): A11yOptionState {
  const mode = getSavedA11yMode()
  const options = resolveA11yOptions(mode)
  applyA11yClasses(options)
  setAccessibilityState(state, mode, options)
  return options
}

/** Wires the Accessibility section of the Display modal. */
export function initAccessibilityControls(
  state: UiStoreState,
  doc: Document = document
): void {
  doc.getElementById('toggle-a11y-mode')?.addEventListener('click', () => {
    const allEnabled = A11Y_OPTIONS.every(
      (option) => resolveA11yOptions()[option]
    )
    saveA11yMode(!allEnabled)
    // Clearing the group also clears options inherited from system preferences.
    if (allEnabled) {
      for (const option of A11Y_OPTIONS) saveA11yOption(option, false)
    }
    syncAccessibilityState(state)
  })

  for (const option of A11Y_OPTIONS) {
    doc
      .getElementById(A11Y_TOGGLE_IDS[option])
      ?.addEventListener('click', () => {
        saveA11yOption(option, !resolveA11yOptions()[option])
        syncAccessibilityState(state)
      })
  }

  syncAccessibilityState(state)
}
