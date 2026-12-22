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

describe('vehicle icon selection tiles', () => {
  it('lays out three tiles using the map style selection grid', () => {
    expect(declarations('.app-vehicle-icon-styles')).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr))'
    )
  })

  it('lays out the vehicle size tiles in the same three-column grid', () => {
    expect(declarations('.app-vehicle-size-styles')).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr))'
    )
  })

  it('sizes the glyphs so small, medium and large read as different sizes', () => {
    const sizes = ['small', 'medium', 'large'].map((size) =>
      declarations(`.app-vehicle-size-glyph--${size}`)
    )
    expect(sizes[0]).toContain('font-size: 18px')
    expect(sizes[1]).toContain('font-size: 24px')
    expect(sizes[2]).toContain('font-size: 30px')
  })
})

describe('rounded rectangle vehicle markers', () => {
  it('rotates the shape with the vehicle bearing', () => {
    const shape = declarations('.vehicle-rounded-icon__shape')
    expect(shape).toContain(
      'transform: rotate(var(--vehicle-icon-bearing, 0deg))'
    )
    expect(shape).toContain('transform-origin: center')
  })

  it('keeps a rounded nose and flat tail so rotation reads as direction', () => {
    expect(css).toContain('border-radius: 50% 50% 0 0 / 50% 50% 0 0')
    expect(declarations('.vehicle-rounded-icon__shape')).toContain('width:')
  })

  it('fills the rectangle with the route color inside contrast outlines', () => {
    expect(declarations('.vehicle-rounded-icon__fill')).toContain(
      '--vehicle-icon-color, #3e2426'
    )
    expect(declarations('.vehicle-rounded-icon__shape::after')).toContain(
      'background-color: #111827'
    )
  })

  it('keeps the standard marker backgrounds out of the way', () => {
    expect(declarations('.vehicle-rounded-icon')).toContain(
      'background: transparent'
    )
  })
})
