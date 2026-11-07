import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const templatePath = resolve(process.cwd(), '../layouts/index.html')
const stylesheetPath = resolve(process.cwd(), 'src/styles/map.css')

describe('tracking bottom bar layout', () => {
  it('renders status and speed as compact metadata', () => {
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
    expect(statusBadge?.[1]).toContain('app-tracking-meta')
    expect(statusBadge?.[1]).not.toContain('border')
    expect(speedBadge?.[1]).toContain('app-tracking-meta')
    expect(speedBadge?.[1]).not.toContain('border')
  })

  it('keeps secondary actions in a floating popover on desktop', () => {
    const css = readFileSync(stylesheetPath, 'utf8')
    const desktopRules = css.match(
      /@media \(min-width: 768px\) \{([\s\S]*?)\n\}/
    )?.[1]

    expect(desktopRules).toBeDefined()
    expect(desktopRules).toContain('.app-bottom-menu')
    expect(desktopRules).toContain('margin-inline: auto')
    expect(desktopRules).toContain('.app-more-sheet')
    expect(desktopRules).toContain('--leaflet-bottom-offset')
    expect(css).not.toMatch(/#more-button\s*\{\s*display: none/)
  })

  it('shows active alerts in the desktop sidebar with a full-list link', () => {
    const html = readFileSync(templatePath, 'utf8')
    const sidebarAlerts = html.match(
      /<section\s+[^>]*class="app-sidebar-alerts"[^>]*>[\s\S]*?<\/section>/
    )?.[0]

    expect(sidebarAlerts).toBeDefined()
    expect(sidebarAlerts || '').toContain('Service alerts')
    expect(sidebarAlerts || '').toContain('$store.ui.alerts.filteredItems')
    expect(sidebarAlerts || '').toContain('href="/alerts/"')
  })
})
