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

  it('enables pinch zoom with x limits', () => {
    const opts = getCategoryZoomOptions()
    expect(opts.plugins.zoom.zoom?.pinch?.enabled).toBe(true)
    expect(opts.plugins.zoom.limits?.x?.min).toBe('original')
    expect(opts.plugins.zoom.limits?.x?.max).toBe('original')
  })

  it('uses no modifier key on touch devices', () => {
    Object.defineProperty(window.navigator, 'maxTouchPoints', {
      value: 2,
      configurable: true
    })
    const touchOpts = getCategoryZoomOptions()
    expect(touchOpts.plugins.zoom.pan?.modifierKey).toBeUndefined()
    Object.defineProperty(window.navigator, 'maxTouchPoints', {
      value: 0,
      configurable: true
    })
    const desktopOpts = getCategoryZoomOptions()
    expect(desktopOpts.plugins.zoom.pan?.modifierKey).toBe('ctrl')
  })
})
