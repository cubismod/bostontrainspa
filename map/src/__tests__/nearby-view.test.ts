import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import Alpine from 'alpinejs'

import { createNearbyView } from '../nearby-view'
import { getUiStoreState } from '../ui-store'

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
