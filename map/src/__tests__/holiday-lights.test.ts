import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/styles/map.css'), 'utf8')

function declarations(selector: string): string {
  const marker = `\n\n${selector} {`
  const index = css.indexOf(marker)
  expect(index, `missing CSS rule: ${selector}`).toBeGreaterThanOrEqual(0)
  const open = index + marker.length - 1
  let depth = 1
  let cursor = open + 1
  while (depth > 0 && cursor < css.length) {
    if (css[cursor] === '{') depth += 1
    if (css[cursor] === '}') depth -= 1
    cursor += 1
  }
  return css.slice(open + 1, cursor - 1)
}

describe('holiday light outlines', () => {
  it('fades bulbs in and out with an animation', () => {
    const keyframes = declarations('@keyframes holiday-twinkle')
    expect(keyframes).toContain('opacity: 1')
    expect(keyframes).toContain('opacity: 0.2')
  })

  it('twinkles both halves of the panel and popup frames out of phase', () => {
    const frame = declarations(
      '#map .leaflet-popup-content-wrapper:has(.popup-content-shell--holiday)::before,\n.counts-holiday-section::before,\n#map .leaflet-popup-content-wrapper:has(.popup-content-shell--holiday)::after,\n.counts-holiday-section::after'
    )
    expect(frame).toContain('animation: holiday-twinkle')

    const rotated = declarations(
      '#map .leaflet-popup-content-wrapper:has(.popup-content-shell--holiday)::after,\n.counts-holiday-section::after'
    )
    expect(rotated).toContain('transform: rotate(180deg)')
    expect(rotated).toContain('animation-delay: -0.75s')
  })

  it('twinkles alternating marker bulbs instead of the whole outline at once', () => {
    const lights = declarations(
      '.holiday-marker-lights::before,\n.holiday-marker-lights::after'
    )
    expect(lights).toContain('animation: holiday-twinkle')
    expect(css).toContain('animation-delay: -0.75s')

    expect(
      declarations(
        '.vehicle-holiday-icon__ring > .holiday-marker-lights::before'
      )
    ).toContain('background-image')
    expect(
      declarations(
        '.vehicle-holiday-icon__ring > .holiday-marker-lights::after'
      )
    ).toContain('background-image')
    expect(
      declarations(
        '.vehicle-triangle-icon__shape > .holiday-marker-lights::before'
      )
    ).toContain('background-image')
    expect(
      declarations(
        '.vehicle-triangle-icon__shape > .holiday-marker-lights::after'
      )
    ).toContain('background-image')
    expect(
      declarations(
        '.vehicle-rounded-icon__shape > .holiday-marker-lights::before'
      )
    ).toContain('background-image')
    expect(
      declarations(
        '.vehicle-rounded-icon__shape > .holiday-marker-lights::after'
      )
    ).toContain('background-image')
  })

  it('keeps high-contrast outlines free of twinkling bulbs', () => {
    expect(css).toContain('.a11y-high-contrast .holiday-marker-lights::before')
    expect(css).toContain('.a11y-high-contrast .holiday-marker-lights::after')
  })
})
