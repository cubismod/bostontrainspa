import { describe, expect, it, vi } from 'vitest'

import { initPopupActions } from '../popup-actions'

describe('initPopupActions', () => {
  it('dispatches show-predictions popup actions with the vehicle id', () => {
    document.body.innerHTML = `
      <div id="map">
        <a href="#" data-action="show-predictions" data-vehicle-id="veh-1">
          View predictions
        </a>
      </div>
    `
    const mapEl = document.getElementById('map') as HTMLElement
    const showPredictions = vi.fn()

    initPopupActions(mapEl, {
      moveToStop: vi.fn(),
      showPredictions,
      trackVehicle: vi.fn(),
      untrackVehicle: vi.fn()
    })

    document
      .querySelector('a')
      ?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      )

    expect(showPredictions).toHaveBeenCalledWith('veh-1')
  })

  it('dispatches stop prediction actions with route context', () => {
    document.body.innerHTML = `
      <div id="map">
        <a
          href="#"
          data-action="show-stop-predictions"
          data-stop-id="place-aqucl|Blue"
          data-stop-name="Aquarium"
          data-lat="42.3598"
          data-lng="-71.0517"
          data-radius="0.01"
          data-route-ids="Blue"
          data-headsigns='{"Blue:0":"Bowdoin"}'
          data-trip-headsigns='{"trip-blue":"Bowdoin"}'
        >
          View predictions
        </a>
      </div>
    `
    const mapEl = document.getElementById('map') as HTMLElement
    const showStopPredictions = vi.fn()

    initPopupActions(mapEl, {
      moveToStop: vi.fn(),
      showPredictions: vi.fn(),
      showStopPredictions,
      trackVehicle: vi.fn(),
      untrackVehicle: vi.fn()
    })

    document
      .querySelector('a')
      ?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true })
      )

    expect(showStopPredictions).toHaveBeenCalledWith(
      'place-aqucl|Blue',
      'Aquarium',
      42.3598,
      -71.0517,
      0.01,
      ['Blue'],
      { 'Blue:0': 'Bowdoin' },
      { 'trip-blue': 'Bowdoin' }
    )
  })
})
