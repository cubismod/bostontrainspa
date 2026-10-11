import * as L from 'leaflet'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { initDialogs, openDialog } from '../dialogs'
import { initNearbyModal } from '../nearby-modal'
import type { VehicleFeature } from '../types'
import { getUiStoreState } from '../ui-store'

function setupDom(): void {
  document.body.innerHTML = `
    <button id="nearby-button"></button>
    <dialog id="nearby-modal" data-dialog-key="nearbyOpen">
      <button id="nearby-modal-close" data-dialog-close></button>
    </dialog>
  `
  initDialogs()
}

function makeMap(): {
  setView: ReturnType<typeof vi.fn>
  getZoom: ReturnType<typeof vi.fn>
} {
  return {
    setView: vi.fn(),
    getZoom: vi.fn(() => 14)
  }
}

describe('nearby modal', () => {
  afterEach(() => {
    const modal = document.getElementById(
      'nearby-modal'
    ) as HTMLDialogElement | null
    if (modal?.open) modal.close()
    vi.useRealTimers()
    document.body.innerHTML = ''
    vi.unstubAllGlobals()
    getUiStoreState().modals.nearbyOpen = false
  })

  it('starts tracking a vehicle when its row is clicked', () => {
    setupDom()
    const map = makeMap()
    const onTrackVehicle = vi.fn()
    openDialog('nearbyOpen')

    initNearbyModal(map as unknown as L.Map, () => [], onTrackVehicle)

    const modal = document.getElementById('nearby-modal') as HTMLElement
    const row = document.createElement('div')
    row.setAttribute('data-vehicle-id', 'red-1')
    row.setAttribute('data-lat', '42.36')
    row.setAttribute('data-lng', '-71.06')
    modal.appendChild(row)

    row.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(map.setView).toHaveBeenCalledWith([42.36, -71.06], 16)
    expect(onTrackVehicle).toHaveBeenCalledWith('red-1')
    expect(getUiStoreState().modals.nearbyOpen).toBe(false)
  })

  it('does not track when clicking outside a vehicle row', () => {
    setupDom()
    const map = makeMap()
    const onTrackVehicle = vi.fn()

    initNearbyModal(map as unknown as L.Map, () => [], onTrackVehicle)

    const modal = document.getElementById('nearby-modal') as HTMLElement
    modal.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(map.setView).not.toHaveBeenCalled()
    expect(onTrackVehicle).not.toHaveBeenCalled()
  })

  it('shows the full ferry route name in the nearby list', () => {
    setupDom()
    const map = makeMap()
    const onTrackVehicle = vi.fn()
    const ferry: VehicleFeature = {
      id: 'boat-1',
      geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
      properties: {
        route: 'Boat-F2H',
        headsign: 'Hingham',
        status: 'IN_TRANSIT_TO'
      }
    }

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn((success: PositionCallback) =>
          success({
            coords: { latitude: 42.36, longitude: -71.05 }
          } as GeolocationPosition)
        )
      }
    })

    initNearbyModal(map as unknown as L.Map, () => [ferry], onTrackVehicle)

    const button = document.getElementById('nearby-button') as HTMLButtonElement
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    const vehicles = getUiStoreState().nearbyVehicles
    expect(vehicles).toHaveLength(1)
    expect(vehicles[0].route).toBe('Hingham/Hull Ferry')
  })

  it('refreshes positions and arrival times every three seconds until closed', () => {
    vi.useFakeTimers()
    setupDom()
    const map = makeMap()
    const feature: VehicleFeature = {
      id: 'red-1',
      geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
      properties: {
        route: 'Red',
        stop: 'Park Street',
        stop_eta: '3 min',
        speed: 12
      }
    }
    let features = [feature]
    const getFeatures = vi.fn(() => features)
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn((success: PositionCallback) =>
          success({
            coords: { latitude: 42.36, longitude: -71.05 }
          } as GeolocationPosition)
        )
      }
    })
    initNearbyModal(map as unknown as L.Map, getFeatures, vi.fn())
    document.getElementById('nearby-button')!.click()
    expect(getFeatures).toHaveBeenCalledTimes(1)
    const modal = document.getElementById('nearby-modal') as HTMLDialogElement
    features = [
      {
        ...feature,
        geometry: { type: 'Point', coordinates: [-71.06, 42.36] },
        properties: { ...feature.properties, stop_eta: '2 min', speed: 18 }
      }
    ]
    vi.advanceTimersByTime(3000)
    expect(getFeatures).toHaveBeenCalledTimes(2)
    expect(getUiStoreState().nearbyVehicles[0]).toMatchObject({
      stopEta: '',
      speed: 18,
      lng: -71.06
    })
    expect(getUiStoreState().nearbyVehicles[0].distance).toBeGreaterThan(0)
    expect(map.setView).toHaveBeenCalledTimes(1)
    features = []
    vi.advanceTimersByTime(3000)
    expect(getUiStoreState().nearbyVehicles).toEqual([])
    modal.close()
    vi.advanceTimersByTime(6000)
    expect(getFeatures).toHaveBeenCalledTimes(3)
    expect(modal.open).toBe(false)
    document.getElementById('nearby-button')!.click()
    vi.advanceTimersByTime(3000)
    expect(getFeatures).toHaveBeenCalledTimes(5)
  })

  it('refreshes raw predictions, counts down locally and aborts requests on close', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-11T18:00:00Z'))
    setupDom()
    const feature: VehicleFeature = {
      id: 'red-1',
      geometry: { type: 'Point', coordinates: [-71.05, 42.36] },
      properties: { route: 'Red', stop_id: '70061', stop_eta: 'a minute' }
    }
    const response = {
      data: [
        {
          id: 'prediction-1',
          type: 'prediction',
          attributes: {
            arrival_time: '2026-10-11T18:01:32Z',
            departure_time: '2026-10-11T18:02:00Z'
          },
          relationships: {
            vehicle: { data: { id: 'red-1' } },
            stop: { data: { id: '70061' } },
            route: { data: { id: 'Red' } }
          }
        }
      ],
      included: [{ id: 'Red', type: 'route', attributes: { type: 1 } }]
    }
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => response })
      .mockImplementation(() => new Promise(() => {}))
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn((success: PositionCallback) =>
          success({
            coords: { latitude: 42.36, longitude: -71.05 }
          } as GeolocationPosition)
        )
      }
    })
    initNearbyModal(makeMap() as unknown as L.Map, () => [feature], vi.fn())
    document.getElementById('nearby-button')!.click()
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getUiStoreState().nearbyVehicles[0].stopEta).toBe('2 min')
    await vi.advanceTimersByTimeAsync(3000)
    expect(getUiStoreState().nearbyVehicles[0].stopEta).toBe('1 min')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    feature.properties.status = 'STOPPED_AT'
    await vi.advanceTimersByTimeAsync(3000)
    expect(getUiStoreState().nearbyVehicles[0].stopEta).toBe('')
    feature.properties.status = 'IN_TRANSIT_TO'
    await vi.advanceTimersByTimeAsync(3000)
    expect(getUiStoreState().nearbyVehicles[0].stopEta).toBe('1 min')
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const signal = fetchMock.mock.calls[1][1].signal as AbortSignal
    expect(signal.aborted).toBe(false)
    ;(document.getElementById('nearby-modal') as HTMLDialogElement).close()
    expect(signal.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(30000)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
