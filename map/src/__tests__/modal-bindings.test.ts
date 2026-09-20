import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const templatePath = resolve(process.cwd(), '../layouts/index.html')

describe('modal bindings', () => {
  it('does not use boolean hidden bindings on Alpine modal state', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).not.toContain(':hidden="!$store.ui.modals.infoOpen"')
    expect(html).not.toContain(':hidden="!$store.ui.modals.countsOpen"')
    expect(html).not.toContain(':hidden="!$store.ui.modals.alertsOpen"')
    expect(html).not.toContain(':hidden="!$store.ui.modals.themeOpen"')
    expect(html).not.toContain(':hidden="!$store.ui.modals.displayOpen"')
  })

  it('defines a global x-cloak style', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toContain('[x-cloak]')
  })

  it('keeps safe-area chrome inside the app controls', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).not.toContain('app-safe-area-chrome')
    expect(html).not.toContain('app-bottom-safe-area-chrome')
    expect(html).not.toContain(
      '<body class="text-gray-100" style="padding-top:'
    )
  })

  it('keeps modal layers above the app chrome', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toMatch(/id="info-modal-backdrop"[\s\S]*z-\[4000\]/)
    expect(html).toMatch(/id="info-modal"[\s\S]*z-\[4100\]/)
  })

  it('does not leave top status controls vertically translated', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/styles/map.css'),
      'utf8'
    )

    expect(styles).toMatch(
      /\.app-top-chrome \.app-top-status[\s\S]*translate:\s*0 0 !important/
    )
  })

  it('lets the bottom menu grow when the More sheet opens in standalone PWA', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/styles/map.css'),
      'utf8'
    )

    expect(styles).not.toMatch(/^\s*height: calc\(2\.4rem/m)
    expect(styles).toContain('min-height: calc(2.4rem')
  })

  it('uses x-cloak on x-show warning and tracking elements', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toMatch(
      /id="off-hours-warning"[\s\S]*x-show="\$store\.ui\.offHoursWarningVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="layers-hidden-warning"[\s\S]*x-show="\$store\.ui\.layersHiddenWarningVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="tracking-status-text"[\s\S]*x-show="\$store\.ui\.tracking\.statusVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="tracking-speed-text"[\s\S]*x-show="\$store\.ui\.tracking\.speedVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="tracking-stop-btn"[\s\S]*x-show="\$store\.ui\.tracking\.stopVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="mode-conflict"[\s\S]*x-show="\$store\.ui\.modeConflictText"[\s\S]*x-cloak/
    )
  })

  it('defines theme modal controls and Alpine bindings', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toContain('id="theme-button"')
    expect(html).toContain('id="theme-modal"')
    expect(html).toContain('id="theme-modal-backdrop"')
    expect(html).toContain('id="theme-custom-color"')
    expect(html).toContain('id="theme-custom-apply"')
    expect(html).toContain("$store.ui.modals.themeOpen ? 'is-open' : ''")
    expect(html).toContain('x-for="group in $store.ui.themePresetGroups"')
    expect(html).toContain(':value="preset.key"')
    expect(html).toContain(
      ':checked="$store.ui.appTheme.selectedValue === `preset:${preset.key}`"'
    )
  })

  it('keeps primary actions labeled with a More sheet for secondaries', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toContain('id="follow-location"')
    expect(html).toContain('id="nearby-button"')
    expect(html).toContain('id="alerts-button"')
    expect(html).toContain('id="more-button"')
    expect(html).toContain('id="more-sheet"')
    expect(html).toContain('app-bottom-label')
    expect(html).toContain('id="counts-button"')
    expect(html).toContain('id="theme-button"')
    expect(html).toContain('id="info-button"')
    expect(html).toContain('id="display-button"')
    expect(html).toContain('id="stats-button"')
    expect(html).toContain('id="toggle-random-tracking"')
  })

  it('defines display modal controls and Alpine bindings', () => {
    const html = readFileSync(templatePath, 'utf8')

    expect(html).toContain('id="display-button"')
    expect(html).toContain('id="display-modal"')
    expect(html).toContain('id="display-modal-backdrop"')
    expect(html).toContain('id="display-modal-close"')
    expect(html).toContain('id="toggle-map-style"')
    expect(html).toContain('id="use-openstreetmap"')
    expect(html).toContain('id="use-hybrid"')
    expect(html).toContain('id="use-outdoor"')
    expect(html).toContain("$store.ui.modals.displayOpen ? 'is-open' : ''")
  })
})
