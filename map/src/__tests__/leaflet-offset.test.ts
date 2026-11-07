import { describe, expect, it, vi } from 'vitest'

import {
  getLeafletBottomOffset,
  syncLeafletBottomOffset
} from '../leaflet-offset'

describe('syncLeafletBottomOffset', () => {
  it('uses bottom menu height for Leaflet offset', () => {
    document.body.innerHTML = '<div id="bottom-menu"></div>'
    const bottomMenu = document.getElementById('bottom-menu') as HTMLElement

    Object.defineProperty(bottomMenu, 'getBoundingClientRect', {
      value: () => ({
        width: 0,
        height: 104,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        x: 0,
        y: 0,
        toJSON: () => ({})
      })
    })

    syncLeafletBottomOffset()

    expect(
      document.documentElement.style.getPropertyValue('--leaflet-bottom-offset')
    ).toBe('104px')
  })

  it('includes the floating dock bottom gap', () => {
    document.body.innerHTML =
      '<div id="bottom-menu" style="bottom: 24px"></div>'
    const bottomMenu = document.getElementById('bottom-menu') as HTMLElement
    Object.defineProperty(bottomMenu, 'getBoundingClientRect', {
      value: () => ({ height: 68 })
    })

    syncLeafletBottomOffset()

    expect(
      document.documentElement.style.getPropertyValue('--leaflet-bottom-offset')
    ).toBe('92px')
    expect(getLeafletBottomOffset()).toBe(92)
  })

  it('falls back to default offset when bottom menu is missing', () => {
    document.body.innerHTML = ''

    syncLeafletBottomOffset()

    expect(
      document.documentElement.style.getPropertyValue('--leaflet-bottom-offset')
    ).toBe('56px')
  })

  it('leaves the map bottom clear with the desktop sidebar', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    try {
      syncLeafletBottomOffset()
      expect(getLeafletBottomOffset()).toBe(0)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('applies inline bottom offset to Leaflet bottom controls', () => {
    document.body.innerHTML =
      '<div id="bottom-menu"></div><div class="leaflet-bottom"></div>'

    const bottomMenu = document.getElementById('bottom-menu') as HTMLElement
    const leafletBottom = document.querySelector(
      '.leaflet-bottom'
    ) as HTMLElement

    Object.defineProperty(bottomMenu, 'getBoundingClientRect', {
      value: () => ({
        width: 0,
        height: 98,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        x: 0,
        y: 0,
        toJSON: () => ({})
      })
    })

    syncLeafletBottomOffset()

    expect(leafletBottom.style.getPropertyValue('bottom')).toBe('98px')
    expect(leafletBottom.style.getPropertyPriority('bottom')).toBe('important')
  })
})
