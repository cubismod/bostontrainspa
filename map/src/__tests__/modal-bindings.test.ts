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
  })
})
