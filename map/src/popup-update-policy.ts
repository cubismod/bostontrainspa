type PopupUpdatePolicyInput = {
  popupOpen: boolean
  isTracking: boolean
}

export function shouldPausePopupUpdates({
  popupOpen,
  isTracking
}: PopupUpdatePolicyInput): boolean {
  return popupOpen && !isTracking
}
