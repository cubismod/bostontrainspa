import { getRouteBadgeHtml } from '../utils'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'
import Alpine from 'alpinejs'

import {
  createUiStoreState,
  setDynamicZoomSizingSelection,
  setVehicleIconSelection,
  setVehicleIconSizeSelection
} from '../ui-store'
import type { VehicleIconMode } from '../vehicle-icon-mode'
import type { VehicleIconSize } from '../vehicle-icon-size'

const templatePath = resolve(process.cwd(), '../layouts/index.html')
const stylesPath = resolve(process.cwd(), 'src/styles/map.css')

const readTemplate = (): string =>
  readFileSync(templatePath, 'utf8').replace(
    /{{ partial "(app-theme-dialog|app-map-settings)\.html" \. }}/g,
    (_match, name: string) =>
      readFileSync(
        resolve(process.cwd(), `../layouts/partials/${name}.html`),
        'utf8'
      )
  )
const readStyles = (): string => readFileSync(stylesPath, 'utf8')

const alpineRenderer = Alpine as typeof Alpine & {
  initTree(element: HTMLElement): void
  destroyTree(element: HTMLElement): void
  nextTick(): Promise<void>
}

const DIALOG_KEYS = [
  'searchOpen',
  'infoOpen',
  'displayOpen',
  'themeOpen',
  'countsOpen',
  'alertsOpen',
  'resumeTrackingOpen',
  'nearbyOpen'
]

