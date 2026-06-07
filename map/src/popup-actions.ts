export type PopupActionHandlers = {
  moveToStop: (lat: number, lng: number) => void
  showPredictions: (id: string) => void
  showStopPredictions?: (
    id: string,
    name: string,
    lat: number,
    lng: number,
    radius: number,
    routeIds: string[],
    headsignsByRouteDirection: Record<string, string>,
    headsignsByTripId: Record<string, string>
  ) => void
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
    } else if (action === 'track-vehicle') {
      const id = target.dataset.vehicleId
      if (id) handlers.trackVehicle(id)
    } else if (action === 'show-predictions') {
      const id = target.dataset.vehicleId
      if (id) handlers.showPredictions(id)
    } else if (action === 'show-stop-predictions') {
      const id = target.dataset.stopId
      const name = target.dataset.stopName || id || 'Stop'
      const lat = parseFloat(target.dataset.lat || '')
      const lng = parseFloat(target.dataset.lng || '')
      const radius = parseFloat(target.dataset.radius || '')
      const routeIds = (target.dataset.routeIds || '')
        .split(',')
        .map((routeId) => routeId.trim())
        .filter(Boolean)
      const headsignsByRouteDirection = parseHeadsignsDataset(
        target.dataset.headsigns || ''
      )
      const headsignsByTripId = parseHeadsignsDataset(
        target.dataset.tripHeadsigns || ''
      )
      if (
        id &&
        !isNaN(lat) &&
        !isNaN(lng) &&
        !isNaN(radius) &&
        handlers.showStopPredictions
      ) {
        handlers.showStopPredictions(
          id,
          name,
          lat,
          lng,
          radius,
          routeIds,
          headsignsByRouteDirection,
          headsignsByTripId
        )
      }
    } else if (action === 'untrack-vehicle') {
      handlers.untrackVehicle()
    }
  })
}

function parseHeadsignsDataset(value: string): Record<string, string> {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    )
  } catch {
    return {}
  }
}
