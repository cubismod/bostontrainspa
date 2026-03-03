import { describe, expect, it } from 'vitest'

import { shouldPausePopupUpdates } from '../popup-update-policy'

describe('shouldPausePopupUpdates', () => {
  it('pauses updates when popup is open and tracking is off', () => {
    expect(
      shouldPausePopupUpdates({ popupOpen: true, isTracking: false })
    ).toBe(true)
  })

  it('does not pause when popup is open and tracking is on', () => {
    expect(shouldPausePopupUpdates({ popupOpen: true, isTracking: true })).toBe(
      false
    )
  })

  it('does not pause when popup is closed', () => {
    expect(
      shouldPausePopupUpdates({ popupOpen: false, isTracking: false })
    ).toBe(false)
  })
})
