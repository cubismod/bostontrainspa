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
})
