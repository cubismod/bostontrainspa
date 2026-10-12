import { expect, it } from 'vitest'
import { syncMapStyleControls } from '../map-style-controls'
import type { MapStylePreference } from '../map-preferences'

it.each<MapStylePreference>([
  'basic',
  'streets',
  'hybrid',
  'outdoor',
  'openstreetmap'
])('selects exactly one map-style tile for %s', (style) => {
  const refs = {
    toggleMapStyle: document.createElement('button'),
    useHybrid: document.createElement('button'),
    useOutdoor: document.createElement('button'),
    useOpenStreetMap: document.createElement('button')
  }
  syncMapStyleControls(style, refs)
  const selected = Object.entries(refs)
    .filter(([, el]) => el.getAttribute('aria-pressed') === 'true')
    .map(([key]) => key)
  expect(selected).toEqual([
    style === 'basic' || style === 'streets'
      ? 'toggleMapStyle'
      : style === 'hybrid'
        ? 'useHybrid'
        : style === 'outdoor'
          ? 'useOutdoor'
          : 'useOpenStreetMap'
  ])
})
