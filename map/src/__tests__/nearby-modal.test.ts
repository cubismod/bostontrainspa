import * as L from 'leaflet'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { initNearbyModal } from '../nearby-modal'
import { getUiStoreState, setModalState } from '../ui-store'

function setupDom(): void {
  document.body.innerHTML = `
    <button id="nearby-button"></button>
    <div id="nearby-modal-backdrop"></div>
    <div id="nearby-modal"></div>
    <button id="nearby-modal-close"></button>
  `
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
    setModalState(getUiStoreState(), 'nearbyOpen', false)
  })

  it('starts tracking a vehicle when its row is clicked', () => {
    setupDom()
    const map = makeMap()
    const onTrackVehicle = vi.fn()
    setModalState(getUiStoreState(), 'nearbyOpen', true)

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
})
