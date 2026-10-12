/** Reject queued callbacks whenever a geolocation watch is stopped or replaced. */
export function createLocationWatch(
  onPosition: PositionCallback,
  onError: PositionErrorCallback
): { start: () => void; stop: () => void } {
  let watchId: number | null = null
  let generation = 0
  let geolocation: Geolocation | null = null

  function stop(): void {
    generation++
    if (watchId !== null) geolocation?.clearWatch(watchId)
    watchId = null
  }

  function start(): void {
    stop()
    geolocation = navigator.geolocation
    const currentGeneration = generation
    watchId = geolocation.watchPosition(
      (position) => {
        if (currentGeneration === generation) onPosition(position)
      },
      (error) => {
        if (currentGeneration === generation) onError(error)
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 60000 }
    )
  }

  return { start, stop }
}
