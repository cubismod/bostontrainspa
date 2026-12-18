import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import Alpine from 'alpinejs'

import { createNearbyView } from '../nearby-view'
import { getRouteBadgeHtml } from '../utils'
import { getVehicleTypeIcon } from '../route-classification'
import { createUiStoreState, getUiStoreState } from '../ui-store'

describe('nearby live clock', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('formats the vehicle feed update time for nearby details', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-08T15:00:00Z'))
    const view = createNearbyView(document.createElement('main'), () => [
      {
        id: 'R-123',
        geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
        properties: {
          route: 'Red',
          update_time: '2026-11-08T14:58:00Z'
        }
      }
    ])

    view.start({ lat: 42.36, lng: -71.06 })
    view.stop()

    expect(getUiStoreState().nearbyVehicles[0].updatedAt).toBe('2 minutes ago')
    expect(getUiStoreState().nearbyVehicles[0].routeBadgeHtml).toBe(
      getRouteBadgeHtml('Red')
    )
    expect(getUiStoreState().nearbyVehicles[0].vehicleTypeIcon).toBe(
      'directions_subway'
    )
    expect(getUiStoreState().nearbyVehicles[0].headsignText).toBe('')
  })

  it('expands frequent-bus rows and keeps map tracking in the details action', async () => {
    const viewRoot = document.createElement('main')
    document.body.append(viewRoot)
    const view = createNearbyView(
      viewRoot,
      () =>
        ['39', 'SL1', 'Red'].map((route) => ({
          id: route,
          geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
          properties: { route, headsign: 'Destination' }
        })),
      undefined,
      (feature) => feature.properties.route !== '39'
    )
    view.start({ lat: 42.36, lng: -71.06 })
    view.stop()

    const parsed = new DOMParser().parseFromString(
      readFileSync('../layouts/partials/nearby-list.html', 'utf8'),
      'text/html'
    )
    const list = document.importNode(
      parsed.getElementById('nearby-list')!,
      true
    )
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(list)
    document.body.append(root)
    Alpine.store('ui', getUiStoreState())
    Alpine.initTree(root)
    await Alpine.nextTick()
    await new Promise((resolve) => setTimeout(resolve, 10))

    const select = vi.fn()
    root.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('[data-vehicle-id]')) select()
    })
    for (const vehicle of getUiStoreState().nearbyVehicles) {
      const item = root.querySelector<HTMLElement>(
        `[data-vehicle-key="${vehicle.id}"]`
      )!
      const row = item.querySelector<HTMLElement>('summary.nearby-row')!
      expect(row.querySelector('.route-badge')?.textContent).toBe(vehicle.route)
      expect(row.querySelector('.app-nearby-headsign')?.textContent).toBe(
        'to Destination'
      )
      expect(row.getAttribute('aria-label')).toContain('to Destination')
      expect(row.querySelector('.popup-vehicle-type')?.textContent).toBe(
        getVehicleTypeIcon(vehicle.route)
      )
      expect(row.hasAttribute('data-vehicle-id')).toBe(false)
      row.click()
      expect((item as HTMLDetailsElement).open).toBe(true)
      const track = item.querySelector<HTMLButtonElement>(
        'button[data-vehicle-id]'
      )
      if (vehicle.route === '39') {
        expect(track).toBeNull()
        expect(select).not.toHaveBeenCalled()
      } else {
        expect(track?.dataset.vehicleId).toBe(vehicle.id)
        track!.click()
        expect(select).toHaveBeenCalled()
      }
    }
    Alpine.destroyTree(root)
    viewRoot.remove()
  })

  it('shows Boston time immediately, ticks without vehicle data and stops with the view', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-11T16:00:59Z'))
    document.body.innerHTML = '<main><time data-nearby-clock></time></main>'
    const root = document.querySelector('main')!
    const clock = root.querySelector('time')!
    const view = createNearbyView(root, () => [])
    view.start({ lat: 42.36, lng: -71.06 })
    expect(clock.textContent).toBe('12:00 PM EDT')
    expect(clock.dateTime).toBe('2026-10-11T16:00:59.000Z')
    vi.advanceTimersByTime(1000)
    expect(clock.textContent).toBe('12:01 PM EDT')
    view.stop()
    vi.advanceTimersByTime(60000)
    expect(clock.textContent).toBe('12:01 PM EDT')
    view.start({ lat: 42.36, lng: -71.06 })
    expect(clock.textContent).toBe('12:02 PM EDT')
    view.stop()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('nearby row disclosure', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  async function renderRows(vehicles: Array<Record<string, unknown>>) {
    const parsed = new DOMParser().parseFromString(
      readFileSync('../layouts/partials/nearby-list.html', 'utf8'),
      'text/html'
    )
    const list = document.importNode(
      parsed.getElementById('nearby-list')!,
      true
    )
    const root = document.createElement('div')
    root.setAttribute('x-data', '')
    root.append(list)
    document.body.append(root)
    const state = createUiStoreState()
    Alpine.store('ui', state)
    state.nearbyVehicles = vehicles as never
    Alpine.initTree(root)
    await Alpine.nextTick()
    await new Promise((resolve) => setTimeout(resolve, 10))
    return root
  }

  const base = {
    routeBadgeHtml: getRouteBadgeHtml('Red'),
    vehicleTypeIcon: 'directions_subway',
    headsign: 'Alewife',
    headsignText: 'to Alewife',
    stop: 'Park Street',
    stopEta: '',
    stopPrefix: 'Next stop is',
    lastStop: '',
    lat: 42.36,
    lng: -71.06,
    distance: 0.4,
    speed: 12,
    status: 'IN_TRANSIT_TO'
  }

  it('marks platform labels for centered placement in the wide status column', async () => {
    const root = await renderRows([
      {
        ...base,
        id: 'R-123',
        route: 'Red',
        canTrackOnMap: true,
        platformCode: '1'
      }
    ])
    const platform = root.querySelector('.app-nearby-platform')
    expect(platform?.textContent).toBe('Platform 1')
    const status = root.querySelector('.app-nearby-status')!
    expect(status.children[0].classList.contains('app-nearby-stop-name')).toBe(
      true
    )
    expect(status.children[1].classList.contains('app-nearby-platform')).toBe(
      true
    )
    Alpine.destroyTree(root)
  })

  it('expands vehicle details from the whole row without an info icon', async () => {
    const root = await renderRows([
      {
        ...base,
        id: 'R-123',
        route: 'Red',
        canTrackOnMap: true,
        stopId: 'place-pktrm',
        platformName: 'Track 1',
        updatedAt: '2 minutes ago'
      }
    ])
    const item = root.querySelector<HTMLDetailsElement>('.nearby-item')!
    const summary = item.querySelector<HTMLElement>('summary.nearby-row')!
    expect(item.open).toBe(false)
    expect(
      [...summary.querySelectorAll('.material-symbols-rounded')].some(
        (icon) => icon.textContent?.trim() === 'info'
      )
    ).toBe(false)
    expect(summary.textContent).not.toContain('Vehicle details')
    expect(summary.hasAttribute('data-vehicle-id')).toBe(false)
    summary.click()
    expect(item.open).toBe(true)
    const text = item.querySelector('.nearby-details-body')!.textContent
    expect(text).toContain('Vehicle ID')
    expect(text).toContain('R-123')
    expect(text).toContain('Stop ID')
    expect(text).toContain('place-pktrm')
    expect(text).toContain('Platform name')
    expect(text).toContain('Track 1')
    expect(text).toContain('Updated')
    expect(text).toContain('2 minutes ago')
    expect(item.querySelector('button[data-vehicle-id]')).not.toBeNull()
    Alpine.destroyTree(root)
  })

  it('omits stop and platform rows when the feed does not supply them', async () => {
    const root = await renderRows([
      { ...base, id: 'G-7', route: 'Green', canTrackOnMap: true }
    ])
    const body = root.querySelector('.nearby-details-body')!
    const rows = [...body.querySelectorAll('dt')].map((dt) => dt.textContent)
    expect(rows).toEqual(['Vehicle ID'])
    expect(body.textContent).toContain('G-7')
    Alpine.destroyTree(root)
  })
})
