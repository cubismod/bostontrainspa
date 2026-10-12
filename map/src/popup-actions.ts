import Alpine from 'alpinejs'

type PopupActionHandlers = {
  moveToStop: (lat: number, lng: number) => void
  trackVehicle: (id: string) => void
  untrackVehicle: () => void
}

export function initPopupActions(
  mapEl: HTMLElement,
  handlers: PopupActionHandlers
): void {
  mapEl.addEventListener('click', (e: MouseEvent) => {
    const target = (e.target as HTMLElement).closest(
      '[data-action]'
    ) as HTMLElement | null
    if (!target) return

    e.preventDefault()
    const action = target.dataset.action

    if (action === 'move-to-stop') {
      const lat = parseFloat(target.dataset.lat || '')
      const lng = parseFloat(target.dataset.lng || '')
      if (!isNaN(lat) && !isNaN(lng)) {
        handlers.moveToStop(lat, lng)
      }
    } else if (action === 'toggle-alerts') {
      const shell = target.closest<HTMLElement>('.popup-content-shell')
      if (shell) {
        const state = Alpine.$data<{ alertsVisible: boolean }>(shell)
        state.alertsVisible = !state.alertsVisible
      }
    } else if (action === 'track-vehicle') {
      const id = target.dataset.vehicleId
      if (id) handlers.trackVehicle(id)
    } else if (action === 'untrack-vehicle') {
      handlers.untrackVehicle()
    }
  })
}
