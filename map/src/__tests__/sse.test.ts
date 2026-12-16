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

function installFakeEventSource(autoOpen = true): FakeEventSource[] {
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
      if (autoOpen) {
        setTimeout(() => {
          this.onopen?.(new Event('open'))
        }, 0)
      }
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

  it('retains stop history across full snapshots and subsequent deltas', () => {
    const instances = installFakeEventSource()
    const setLatestFeatures = vi.fn()
    const onData = vi.fn()
    const sse = createVehicleSSE('https://dev.example/vehicles/stream', {
      onData,
      onStatusChange: () => {},
      getFeaturesArray: (f) =>
        Array.isArray(f) ? f : f ? Object.values(f) : [],
      setLatestFeatures
    })
    sse.start()
    const first = makeFeature('1', 1)
    first.properties.stop = 'Downtown Crossing'
    instances[0].dispatch(makeSnapshot([first]))
    vi.advanceTimersByTime(251)
    const next = makeFeature('1', 2)
    next.properties.stop = 'Park Street'
    instances[0].dispatch(makeSnapshot([next]))
    vi.advanceTimersByTime(251)
    expect(setLatestFeatures.mock.lastCall?.[0][0].properties.last_stop).toBe(
      'Downtown Crossing'
    )
    expect(onData.mock.lastCall?.[0].features[0].properties.last_stop).toBe(
      'Downtown Crossing'
    )
    next.properties.status = 'INCOMING_AT'
    instances[0].dispatch(makeDelta({ '1': next }))
    vi.advanceTimersByTime(251)
    expect(setLatestFeatures.mock.lastCall?.[0][0].properties.last_stop).toBe(
      'Downtown Crossing'
    )
    sse.stop()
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

describe('createVehicleSSE transient error recovery', () => {
  function setup(autoOpen = false) {
    const instances = installFakeEventSource(autoOpen)
    const onData = vi.fn()
    const setLatestFeatures = vi.fn()
    const statuses: string[] = []
    const sse = createVehicleSSE('https://dev.example/vehicles/stream', {
      onData,
      onStatusChange: (state) => statuses.push(state),
      getFeaturesArray: (f) =>
        Array.isArray(f) ? f : f ? Object.values(f) : [],
      setLatestFeatures
    })
    return { instances, onData, setLatestFeatures, statuses, sse }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    uninstallFakeEventSource()
  })

  it('reconciles post-reconnect deltas against the retained snapshot', () => {
    const { instances, onData, setLatestFeatures, statuses, sse } = setup()
    sse.start()
    instances[0].dispatch(makeSnapshot([makeFeature('1', 1)]))
    vi.advanceTimersByTime(250)
    expect(onData).toHaveBeenCalledTimes(1)
    onData.mockClear()
    setLatestFeatures.mockClear()

    instances[0].onerror?.(new Event('error'))
    expect(statuses[statuses.length - 1]).toBe('offline')
    expect(onData).not.toHaveBeenCalled()
    expect(setLatestFeatures).not.toHaveBeenCalled()

    vi.advanceTimersByTime(500)
    expect(instances).toHaveLength(2)
    expect(statuses[statuses.length - 1]).toBe('connecting')
    instances[1].dispatch(
      makeDelta({ '1': makeFeature('1', 3), '2': makeFeature('2', 4) })
    )
    vi.advanceTimersByTime(250)
    const features = onData.mock.lastCall?.[0].features as VehicleFeature[]
    expect(features.map((f) => f.id).sort()).toEqual(['1', '2'])
    sse.stop()
  })

  it('still drops vehicle state on explicit stop', () => {
    const { instances, onData, sse } = setup()
    sse.start()
    instances[0].dispatch(makeSnapshot([makeFeature('1', 1)]))
    vi.advanceTimersByTime(250)
    sse.stop()
    onData.mockClear()

    sse.start()
    expect(instances).toHaveLength(2)
    instances[1].dispatch(makeDelta({ '2': makeFeature('2', 2) }))
    vi.advanceTimersByTime(250)
    const features = onData.mock.lastCall?.[0].features as VehicleFeature[]
    expect(features.map((f) => f.id)).toEqual(['2'])
    sse.stop()
  })

  it('jitters retries, resets backoff on explicit start, and caps retries', () => {
    const { instances, sse } = setup()
    sse.start()
    instances[0].onerror?.(new Event('error'))
    vi.advanceTimersByTime(499)
    expect(instances).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(instances).toHaveLength(2)

    instances[1].onerror?.(new Event('error'))
    vi.advanceTimersByTime(999)
    expect(instances).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(instances).toHaveLength(3)

    sse.stop()
    sse.start()
    expect(instances).toHaveLength(4)
    instances[3].onerror?.(new Event('error'))
    vi.advanceTimersByTime(499)
    expect(instances).toHaveLength(4)
    vi.advanceTimersByTime(1)
    expect(instances).toHaveLength(5)

    for (let i = 4; i < 8; i++) {
      instances[i].onerror?.(new Event('error'))
      vi.advanceTimersByTime(
        Math.round(Math.min(1000 * 2 ** (i - 3), 30000) / 2)
      )
    }
    expect(instances).toHaveLength(9)

    for (let i = 8; i < 10; i++) {
      instances[i].onerror?.(new Event('error'))
      vi.advanceTimersByTime(15000)
      expect(instances).toHaveLength(i + 2)
    }
    instances[10].onerror?.(new Event('error'))
    vi.advanceTimersByTime(30000)
    expect(instances).toHaveLength(11)
    sse.stop()
  })
})
