export type FrameScheduler = (cb: FrameRequestCallback) => number

export function createFrameCoalescer<T>(
  scheduleFrame: FrameScheduler,
  consume: (value: T) => void
): (value: T) => void {
  let scheduled = false
  let latestValue: T | null = null

  return (value: T): void => {
    latestValue = value
    if (scheduled) return
    scheduled = true
    scheduleFrame(() => {
      scheduled = false
      if (latestValue !== null) {
        consume(latestValue)
      }
    })
  }
}
