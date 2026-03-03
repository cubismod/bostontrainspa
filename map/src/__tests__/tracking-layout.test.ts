import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const templatePath = resolve(process.cwd(), '../layouts/index.html')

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
})
