import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import Alpine from 'alpinejs'

import { createNearbyView } from '../nearby-view'
import { createUiStoreState, getUiStoreState } from '../ui-store'

describe('nearby live clock', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('renders frequent buses without map selection while keeping Silver Line selectable', async () => {
    const root = document.createElement('main')
    document.body.append(root)
    const view = createNearbyView(
      root,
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
    const template = parsed.querySelector('template')!
    const vehicles = getUiStoreState().nearbyVehicles
    const select = vi.fn()
    root.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('[data-vehicle-id]')) select()
    })
    for (const vehicle of vehicles) {
      const row = document.importNode(
        template.content.querySelector('button')!,
        true
      )
      row.setAttribute('x-data', JSON.stringify({ v: vehicle }))
      root.append(row)
      try {
        Alpine.initTree(row)
        await Alpine.nextTick()
        const isBus = vehicle.route === '39'
        expect(row.disabled).toBe(isBus)
        expect(row.dataset.vehicleId).toBe(isBus ? undefined : vehicle.id)
        if (isBus) {
          expect(row.getAttribute('aria-label')).toContain(
            'unavailable on the map'
          )
          row.click()
          expect(select).not.toHaveBeenCalled()
        } else {
          row.click()
          expect(select).toHaveBeenCalled()
        }
      } finally {
        Alpine.destroyTree(row)
        row.remove()
      }
    }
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

describe('nearby additional info disclosure', () => {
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
    markerColor: '#da291c',
    headsign: 'Alewife',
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

  it('renders a collapsed disclosure with vehicle ID, stop ID and platform name', async () => {
    const root = await renderRows([
      {
        ...base,
        id: 'R-123',
        route: 'Red',
        canTrackOnMap: true,
        stopId: 'place-pktrm',
        platformName: 'Track 1'
      }
    ])
    const details = root.querySelector<HTMLDetailsElement>('.nearby-details')!
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')?.textContent).toContain(
      'Vehicle details'
    )
    const text = details.querySelector('.nearby-details-body')!.textContent
    expect(text).toContain('Vehicle ID')
    expect(text).toContain('R-123')
    expect(text).toContain('Stop ID')
    expect(text).toContain('place-pktrm')
    expect(text).toContain('Platform name')
    expect(text).toContain('Track 1')
    const item = root.querySelector<HTMLElement>('[data-vehicle-key]')!
    expect(item.querySelector('button.nearby-row')).not.toBeNull()
    expect(item.contains(details)).toBe(true)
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
