import { describe, it, expect } from 'vitest'
import { getCategoryZoomOptions } from './zoom'

describe('getCategoryZoomOptions', () => {
  it('enables drag zoom on x for category scale', () => {
    const opts = getCategoryZoomOptions()
    expect(opts.plugins.zoom.zoom?.drag?.enabled).toBe(true)
    expect(opts.plugins.zoom.zoom?.mode).toBe('x')
  })

  it('enables ctrl-drag pan on x', () => {
    const opts = getCategoryZoomOptions()
    expect(opts.plugins.zoom.pan?.enabled).toBe(true)
    expect(opts.plugins.zoom.pan?.mode).toBe('x')
    expect(opts.plugins.zoom.pan?.modifierKey).toBe('ctrl')
  })
})
