import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initSearch } from '../search'
import { initDialogs } from '../dialogs'
import { getUiStoreState } from '../ui-store'
import { toAlertView } from '../dashboard-modals'

function setup() {
  const parsed = new DOMParser().parseFromString(
    readFileSync(resolve(process.cwd(), '../layouts/index.html'), 'utf8'),
    'text/html'
  )
  document.body.append(
    document.importNode(parsed.getElementById('search-button')!, true),
    document.importNode(parsed.getElementById('search-modal')!, true)
  )
  initDialogs()
  const showStop = vi.fn(() => true)
  const showVehicle = vi.fn()
  const showAlert = vi.fn()
  let stopsChanged = () => {}
  const stops = [
    {
      id: 'place-north',
      attributes: { name: 'North Station', latitude: 42.36, longitude: -71.06 },
      routes: ['CR-Lowell', 'CR-Haverhill', 'CR-Newburyport']
    }
  ]
  const options = {
    getLocation: () => null,
    getVehicles: () => [
      {
        id: '1707',
        geometry: { type: 'Point' as const, coordinates: [-71.06, 42.36] },
        properties: {
          route: 'CR-Lowell',
          headsign: 'Lowell',
          stop: 'North Station',
          status: 'STOPPED_AT'
        }
      }
    ],
    getStops: () => stops,
    getAlerts: () => [
      toAlertView({
        id: 'lowell-alert',
        attributes: {
          header: 'Lowell delays',
          informed_entity: [{ route: 'CR-Lowell' }]
        }
      })
    ],
    requestStops: vi.fn(),
    onStopsChanged: (listener: () => void) => {
      stopsChanged = listener
    },
    showStop,
    showVehicle,
    showAlert
  }
  initSearch(options)
  const input = document.getElementById('search-input') as HTMLInputElement
  const dialog = document.getElementById('search-modal') as HTMLDialogElement
  const search = (query: string) => {
    input.value = query
    input.dispatchEvent(new Event('input'))
  }
  document.getElementById('search-button')!.click()
  return {
    showStop,
    showVehicle,
    showAlert,
    input,
    dialog,
    search,
    stops,
    changed: () => stopsChanged(),
    options
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('search interactions', () => {
  it('keeps station titles on one line and wraps long alert titles', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/styles/map.css'),
      'utf8'
    )
    const titleRules =
      styles.match(/^\.search-result-select\s*\{[^}]*\}/gm)?.join('\n') ?? ''
    const alertTitleRules =
      styles
        .match(
          /#search-modal \.search-group\[data-search-kind='alert'\] \.search-result-select\s*\{[^}]*\}/g
        )
        ?.join('\n') ?? ''
    expect(titleRules).toContain('white-space: nowrap')
    expect(titleRules).not.toContain('overflow-wrap: anywhere')
    expect(alertTitleRules).toContain('white-space: normal')
    expect(alertTitleRules).toContain('overflow-wrap: anywhere')
    expect(alertTitleRules).toContain('max-width: 100%')
  })
  it('uses the shared dialog store and close handler', () => {
    const { dialog, options } = setup()
    expect(dialog.open).toBe(true)
    expect(getUiStoreState().modals.searchOpen).toBe(true)
    expect(options.requestStops).toHaveBeenCalledOnce()
    document.getElementById('search-modal-close')!.click()
    expect(dialog.open).toBe(false)
    expect(getUiStoreState().modals.searchOpen).toBe(false)
  })
  it('expands route details without selecting a result or closing search', () => {
    const { search, showStop, dialog } = setup()
    search('north')
    const disclosure = document.querySelector<HTMLDetailsElement>(
      '.search-result .route-badge-disclosure'
    )!
    expect(disclosure.closest('button')).toBeNull()
    disclosure.querySelector('summary')!.click()
    expect(disclosure.open).toBe(true)
    expect(showStop).not.toHaveBeenCalled()
    expect(dialog.open).toBe(true)
    disclosure
      .closest('.search-result')!
      .querySelector<HTMLButtonElement>('.search-result-select')!
      .click()
    expect(showStop).toHaveBeenCalledWith('place-north')
    expect(dialog.open).toBe(false)
  })
  it('keeps search open if a stop is no longer available', () => {
    const { search, showStop, dialog } = setup()
    showStop.mockReturnValue(false)
    search('north')
    document
      .querySelector<HTMLButtonElement>(
        '[data-search-kind="stop"] .search-result-select'
      )!
      .click()
    expect(dialog.open).toBe(true)
  })
  it('selects the exact vehicle and preserves its stop details', () => {
    const { search, showVehicle, dialog } = setup()
    search('1707')
    expect(
      document.querySelector(
        '[data-search-kind="vehicle"] .search-result-select'
      )?.textContent
    ).toBe('to Lowell')
    expect(document.querySelector('.search-vehicle-stop')?.textContent).toBe(
      'Stopped at North Station'
    )
    document.querySelector<HTMLButtonElement>('.search-result-select')!.click()
    expect(showVehicle).toHaveBeenCalledWith('1707')
    expect(dialog.open).toBe(false)
  })
  it('passes the selected alert ID to the alert action', () => {
    const { search, showAlert, dialog } = setup()
    search('delays')
    document.querySelector<HTMLButtonElement>('.search-result-select')!.click()
    expect(showAlert).toHaveBeenCalledWith('lowell-alert')
    expect(dialog.open).toBe(false)
  })
  it('refreshes stop results when a request completes and honors collapsed sections', () => {
    const { search, stops, changed, input, showVehicle } = setup()
    search('lowell')
    const group = document.querySelector<HTMLDetailsElement>('.search-group')!
    group.open = false
    group.dispatchEvent(new Event('toggle'))
    stops.push({
      id: 'place-lowell',
      attributes: { name: 'Lowell', latitude: 42.6, longitude: -71.3 },
      routes: ['CR-Lowell']
    })
    changed()
    expect(document.getElementById('search-results')!.textContent).toContain(
      'Lowell'
    )
    expect(
      document.querySelector<HTMLDetailsElement>('.search-group')!.open
    ).toBe(false)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(showVehicle).not.toHaveBeenCalled()
  })
})
