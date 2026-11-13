import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { beforeEach, describe, expect, it, vi } from 'vitest'

const jar = vi.hoisted(() => new Map<string, string>())

vi.mock('../utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils')>()
  return {
    ...actual,
    getCookie: (name: string): string | null => jar.get(name) ?? null,
    setCookie: (name: string, value: string, days: number = 365): void => {
      if (days < 0 || value === '') jar.delete(name)
      else jar.set(name, value)
    }
  }
})

import {
  A11Y_KEYS,
  A11Y_MODE_COOKIE,
  A11Y_OPTIONS,
  applyA11yClasses,
  getSavedA11yMode,
  getSavedA11yOverride,
  initAccessibilityControls,
  mapMotionArgs,
  mapMotionOptions,
  prefersReducedMotion,
  resolveA11yOptions,
  saveA11yMode,
  saveA11yOption,
  syncAccessibilityState,
  type A11yOptionState
} from '../accessibility'
import { createUiStoreState, type UiStoreState } from '../ui-store'

const templatePath = resolve(process.cwd(), '../layouts/index.html')
const baseTemplatePath = resolve(
  process.cwd(),
  '../layouts/_default/baseof.html'
)
const stylesPath = resolve(process.cwd(), 'src/styles/map.css')
const readFile = (path: string): string => readFileSync(path, 'utf8')

const NO_SYSTEM = (): boolean => false
const ALL_OFF: A11yOptionState = {
  reduceMotion: false,
  highContrast: false,
  largerText: false,
  strongFocus: false,
  reduceTransparency: false
}

function setCookies(pairs: Record<string, string>): void {
  for (const [name, value] of Object.entries(pairs)) jar.set(name, value)
}

describe('accessibility cookies', () => {
  beforeEach(() => {
    jar.clear()
    document.documentElement.className = ''
  })

  it('defaults the mode to off and each option to no override', () => {
    expect(getSavedA11yMode()).toBe(false)
    for (const option of A11Y_OPTIONS) {
      expect(getSavedA11yOverride(option)).toBeNull()
    }
  })

  it('reads mode and per-option overrides from cookies', () => {
    setCookies({
      [A11Y_MODE_COOKIE]: 'on',
      [A11Y_KEYS.largerText]: 'off'
    })
    expect(getSavedA11yMode()).toBe(true)
    expect(getSavedA11yOverride('largerText')).toBe(false)
    expect(getSavedA11yOverride('highContrast')).toBeNull()
  })

  it('writes the mode cookie and clears per-option overrides', () => {
    setCookies({
      [A11Y_KEYS.highContrast]: 'on',
      [A11Y_KEYS.largerText]: 'off'
    })
    saveA11yMode(true)
    expect(getSavedA11yMode()).toBe(true)
    expect(getSavedA11yOverride('highContrast')).toBeNull()
    expect(getSavedA11yOverride('largerText')).toBeNull()
  })

  it('writes a per-option cookie', () => {
    saveA11yOption('strongFocus', true)
    expect(getSavedA11yOverride('strongFocus')).toBe(true)
  })
})

describe('resolveA11yOptions', () => {
  beforeEach(() => {
    jar.clear()
  })

  it('turns every option on when the mode is on', () => {
    setCookies({ [A11Y_MODE_COOKIE]: 'on' })
    const resolved = resolveA11yOptions(true, NO_SYSTEM)
    for (const option of A11Y_OPTIONS) expect(resolved[option]).toBe(true)
  })

  it('lets an explicit off override beat an active mode', () => {
    setCookies({
      [A11Y_MODE_COOKIE]: 'on',
      [A11Y_KEYS.reduceMotion]: 'off'
    })
    const resolved = resolveA11yOptions(true, NO_SYSTEM)
    expect(resolved.reduceMotion).toBe(false)
    expect(resolved.highContrast).toBe(true)
  })

  it('lets an explicit on override work with the mode off', () => {
    setCookies({ [A11Y_KEYS.largerText]: 'on' })
    const resolved = resolveA11yOptions(false, NO_SYSTEM)
    expect(resolved.largerText).toBe(true)
    expect(resolved.strongFocus).toBe(false)
  })

  it('follows OS reduced-motion and high-contrast preferences when the mode is off', () => {
    const system = (query: string): boolean =>
      query === '(prefers-reduced-motion: reduce)' ||
      query === '(prefers-contrast: more)'
    const resolved = resolveA11yOptions(false, system)
    expect(resolved.reduceMotion).toBe(true)
    expect(resolved.highContrast).toBe(true)
    expect(resolved.largerText).toBe(false)
    expect(resolved.reduceTransparency).toBe(false)
  })

  it('does not let OS preferences override an explicit off cookie', () => {
    setCookies({ [A11Y_KEYS.reduceMotion]: 'off' })
    const system = (query: string): boolean =>
      query === '(prefers-reduced-motion: reduce)'
    expect(resolveA11yOptions(false, system).reduceMotion).toBe(false)
  })

  it('applies the mode when it is not passed explicitly', () => {
    setCookies({ [A11Y_MODE_COOKIE]: 'on' })
    expect(resolveA11yOptions(undefined, NO_SYSTEM).largerText).toBe(true)
  })
})

