import { describe, expect, it } from 'vitest'

import { syncLeafletBottomOffset } from '../leaflet-offset'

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

  it('falls back to default offset when bottom menu is missing', () => {
    document.body.innerHTML = ''

    syncLeafletBottomOffset()

    expect(
      document.documentElement.style.getPropertyValue('--leaflet-bottom-offset')
    ).toBe('56px')
  })
})
