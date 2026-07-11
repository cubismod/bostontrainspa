import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createVehicleSSE } from '../sse'
import type { VehicleFeature } from '../types'

function makeFeature(id: string, lat: number): VehicleFeature {
  return {
    id,
    geometry: { type: 'Point', coordinates: [lat, 0] },
    properties: { route: 'Red', status: 'IN_TRANSIT_TO' }
  }
}

function makeDelta(
  updated: Record<string, VehicleFeature>,
  removed: string[] = []
): string {
  return JSON.stringify({ updated, removed })
}

function makeSnapshot(features: VehicleFeature[]): string {
  return JSON.stringify({ type: 'FeatureCollection', features })
}

interface FakeEventSource {
  url: string
  onopen: ((ev: Event) => void) | null
  onmessage: ((ev: MessageEvent) => void) | null
  onerror: ((ev: Event) => void) | null
  addEventListener: (type: string, listener: (ev: MessageEvent) => void) => void
  close: () => void
  dispatch: (data: string, eventType?: string) => void
}

function installFakeEventSource(): FakeEventSource[] {
  const instances: FakeEventSource[] = []
  class EventSource {
    url: string
    onopen: ((ev: Event) => void) | null = null
    onmessage: ((ev: MessageEvent) => void) | null = null
    onerror: ((ev: Event) => void) | null = null
    private listeners: Record<string, ((ev: MessageEvent) => void)[]> = {}
    readyState = 0
    constructor(url: string) {
      this.url = url
      instances.push(this as unknown as FakeEventSource)
      setTimeout(() => {
        this.onopen?.(new Event('open'))
      }, 0)
    }
    addEventListener(type: string, listener: (ev: MessageEvent) => void): void {
      if (!this.listeners[type]) this.listeners[type] = []
      this.listeners[type].push(listener)
    }
    close(): void {}
    dispatch(data: string, eventType = 'message'): void {
      const evt = { data } as MessageEvent
      if (eventType === 'message') {
        this.onmessage?.(evt)
      }
      this.listeners[eventType]?.forEach((l) => l(evt))
    }
  }
  ;(global as any).EventSource = EventSource
  return instances
}

function uninstallFakeEventSource(): void {
  delete (global as any).EventSource
}

describe('createVehicleSSE throttle coalescing', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    installFakeEventSource()
  })

  afterEach(() => {
    vi.useRealTimers()
    uninstallFakeEventSource()
  })

  it('coalesces multiple delta payloads into a single onData call per throttle window', () => {
    const onData = vi.fn()
    const setLatestFeatures = vi.fn()
    const instances = installFakeEventSource() as unknown as FakeEventSource[]
    const instancesRef: FakeEventSource[] = instances

    const sse = createVehicleSSE('https://dev.example/vehicles/stream', {
      onData,
      onStatusChange: () => {},
      getFeaturesArray: (f) =>
        Array.isArray(f) ? f : f ? Object.values(f) : [],
      setLatestFeatures
    })
    sse.start()
    vi.advanceTimersByTime(1)

    const es = instancesRef[0]
    expect(es).toBeDefined()

    // Enqueue 3 deltas within one 250ms throttle window
    es.dispatch(makeDelta({ '1': makeFeature('1', 1) }))
    es.dispatch(makeDelta({ '2': makeFeature('2', 2) }))
    es.dispatch(makeDelta({ '3': makeFeature('3', 3) }))

    // Before the throttle timer fires, onData should not have been called
    expect(onData).not.toHaveBeenCalled()

    // Advance past the throttle window
    vi.advanceTimersByTime(250)

    // After coalescing, exactly ONE onData call should have fired
    expect(onData).toHaveBeenCalledTimes(1)

    sse.stop()
  })

  it('keeps only the latest snapshot when multiple arrive in one window', () => {
    const onData = vi.fn()
    const setLatestFeatures = vi.fn()
    const instances = installFakeEventSource() as unknown as FakeEventSource[]
    const instancesRef: FakeEventSource[] = instances

    const sse = createVehicleSSE('https://dev.example/vehicles/stream', {
      onData,
      onStatusChange: () => {},
      getFeaturesArray: (f) =>
        Array.isArray(f) ? f : f ? Object.values(f) : [],
      setLatestFeatures
    })
    sse.start()
    vi.advanceTimersByTime(1)

    const es = instancesRef[0]
    es.dispatch(makeSnapshot([makeFeature('1', 1)]))
    es.dispatch(makeSnapshot([makeFeature('1', 2), makeFeature('2', 5)]))
    es.dispatch(
      makeSnapshot([
        makeFeature('1', 3),
        makeFeature('2', 6),
        makeFeature('3', 9)
      ])
    )

    vi.advanceTimersByTime(250)

    expect(onData).toHaveBeenCalledTimes(1)
    const arg = onData.mock.calls[0][0]
    const features = arg.features as VehicleFeature[]
    expect(features).toHaveLength(3)
    expect(features.find((f) => f.id === '3')).toBeDefined()

    sse.stop()
  })

  it('still emits every distinct throttle window separately', () => {
    const onData = vi.fn()
    const setLatestFeatures = vi.fn()
    const instances = installFakeEventSource() as unknown as FakeEventSource[]
    const instancesRef: FakeEventSource[] = instances

    const sse = createVehicleSSE('https://dev.example/vehicles/stream', {
      onData,
      onStatusChange: () => {},
      getFeaturesArray: (f) =>
        Array.isArray(f) ? f : f ? Object.values(f) : [],
      setLatestFeatures
    })
    sse.start()
    vi.advanceTimersByTime(1)

    const es = instancesRef[0]

    // Window 1
    es.dispatch(makeDelta({ '1': makeFeature('1', 1) }))
    vi.advanceTimersByTime(250)
    expect(onData).toHaveBeenCalledTimes(1)

    // Window 2
    es.dispatch(makeDelta({ '2': makeFeature('2', 2) }))
    vi.advanceTimersByTime(250)
    expect(onData).toHaveBeenCalledTimes(2)

    sse.stop()
  })
})