describe('applyA11yClasses', () => {
  beforeEach(() => {
    document.documentElement.className = ''
  })

  it('adds a class for each enabled option and removes disabled ones', () => {
    applyA11yClasses({ ...ALL_OFF, largerText: true, reduceMotion: true })
    const root = document.documentElement
    expect(root.classList.contains(A11Y_KEYS.largerText)).toBe(true)
    expect(root.classList.contains(A11Y_KEYS.reduceMotion)).toBe(true)
    expect(root.classList.contains(A11Y_KEYS.highContrast)).toBe(false)

    applyA11yClasses(ALL_OFF)
    expect(root.classList.contains(A11Y_KEYS.largerText)).toBe(false)
  })
})

describe('map motion helpers', () => {
  beforeEach(() => {
    jar.clear()
    document.documentElement.className = ''
  })

  it('leaves Leaflet calls unchanged when reduced motion is off', () => {
    expect(mapMotionArgs()).toEqual([])
    expect(mapMotionOptions()).toBeUndefined()
    expect(prefersReducedMotion()).toBe(false)
  })

  it('passes animate: false to Leaflet when reduced motion is on', () => {
    setCookies({ [A11Y_MODE_COOKIE]: 'on' })
    expect(mapMotionArgs()).toEqual([{ animate: false }])
    expect(mapMotionOptions()).toEqual({ animate: false })
    expect(prefersReducedMotion()).toBe(true)
  })
})

describe('accessibility controls', () => {
  let state: UiStoreState

  function buildDisplayModal(): HTMLElement {
    const root = document.createElement('div')
    root.id = 'a11y-root'
    root.innerHTML = [
      '<input type="checkbox" id="toggle-a11y-mode" />',
      ...A11Y_OPTIONS.map(
        (option) =>
          `<input type="checkbox" id="toggle-a11y-${option
            .replace(/([A-Z])/g, '-$1')
            .toLowerCase()}" />`
      )
    ].join('')
    document.body.appendChild(root)
    return root
  }

  beforeEach(() => {
    jar.clear()
    document.documentElement.className = ''
    document.body.innerHTML = ''
    state = createUiStoreState()
  })

  it('syncs the store and root classes to the resolved state', () => {
    setCookies({ [A11Y_MODE_COOKIE]: 'on' })
    syncAccessibilityState(state)
    expect(state.a11yMode).toBe(true)
    expect(state.a11yOptions.highContrast).toBe(true)
    expect(
      document.documentElement.classList.contains(A11Y_KEYS.highContrast)
    ).toBe(true)
  })

  it('selects all options from the group checkbox and clears individual overrides', () => {
    const root = buildDisplayModal()
    setCookies({ [A11Y_KEYS.largerText]: 'off' })
    initAccessibilityControls(state, document)

    root.querySelector<HTMLInputElement>('#toggle-a11y-mode')?.click()

    expect(state.a11yMode).toBe(true)
    expect(getSavedA11yOverride('largerText')).toBeNull()
    expect(state.a11yOptions.largerText).toBe(true)
  })

  it('selects a partially enabled group, then clears every option', () => {
    const root = buildDisplayModal()
    setCookies({ [A11Y_MODE_COOKIE]: 'on', [A11Y_KEYS.largerText]: 'off' })
    initAccessibilityControls(state, document)
    const group = root.querySelector<HTMLInputElement>('#toggle-a11y-mode')!

    group.click()
    expect(Object.values(state.a11yOptions).every(Boolean)).toBe(true)

    group.click()
    expect(state.a11yOptions).toEqual(ALL_OFF)
    for (const option of A11Y_OPTIONS) {
      expect(getSavedA11yOverride(option)).toBe(false)
    }
  })

  it('flips one option without changing the mode', () => {
    const root = buildDisplayModal()
    initAccessibilityControls(state, document)

    root.querySelector<HTMLInputElement>('#toggle-a11y-high-contrast')?.click()

    expect(getSavedA11yOverride('highContrast')).toBe(true)
    expect(state.a11yMode).toBe(false)
    expect(state.a11yOptions.highContrast).toBe(true)

    root.querySelector<HTMLInputElement>('#toggle-a11y-high-contrast')?.click()
    expect(getSavedA11yOverride('highContrast')).toBe(false)
    expect(state.a11yOptions.highContrast).toBe(false)
  })

  it('wires the store setter to report unchanged state', () => {
    syncAccessibilityState(state)
    const before = { ...state.a11yOptions }
    syncAccessibilityState(state)
    expect(state.a11yOptions).toEqual(before)
  })
})

