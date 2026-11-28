import { describe, expect, it } from 'vitest'

import {
  getLeafletBottomOffset,
  getLeafletTopOffset,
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

    expect(leafletBottom.style.getPropertyValue('bottom')).toBe(
      'calc(98px + var(--app-map-toolbar-bleed))'
    )
    expect(leafletBottom.style.getPropertyPriority('bottom')).toBe('important')
  })
})

describe('floating map control clearance', () => {
  function position(
    selector: string,
    x: number,
    y: number,
    width: number,
    height: number
  ): void {
    const element = document.querySelector<HTMLElement>(selector)!
    element.getBoundingClientRect = () => ({
      x,
      y,
      width,
      height,
      top: y,
      left: x,
      right: x + width,
      bottom: y + height,
      toJSON: () => ({})
    })
  }

  it('keeps popup padding above the browser toolbar as it expands and collapses', () => {
    document.body.innerHTML =
      '<div class="app-map-viewport"><div id="map"></div></div>'
    document.documentElement.style.setProperty(
      '--leaflet-bottom-offset',
      '92px'
    )
    position('.app-map-viewport', 0, 0, 390, 684)
    position('#map', 0, 0, 390, 844)
    expect(getLeafletBottomOffset()).toBe(252)
    position('.app-map-viewport', 0, 0, 390, 844)
    expect(getLeafletBottomOffset()).toBe(92)
  })

  it('includes the safe-area position and notice chip when reserving popup space', () => {
    document.body.innerHTML =
      '<div id="map"></div><header class="app-top-chrome"></header><button id="service-change-chip"></button>'
    position('#map', 0, 0, 320, 568)
    position('.app-top-chrome', 12, 59, 127, 54)
    position('#service-change-chip', 12, 119, 184, 44)
    expect(getLeafletTopOffset()).toBe(163)
    document.getElementById('service-change-chip')!.style.display = 'none'
    expect(getLeafletTopOffset()).toBe(113)
    // Desktop's header is outside the map; it must not reserve space twice.
    position('#map', 0, 88, 1280, 712)
    position('.app-top-chrome', 0, 0, 1280, 52)
    expect(getLeafletTopOffset()).toBe(0)
  })

  it('measures wrapped attribution and suppresses zoom controls only while they collide', () => {
    document.body.innerHTML =
      '<div id="map"></div><div class="leaflet-control-attribution"></div><div class="leaflet-control-zoom"></div><div class="leaflet-control-layers"></div>'
    position('.leaflet-control-attribution', 12, 400, 296, 52)
    position('.leaflet-control-layers', 262, 59, 46, 46)
    position('.leaflet-control-zoom', 262, 99, 46, 90)
    syncLeafletBottomOffset()
    expect(
      document.documentElement.style.getPropertyValue(
        '--leaflet-attribution-height'
      )
    ).toBe('52px')
    expect(
      document.documentElement.classList.contains('map-controls-crowded')
    ).toBe(true)
    position('.leaflet-control-zoom', 262, 200, 46, 90)
    syncLeafletBottomOffset()
    expect(
      document.documentElement.classList.contains('map-controls-crowded')
    ).toBe(false)
  })
})