describe('app chrome bindings', () => {
  it.each(['linear-gradient(180deg, #7B388C 0% 100%)', ''])(
    'renders alert route accent classes with Alpine (%s)',
    async (routeHighlight) => {
      const parsed = new DOMParser().parseFromString(
        readTemplate(),
        'text/html'
      )
      const template = parsed.querySelector<HTMLTemplateElement>(
        '#alerts-list template[x-for="alert in $store.ui.alerts.filteredItems"]'
      )!
      const card = document.importNode(
        template.content.querySelector<HTMLElement>('.app-alert-card')!,
        true
      )
      card.setAttribute(
        'x-data',
        JSON.stringify({
          alert: {
            routeHighlight,
            routeBadgesHtml: getRouteBadgeHtml('CR-Worcester'),
            routes: [
              {
                id: 'CR-Worcester',
                label: 'Framingham/Worcester Line',
                color: '#7B388C'
              }
            ],
            header: 'Worcester Line delay',
            updatedAt: ''
          }
        })
      )
      document.body.appendChild(card)
      try {
        alpineRenderer.initTree(card)
        await alpineRenderer.nextTick()
        expect(card.classList.contains('app-alert-card--route')).toBe(
          Boolean(routeHighlight)
        )
        expect(card.className).not.toContain('[object Object]')
        expect(card.querySelector('.route-badge')?.textContent).toBe(
          'Framingham/Worcester Line'
        )
        expect(card.style.getPropertyValue('--app-alert-route-highlight')).toBe(
          routeHighlight
        )
      } finally {
        alpineRenderer.destroyTree(card)
        card.remove()
      }
    }
  )

  it('defines a global x-cloak style in the shared stylesheet', () => {
    expect(readStyles()).toContain('[x-cloak]')
  })

  it('renders every modal as a native dialog', () => {
    const html = readTemplate()

    for (const key of DIALOG_KEYS) {
      expect(html).toContain(`data-dialog-key="${key}"`)
    }
    expect(html.match(/<dialog/g)?.length).toBe(DIALOG_KEYS.length)
    expect(html).not.toContain('modal-backdrop')
    expect(html).not.toContain('is-open')
    expect(html).not.toContain('z-[4000]')
    expect(html).not.toContain('z-[4100]')
  })

  it('gives every dialog an accessible heading', () => {
    const document = new DOMParser().parseFromString(
      readTemplate(),
      'text/html'
    )

    for (const dialog of document.querySelectorAll('dialog')) {
      const titleId = dialog.getAttribute('aria-labelledby')
      const heading = titleId ? document.getElementById(titleId) : null

      expect(heading?.tagName).toBe('H2')
      expect(heading?.textContent?.trim()).toBeTruthy()
      expect(dialog.contains(heading)).toBe(true)
    }
  })

  it('dims via a non-top-layer scrim that extends into the iOS safe area', () => {
    const styles = readStyles()

    expect(styles).toMatch(
      /\.app-modal\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?inset:\s*0;/
    )
    expect(styles).toContain('.app-modal[open]')
    expect(styles).toMatch(
      /\.app-modal::backdrop\s*\{\s*background:\s*transparent/
    )
    expect(styles).toMatch(
      /body:has\(dialog\[open\]\)::before\s*\{[\s\S]*?env\(safe-area-inset-bottom/
    )
    expect(styles).toMatch(
      /body:has\(dialog\[open\]\)::before\s*\{[\s\S]*?pointer-events:\s*none/
    )
    expect(styles).toMatch(
      /body:has\(dialog\[open\]\)::before\s*\{[\s\S]*?50vh/
    )
    expect(styles).toMatch(/html:has\(dialog\[open\]\)/)
    expect(styles).toMatch(/\.app-modal\s*>\s*\[role='document'\]/)
  })

  it('places a reset view control immediately after Search in the header', () => {
    const page = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const header = page.querySelector('.app-header-actions')!
    const search = header.querySelector('#search-button')!
    const reset = header.querySelector<HTMLButtonElement>('#reset-view-button')

    expect(reset).not.toBeNull()
    expect(reset?.getAttribute('aria-label')).toBe('Reset view')
    expect(reset?.getAttribute('title')).toBe('Reset view')
    expect(reset?.getAttribute('type')).toBe('button')
    expect(reset?.classList.contains('app-header-button')).toBe(true)
    expect(reset?.querySelector('.material-symbols-rounded')?.textContent).toBe(
      'home'
    )
    expect(search.nextElementSibling).toBe(reset)
  })

  it('uses the popover API for the More sheet', () => {
    const html = readTemplate()

    expect(html).toContain('id="more-sheet"')
    expect(html).toContain('popovertarget="more-sheet"')
    expect(html).toMatch(/id="more-sheet"[\s\S]*?popover/)
    expect(html).not.toContain('moreOpen')
  })

  it('uses a single safe-area rule instead of standalone overrides', () => {
    const styles = readStyles()

    expect(styles).toContain('env(safe-area-inset-bottom)')
    expect(styles).not.toContain('display-mode: standalone')
    expect(styles).not.toContain('.is-expanded')
    expect(styles).not.toMatch(/min-height: calc\(2\.4rem/)
  })

  it('keeps x-cloak on tracking elements', () => {
    const html = readTemplate()

    expect(html).toMatch(
      /id="tracking-status-text"[\s\S]*x-show="\$store\.ui\.tracking\.statusVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="tracking-speed-text"[\s\S]*x-show="\$store\.ui\.tracking\.speedVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="tracking-stop-btn"[\s\S]*x-show="\$store\.ui\.tracking\.stopVisible"[\s\S]*x-cloak/
    )
    expect(html).toMatch(
      /id="mode-conflict"[\s\S]*x-show="\$store\.ui\.modeConflictText"[\s\S]*x-cloak/
    )
  })

  it('defines theme modal controls', () => {
    const html = readTemplate()

    expect(html).toContain('id="theme-button"')
    expect(html).toContain('id="theme-modal"')
    expect(html).toContain('data-dialog-key="themeOpen"')
    expect(html).toContain('id="theme-custom-color"')
    expect(html).toContain('id="theme-custom-apply"')
    expect(html).toContain('x-for="group in $store.ui.themePresetGroups"')
    expect(html).toContain(':value="preset.key"')
    expect(html).toContain(
      ':checked="$store.ui.appTheme.selectedValue === `preset:${preset.key}`"'
    )
    expect(html).not.toContain('theme-modal-backdrop')
  })

  it('places holiday trains in the primary actions during the campaign', () => {
    const page = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const actions = page.querySelector('.app-bottom-actions')!
    const button = actions.querySelector<HTMLButtonElement>(
      '#holiday-trains-button'
    )

    expect(button).not.toBeNull()
    expect(button?.getAttribute('x-show')).toBe(
      '$store.ui.counts.holidayVehicles.length > 0'
    )
    expect(button?.getAttribute('aria-label')).toBe('Holiday trains')
    expect(button?.getAttribute('title')).toBe('Holiday trains')
    expect(
      button?.querySelector('.app-bottom-label')?.textContent?.trim()
    ).toBe('Holiday trains')
    expect(
      button?.compareDocumentPosition(
        actions.querySelector('#timelapse-button')!
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('places Pride trains in the primary actions only when available', () => {
    const page = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const actions = page.querySelector('.app-bottom-actions')!
    const button = actions.querySelector<HTMLButtonElement>(
      '#pride-trains-button'
    )

    expect(button).not.toBeNull()
    expect(button?.getAttribute('x-show')).toBe(
      '$store.ui.counts.prideVehicles.length > 0'
    )
    expect(button?.getAttribute('aria-label')).toBe('Pride trains')
    expect(button?.getAttribute('title')).toBe('Pride trains')
    expect(
      button?.querySelector('.app-bottom-label')?.textContent?.trim()
    ).toBe('Pride trains')
    expect(
      button?.compareDocumentPosition(
        actions.querySelector('#timelapse-button')!
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('puts Timelapse in the primary actions and Alerts in the More sheet', () => {
    const html = readTemplate()
    const page = new DOMParser().parseFromString(html, 'text/html')
    const actions = page.querySelector('.app-bottom-actions')!
    const sheet = page.querySelector('#more-sheet')!
    const timelapse =
      actions.querySelector<HTMLAnchorElement>('#timelapse-button')
    const alerts = sheet.querySelector<HTMLButtonElement>('#alerts-button')

    expect(actions.querySelector(':scope > #alerts-button')).toBeNull()
    expect(actions.querySelector(':scope > #timelapse-button')).not.toBeNull()
    expect(alerts?.closest('#more-sheet')).toBe(sheet)
    expect(sheet.querySelector('#timelapse-button')).toBeNull()
    expect(html).not.toContain('timelapse_enabled')

    expect(timelapse?.getAttribute('href')).toBe('/timelapse/')
    expect(timelapse?.getAttribute('aria-label')).toBe('Timelapse')
    expect(timelapse?.getAttribute('title')).toBe('Vehicle timelapse')
    expect(
      timelapse?.querySelector('.material-symbols-rounded')?.textContent?.trim()
    ).toBe('history')
    expect(
      timelapse?.querySelector('.app-bottom-label')?.textContent?.trim()
    ).toBe('Timelapse')
    expect(
      timelapse?.compareDocumentPosition(actions.querySelector('#more-button')!)
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

    expect(alerts).not.toBeNull()
    expect(alerts?.classList.contains('app-more-row')).toBe(true)
    expect(alerts?.getAttribute('aria-label')).toBe('Alerts')
    expect(alerts?.getAttribute('title')).toBe('Service alerts')
    expect(
      alerts?.querySelector('.app-bottom-label')?.textContent?.trim()
    ).toBe('Alerts')
    expect(
      alerts?.querySelector('.app-theme-badge')?.getAttribute('x-show')
    ).toBe('$store.ui.alerts.items.length > 0')
    expect(
      alerts?.querySelector('.app-theme-badge')?.getAttribute('x-text')
    ).toBe('$store.ui.alerts.items.length')
  })

  it('keeps primary actions labeled with a More sheet for secondaries', () => {
    const html = readTemplate()

    expect(html).toContain('id="follow-location"')
    expect(html).toContain('id="nearby-button"')
    expect(html).toContain('id="timelapse-button"')
    expect(html).toContain('id="alerts-button"')
    expect(html).toContain('id="more-button"')
    expect(html).toContain('id="more-sheet"')
    expect(html).toContain('app-bottom-label')
    expect(html).toContain('id="counts-button"')
    expect(html).toContain('id="theme-button"')
    expect(html).toContain('id="info-button"')
    expect(html).toContain('id="display-button"')
    expect(html).toContain('id="stats-button"')
    expect(html).toContain('id="toggle-random-tracking"')
  })

  it('defines display modal controls', () => {
    const html = readTemplate()

    expect(html).toContain('id="display-button"')
    expect(html).toContain('id="display-modal"')
    expect(html).toContain('data-dialog-key="displayOpen"')
    expect(html).toContain('id="display-modal-close"')
    expect(html).toContain('id="toggle-map-style"')
    expect(html).toContain('class="app-map-styles app-vehicle-icon-styles"')
    expect(html).toContain('id="use-vehicle-icons"')
    expect(html).toContain('id="use-direction-arrows"')
    expect(html).toContain('id="use-rounded-rectangles"')
    expect(html).toContain('$store.ui.vehicleIconMode')
    expect(html).not.toContain('id="toggle-vehicle-icons"')
    expect(html).not.toContain('$store.ui.vehicleIconToggleText')
    expect(html).toContain('class="app-map-styles app-vehicle-size-styles"')
    expect(html).toContain('id="use-small-vehicles"')
    expect(html).toContain('id="use-medium-vehicles"')
    expect(html).toContain('id="use-large-vehicles"')
    expect(html).toContain('$store.ui.vehicleIconSize')
    expect(html).toContain('id="toggle-vehicle-zoom-sizing"')
    expect(html).toContain('id="vehicle-zoom-sizing-label"')
    expect(html).toContain('$store.ui.dynamicZoomSizing')
    expect(html).not.toContain('Appearance and behavior')
    expect(html).not.toContain('Choose between standard icons')
    expect(html).not.toContain('Switch between the base map')
    expect(html).not.toContain('vehicle-icons-setting-description')
    expect(html).toContain('id="use-openstreetmap"')
    expect(html).toContain('id="use-hybrid"')
    expect(html).toContain('id="use-outdoor"')
    expect(html).toContain('id="toggle-a11y-mode"')
    expect(html).toContain('id="toggle-a11y-reduce-motion"')
    expect(html).toContain('id="toggle-a11y-high-contrast"')
    expect(html).toContain('id="toggle-a11y-larger-text"')
    expect(html).toContain('id="toggle-a11y-strong-focus"')
    expect(html).toContain('id="toggle-a11y-reduce-transparency"')
    expect(html).not.toContain('display-modal-backdrop')
  })

  for (const [mode, expected] of [
    ['vehicle', ['true', 'false', 'false']],
    ['triangle', ['false', 'true', 'false']],
    ['rounded', ['false', 'false', 'true']]
  ] as Array<[VehicleIconMode, string[]]>) {
    it(`marks only the ${mode} icon tile as selected`, async () => {
      const parsed = new DOMParser().parseFromString(
        readTemplate(),
        'text/html'
      )
      const root = document.createElement('div')
      root.setAttribute('x-data', '')
      root.append(
        document.importNode(
          parsed.querySelector('.app-vehicle-icon-styles')!,
          true
        )
      )
      const state = createUiStoreState()
      setVehicleIconSelection(state, mode)
      Alpine.store('ui', state)
      document.body.append(root)

      try {
        Alpine.initTree(root)
        await Alpine.nextTick()

        expect(
          [...root.querySelectorAll('button')].map((button) =>
            button.getAttribute('aria-pressed')
          )
        ).toEqual(expected)
      } finally {
        Alpine.destroyTree(root)
        root.remove()
      }
    })
  }

  for (const [size, expected] of [
    ['small', ['true', 'false', 'false']],
    ['medium', ['false', 'true', 'false']],
    ['large', ['false', 'false', 'true']]
  ] as Array<[VehicleIconSize, string[]]>) {
    it(`marks only the ${size} vehicle size tile as selected`, async () => {
      const parsed = new DOMParser().parseFromString(
        readTemplate(),
        'text/html'
      )
      const root = document.createElement('div')
      root.setAttribute('x-data', '')
      root.append(
        document.importNode(
          parsed.querySelector('.app-vehicle-size-styles')!,
          true
        )
      )
      const state = createUiStoreState()
      setVehicleIconSizeSelection(state, size)
      Alpine.store('ui', state)
      document.body.append(root)

      try {
        Alpine.initTree(root)
        await Alpine.nextTick()

        expect(
          [...root.querySelectorAll('button')].map((button) =>
            button.getAttribute('aria-pressed')
          )
        ).toEqual(expected)
      } finally {
        Alpine.destroyTree(root)
        root.remove()
      }
    })
  }

  it('defaults dynamic zoom sizing to off and toggles its Alpine control', async () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(
      document.importNode(
        parsed.querySelector('#vehicle-zoom-sizing-label')!.parentElement!
          .parentElement!,
        true
      )
    )
    const state = createUiStoreState()
    Alpine.store('ui', state)
    document.body.append(root)

    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      const button = root.querySelector<HTMLButtonElement>(
        '#toggle-vehicle-zoom-sizing'
      )!
      expect(button.getAttribute('aria-pressed')).toBe('false')
      expect(button.textContent?.trim()).toBe('Off')

      setDynamicZoomSizingSelection(Alpine.store<typeof state>('ui'), true)
      await Alpine.nextTick()
      expect(button.getAttribute('aria-pressed')).toBe('true')
      expect(button.textContent?.trim()).toBe('On')

      setDynamicZoomSizingSelection(Alpine.store<typeof state>('ui'), false)
      await Alpine.nextTick()
      expect(button.getAttribute('aria-pressed')).toBe('false')
      expect(button.textContent?.trim()).toBe('Off')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('uses the map style heading for every Display section and keeps the size section header-only', () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const headings = [...parsed.querySelectorAll('#display-modal-details h3')]
    const titles = headings.map((heading) => heading.textContent?.trim())

    expect(titles).toContain('Map style')
    expect(titles).toContain('Vehicle icons')
    expect(titles).toContain('Vehicle size')
    for (const heading of headings) {
      expect(heading.classList.contains('app-modal-section-title')).toBe(true)
    }

    const sizeHeading = headings.find(
      (heading) => heading.textContent?.trim() === 'Vehicle size'
    )
    expect(
      sizeHeading?.nextElementSibling?.classList.contains(
        'app-vehicle-size-styles'
      )
    ).toBe(true)
  })

  it('places shutdowns at the top of the alerts list', () => {
    const document = new DOMParser().parseFromString(
      readTemplate(),
      'text/html'
    )
    const list = document.getElementById('alerts-list')!
    const disclosure = list.querySelector<HTMLTemplateElement>(
      'template[x-if="$store.ui.banner.shutdowns.length > 0"]'
    )

    expect(disclosure).not.toBeNull()
    expect(disclosure?.content.textContent).toContain('Shutdowns')
    expect(
      disclosure?.compareDocumentPosition(
        list.querySelector('.app-alerts-filter')!
      )
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('renders shutdowns expanded by default and removes them when empty', async () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(
      document.importNode(parsed.getElementById('alerts-list')!, true)
    )
    const state = createUiStoreState()
    state.banner.shutdowns = [
      {
        id: 'green-line-nov7',
        message: 'Green Line service change Nov 7-15.',
        start: '2026-11-07T00:00:00-05:00',
        end: '2026-11-16T03:00:00-05:00',
        link: 'https://www.mbta.com/planned-work'
      }
    ]
    Alpine.store('ui', state)
    const liveState = Alpine.store<typeof state>('ui')
    document.body.append(root)

    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      const disclosure =
        root.querySelector<HTMLDetailsElement>('.app-shutdowns')
      expect(disclosure).not.toBeNull()
      expect(disclosure?.open).toBe(true)
      expect(disclosure?.textContent).toContain(
        'Green Line service change Nov 7-15.'
      )
      expect(
        disclosure?.querySelector('.app-shutdowns-link')?.getAttribute('href')
      ).toBe('https://www.mbta.com/planned-work')
      expect(
        disclosure
          ?.querySelector('.app-shutdowns-item')
          ?.classList.contains('app-alert-card')
      ).toBe(true)
      expect(
        disclosure?.querySelector('.app-shutdowns-item .app-alert-heading')
      ).not.toBeNull()

      disclosure?.querySelector('summary')?.click()
      expect(disclosure?.open).toBe(false)
      disclosure?.querySelector('summary')?.click()
      expect(disclosure?.open).toBe(true)

      liveState.banner.shutdowns = []
      await Alpine.nextTick()
      expect(root.querySelector('.app-shutdowns')).toBeNull()
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('groups shutdowns under line headings with notices stacked inside each group', async () => {
    const parsed = new DOMParser().parseFromString(readTemplate(), 'text/html')
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(
      document.importNode(parsed.getElementById('alerts-list')!, true)
    )
    const state = createUiStoreState()
    state.banner.shutdowns = [
      {
        id: 'franklin-nov6',
        message: 'Franklin/Foxboro Line: Shuttle buses Nov 6.',
        start: '2026-11-06T00:00:00-05:00',
        end: '2026-11-07T03:00:00-05:00'
      },
      {
        id: 'green-nov7',
        message: 'Green Line: All branches suspended Nov 7-15.',
        start: '2026-11-07T00:00:00-05:00',
        end: '2026-11-16T03:00:00-05:00'
      },
      {
        id: 'franklin-nov9',
        message: 'Franklin/Foxboro Line: Shuttle buses Nov 9.',
        start: '2026-11-09T00:00:00-05:00',
        end: '2026-11-10T03:00:00-05:00'
      }
    ]
    Alpine.store('ui', state)
    document.body.append(root)

    try {
      Alpine.initTree(root)
      await Alpine.nextTick()

      const groups = [
        ...root.querySelectorAll<HTMLElement>('.app-shutdowns-group')
      ]
      expect(
        groups.map((group) =>
          group.querySelector('.app-shutdowns-line')?.textContent?.trim()
        )
      ).toEqual(['Franklin/Foxboro Line', 'Green Line'])
      expect(groups[0].querySelectorAll('.app-shutdowns-item')).toHaveLength(2)
      expect(
        [...groups[0].querySelectorAll('.app-alert-heading')].map((heading) =>
          heading.textContent?.trim()
        )
      ).toEqual(['Shuttle buses Nov 6.', 'Shuttle buses Nov 9.'])
      expect(groups[1].textContent).not.toContain('Green Line:')
    } finally {
      Alpine.destroyTree(root)
      root.remove()
    }
  })

  it('lays shutdown groups out in a responsive grid that stacks on narrow screens', () => {
    const styles = readStyles()
    const listRule = styles.match(/\.app-shutdowns-list\s*\{([^}]*)\}/)?.[1]

    expect(listRule).toContain('grid-template-columns: repeat(auto-fit')
    expect(listRule).toContain('minmax(min(100%, 18rem), 1fr)')
    expect(styles).toMatch(/\.app-shutdowns-line\s*\{/)
    expect(styles).toMatch(/\.app-shutdowns-notices\s*\{/)
  })

  it('defines alert sorting controls', () => {
    const html = readTemplate()

    expect(html).toContain('id="alerts-sort"')
    expect(html).toContain(':value="$store.ui.alerts.sortBy"')
    expect(html).toContain(
      '@change="$store.ui.alerts.setSortBy($event.target.value)"'
    )
    expect(html).toContain('<option value="severity">Severity</option>')
    expect(html).toContain('<option value="time">Recently updated</option>')
    expect(html).toContain('id="alerts-sort-direction"')
    expect(html).toContain('$store.ui.alerts.toggleSortDirection()')
    expect(html).toContain('$store.ui.alerts.sortLabel')
    expect(readStyles()).toContain('.app-alerts-sort-direction')
  })

  it('uses the selected accent theme throughout the shutdown section', () => {
    const styles = readStyles()
    const summaryRule = styles.match(
      /\.app-shutdowns-summary\s*\{([^}]*)\}/
    )?.[1]
    const itemAccentRule = styles.match(
      /\.app-shutdowns-item::before\s*\{([^}]*)\}/
    )?.[1]
    const linkRule = styles.match(/\.app-shutdowns-link\s*\{([^}]*)\}/)?.[1]

    expect(summaryRule).toMatch(/var\(--app-theme-rgb\)/)
    expect(itemAccentRule).toContain('var(--app-theme-accent-surface)')
    expect(linkRule).toContain('var(--app-theme-color)')
  })

  it('lets every dialog use nearly the full viewport height on roomy screens', () => {
    const styles = readStyles()
    const roomyRule = styles.match(
      /@media\s*\(min-width:\s*480px\)\s*\{\s*\.app-modal\s*>\s*\[role='document'\]\s*\{([^}]*)\}/
    )?.[1]

    expect(roomyRule).toMatch(/max-height:\s*min\(92dvh,\s*100%\)/)
    expect(styles).not.toMatch(
      /@media\s*\(min-width:\s*768px\)\s*\{\s*#alerts-modal\s*>/
    )
  })
})
