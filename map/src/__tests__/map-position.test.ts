import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import type { Map as LeafletMap } from 'leaflet'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  getInitialMapPosition,
  getSavedMapPosition,
  initMapPositionPersistence,
  saveMapPosition
} from '../map-position'

describe('map position cookie', () => {
  beforeEach(() => {
    document.cookie = ''
  })

  it('ignores a missing map position cookie', () => {
    expect(getSavedMapPosition()).toBeNull()
  })

  it('reads a saved center and zoom', () => {
    document.cookie = 'map-position=42.36565,-71.05236,15'

    expect(getSavedMapPosition()).toEqual({
      center: [42.36565, -71.05236],
      zoom: 15
    })
  })

  it('writes the center and zoom with fixed precision', () => {
    saveMapPosition({
      center: [42.365654321, -71.052369876],
      zoom: 14
    })

    expect(document.cookie).toContain('map-position=42.365654,-71.052370,14')
    expect(getSavedMapPosition()).toEqual({
      center: [42.365654, -71.05237],
      zoom: 14
    })
  })

  it('uses the default view when no position was saved', () => {
    expect(getInitialMapPosition()).toEqual({
      center: [42.36565, -71.05236],
      zoom: 13
    })
  })

  it('uses the saved view when one exists', () => {
    document.cookie = 'map-position=40.7128,-74.006,17'

    expect(getInitialMapPosition()).toEqual({
      center: [40.7128, -74.006],
      zoom: 17
    })
  })

  it('saves the current view whenever the map stops moving', () => {
    const handlers = new Map<string, () => void>()
    const map = {
      on: vi.fn((event: string, handler: () => void) => {
        handlers.set(event, handler)
      }),
      getCenter: () => ({ lat: 40.7128, lng: -74.006 }),
      getZoom: () => 17
    } as unknown as LeafletMap

    initMapPositionPersistence(map)

    expect(map.on).toHaveBeenCalledWith('moveend', expect.any(Function))
    handlers.get('moveend')?.()

    expect(getSavedMapPosition()).toEqual({
      center: [40.7128, -74.006],
      zoom: 17
    })
  })

  it('ignores malformed or out-of-range cookies', () => {
    for (const value of [
      'invalid',
      '42,-71',
      '42,-71,13,extra',
      ',,',
      '42,,13',
      'NaN,-71,13',
      '42,Infinity,13',
      '91,0,13',
      '0,-181,13',
      '0,0,13.5',
      '0,0,51'
    ]) {
      document.cookie = `map-position=${value}`
      expect(getSavedMapPosition(), value).toBeNull()
    }
  })
})

describe('map bootstrap wiring', () => {
  const mapSource = readFileSync(resolve(process.cwd(), 'src/map.ts'), 'utf8')

  it('starts at the restored position and saves later moves', () => {
    expect(mapSource).toContain(
      'const initialMapPosition = getInitialMapPosition()'
    )
    expect(mapSource).toContain(
      '.setView(initialMapPosition.center, initialMapPosition.zoom)'
    )
    expect(mapSource).toContain('initMapPositionPersistence(map)')
  })
})