describe('accessibility markup and styles', () => {
  const html = (): string => readFile(templatePath)
  const baseTemplate = (): string => readFile(baseTemplatePath)
  const styles = (): string => readFile(stylesPath)

  it('adds an Accessibility section with a select-all checkbox', () => {
    const markup = html()
    expect(markup).toContain('id="display-modal-details"')
    expect(markup).toContain('>Accessibility</h3>')
    expect(markup).toContain('id="toggle-a11y-mode"')
    expect(markup).toContain(
      ':checked="Object.values($store.ui.a11yOptions).every(Boolean)"'
    )
    expect(markup).toContain('x-effect="$el.indeterminate =')
  })

  it('renders a labeled checkbox for each accessibility option', () => {
    const markup = html()
    expect(markup).toContain('id="toggle-a11y-reduce-motion"')
    expect(markup).toContain('id="toggle-a11y-high-contrast"')
    expect(markup).toContain('id="toggle-a11y-larger-text"')
    expect(markup).toContain('id="toggle-a11y-strong-focus"')
    expect(markup).toContain('id="toggle-a11y-reduce-transparency"')
    expect(markup).toContain(':checked="$store.ui.a11yOptions.reduceMotion"')
  })

  it('names every accessibility checkbox with its visible label', () => {
    const markup = html()
    const keys = [
      'mode',
      'reduce-motion',
      'high-contrast',
      'larger-text',
      'strong-focus',
      'reduce-transparency'
    ]
    for (const key of keys) {
      expect(markup).toContain(`id="a11y-label-${key}"`)
      expect(markup).toContain(`aria-labelledby="a11y-label-${key}"`)
    }
  })

  it('keeps the head script in sync with the cookie and class names', () => {
    const script = baseTemplate()
    expect(script).toMatch(/cookie\(['"]a11y-mode['"]\)/)
    for (const name of Object.values(A11Y_KEYS)) {
      expect(script).toMatch(new RegExp(`['"]${name}['"]`))
    }
  })

  it('defines a stylesheet rule for every accessibility class', () => {
    const css = styles()
    for (const name of Object.values(A11Y_KEYS)) {
      expect(css).toContain(`.${name}`)
    }
  })

  it('documents every accessibility cookie in the cookie policy', () => {
    const policy = readFile(resolve(process.cwd(), '../content/cookies.md'))
    expect(policy).toContain(`\`${A11Y_MODE_COOKIE}\``)
    for (const name of Object.values(A11Y_KEYS)) {
      expect(policy).toContain(`\`${name}\``)
    }
  })

  it('scales the root font size for larger text', () => {
    expect(styles()).toMatch(/html\.a11y-larger-text\s*\{[^}]*font-size/)
  })

  it('makes the reduce-motion rules override Leaflet zoom transitions', () => {
    expect(styles()).toContain('.a11y-reduce-motion .leaflet-zoom-anim')
  })
})

describe('store default', () => {
  it('starts with every accessibility option off', () => {
    const state = createUiStoreState()
    expect(state.a11yMode).toBe(false)
    expect(state.a11yOptions).toEqual(ALL_OFF)
  })
})

describe('leaflet call sites', () => {
  it('passes motion options from the map, nearby, and tracking modules', () => {
    const map = readFile(resolve(process.cwd(), 'src/map.ts'))
    const nearby = readFile(resolve(process.cwd(), 'src/nearby-modal.ts'))
    const tracking = readFile(resolve(process.cwd(), 'src/tracking.ts'))
    expect(map).toContain('...mapMotionArgs()')
    expect(map).toContain('map.panTo(latlng, mapMotionOptions())')
    expect(nearby).toContain('...mapMotionArgs()')
    expect(tracking).toContain(
      'map.panTo(marker.getLatLng(), mapMotionOptions())'
    )
  })

  it('reads the in-app reduced-motion option in nearby row animations', () => {
    const animations = readFile(
      resolve(process.cwd(), 'src/nearby-animations.ts')
    )
    expect(animations).toContain('refresh(!prefersReducedMotion())')
  })
})
