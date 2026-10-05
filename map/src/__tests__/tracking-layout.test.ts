import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const templatePath = resolve(process.cwd(), '../layouts/index.html')
const stylesheetPath = resolve(process.cwd(), 'src/styles/map.css')

describe('tracking bottom bar layout', () => {
  it('renders status and speed as their own rounded rectangles', () => {
    const html = readFileSync(templatePath, 'utf8')

    const trackingContainer = html.match(
      /id="tracking-status"[\s\S]*?class="([^"]+)"/
    )
    const statusBadge = html.match(
      /id="tracking-status-text"[\s\S]*?class="([^"]+)"/
    )
    const speedBadge = html.match(
      /id="tracking-speed-text"[\s\S]*?class="([^"]+)"/
    )

    expect(trackingContainer?.[1]).not.toContain('rounded-full')
    expect(statusBadge?.[1]).toContain('rounded-md')
    expect(speedBadge?.[1]).toContain('rounded-md')
  })

  it('exposes the More actions in the dock on tablet and desktop widths', () => {
    const css = readFileSync(stylesheetPath, 'utf8')
    const desktopRules = css.match(
      /@media \(min-width: 768px\) \{([\s\S]*?)\n\}/
    )?.[1]

    expect(desktopRules).toBeDefined()
    expect(desktopRules).toContain('#more-button')
    expect(desktopRules).toContain('display: none')
    expect(desktopRules).toContain('#more-sheet')
    expect(desktopRules).toContain('display: contents !important')
    expect(desktopRules).toContain('.app-more-row')
  })
})
