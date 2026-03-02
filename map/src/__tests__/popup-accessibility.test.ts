import { describe, expect, it } from 'vitest'

import { getPopupColorClasses, getPopupLayoutClasses } from '../markers'

describe('popup accessibility colors', () => {
  it('uses higher-contrast text and badge colors', () => {
    const classes = getPopupColorClasses()

    expect(classes.labelText).toBe('text-slate-700')
    expect(classes.valueText).toBe('text-slate-900')
    expect(classes.statusBadge).toBe(
      'inline-flex items-center rounded border border-sky-300 bg-sky-200 px-1.5 py-0.5 text-xs font-semibold text-sky-950'
    )
    expect(classes.etaBadge).toBe(
      'inline-flex items-center rounded border border-emerald-300 bg-emerald-200 px-2 py-0.5 text-sm font-semibold text-emerald-950'
    )
    expect(classes.updatedText).toBe('text-slate-600')
  })

  it('uses responsive popup container classes for small screens', () => {
    const layout = getPopupLayoutClasses()

    expect(layout.shell).toBe('popup-content-shell')
  })
})
