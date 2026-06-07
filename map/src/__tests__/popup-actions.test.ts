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

    document.querySelector('a')?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true })
    )

    expect(showPredictions).toHaveBeenCalledWith('veh-1')
  })
})
