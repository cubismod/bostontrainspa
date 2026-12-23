import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const templatePath = resolve(
  process.cwd(),
  '../layouts/_default/timelapse.html'
)
const stylesheetPath = resolve(process.cwd(), 'src/styles/timelapse.css')

function mobileTransportRule(): string {
  const css = readFileSync(stylesheetPath, 'utf8')
  const blocks = [
    ...css.matchAll(/@media \(max-width: 38rem\) \{([\s\S]*?)\n\}/g)
  ].map((match) => match[1])
  const block = blocks.find((body) => body.includes('.timelapse-transport'))
  expect(block).toBeDefined()
  return block!
}

describe('timelapse mobile transport layout', () => {
  it('places all six playback controls before the frame in the markup', () => {
    const html = readFileSync(templatePath, 'utf8')
    const transport = html.match(
      /<div class="timelapse-transport">([\s\S]*?)<\/div>\s*<label/
    )?.[1]
    expect(transport).toBeDefined()

    const controls = [
      'id="timelapse-previous"',
      'id="timelapse-play"',
      'id="timelapse-next"',
      'id="timelapse-speed"',
      'id="timelapse-cinematic"',
      'id="timelapse-jump"'
    ]
    const indices = controls.map((hook) => transport!.indexOf(hook))
    expect(indices.every((index) => index >= 0)).toBe(true)
    expect(indices).toEqual([...indices].sort((a, b) => a - b))
    expect(transport!.indexOf('class="timelapse-frame"')).toBeGreaterThan(
      Math.max(...indices)
    )
  })

  it('keeps the jump control on the same row as the other controls on mobile', () => {
    const block = mobileTransportRule()
    const rule = block.match(/\.timelapse-transport \{([\s\S]*?)\n  \}/)?.[1]
    expect(rule).toBeDefined()

    const columns = rule!.match(/grid-template-columns:\s*([^;]+);/)?.[1]
    expect(columns).toBeDefined()
    const expanded = columns!
      .replace(/\s+/g, ' ')
      .replace(
        /repeat\((\d+),\s*(minmax\([^)]*\)|\S+?)\)/g,
        (_, count: string, track: string) =>
          Array.from({ length: Number(count) }, () => track).join(' ')
      )
    // Three icon tracks, the speed track, and two icon tracks: six controls in one row.
    expect(expanded.match(/minmax\(/g)?.length).toBe(6)
    expect(block).not.toMatch(/\.timelapse-jump\s*\{/)
    expect(block).toMatch(/\.timelapse-frame\s*\{[^}]*grid-column:\s*1 \/ -1;/)
  })
})
