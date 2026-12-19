import type { VehicleFeature } from './types'
import { applyDelta, isDeltaResponse } from './vehicle-delta'
import { retainLastStop } from './vehicle-stop'

const SSE_THROTTLE_MS = 250
const INITIAL_RECONNECT_MS = 1000
const MAX_RECONNECT_MS = 30000
const MAX_RECONNECT_ATTEMPTS = 8

type SnapshotPayload = {
  type?: string
  features?: VehicleFeature[] | Record<string, VehicleFeature>
} | null

interface SSECallbacks {
  onData: (
    data: {
      type?: string
      features?: VehicleFeature[] | Record<string, VehicleFeature>
    } | null
  ) => void
  onStatusChange: (state: 'streaming' | 'connecting' | 'offline') => void
  getFeaturesArray: (
    features:
      VehicleFeature[] | Record<string, VehicleFeature> | null | undefined
  ) => VehicleFeature[]
  setLatestFeatures: (features: VehicleFeature[]) => void
}

interface VehicleSSE {
  start: () => boolean
  stop: () => void
  handleVisibilityChange: () => void
}

/**
 * Creates an SSE client that can consume both full snapshots and incremental
 * vehicle deltas while protecting rendering work with throttling and
 * exponential reconnect backoff.
 *
 * @param url - SSE endpoint URL.
 * @param callbacks - UI integration hooks for payload handling and status.
 * @returns Start/stop/visibility controls for the stream lifecycle.
 */
export function createVehicleSSE(
  url: string,
  callbacks: SSECallbacks
): VehicleSSE {
  let vehicleEventSource: EventSource | null = null
  let sseReconnectTimer: number | null = null
  let sseBackoffMs = INITIAL_RECONNECT_MS
  let sseReconnectAttempts = 0
  const vehicleStateMap: Map<string, VehicleFeature> = new Map()

  const pendingSSEQueue: string[] = []
  let sseThrottleTimer: number | null = null
  let tabHidden = false

  /**
   * Parses one SSE payload, mutates the in-memory state map for delta
   * payloads, and reports the classification so callers can decide when to
   * emit. Splitting mutation from emission lets the throttle coalesce many
   * queued payloads into a single render pass.
   *
   * @param raw - Raw event payload string from EventSource.
   * @returns Classification of the parsed payload, or null on parse error.
   */
  function applySSEPayload(
    raw: string
  ): { isDelta: true } | { isDelta: false; data: SnapshotPayload } | null {
    if (!raw) return null
    try {
      const data = JSON.parse(raw) as SnapshotPayload
      if (isDeltaResponse(data)) {
        applyDelta(vehicleStateMap, data)
        return { isDelta: true }
      }
      if (data?.features) {
        const features = callbacks
          .getFeaturesArray(data.features)
          .map((feature) =>
            retainLastStop(feature, vehicleStateMap.get(String(feature.id)))
          )
        vehicleStateMap.clear()
        for (const feature of features) {
          vehicleStateMap.set(String(feature.id), feature)
        }
        return { isDelta: false, data: { ...data, features } }
      }
      return { isDelta: false, data }
    } catch {
      console.warn('Failed to parse SSE payload')
      return null
    }
  }

  /**
   * Emits a single payload through the callback contract using either the
   * reconciled delta state map or the supplied snapshot data.
   *
   * @param isDelta - Whether the payload to emit is a delta reconciliation.
   * @param snapshotData - Parsed snapshot payload (ignored for deltas).
   */
  function emitSSEPayload(
    isDelta: boolean,
    snapshotData?: SnapshotPayload
  ): void {
    if (isDelta) {
      const features = Array.from(vehicleStateMap.values())
      callbacks.setLatestFeatures(features)
      callbacks.onData({ type: 'FeatureCollection', features })
    } else {
      const features = callbacks.getFeaturesArray(snapshotData?.features)
      callbacks.setLatestFeatures(features)
      callbacks.onData(snapshotData ?? null)
    }
  }

  /**
   * Parses one SSE payload and immediately emits it. Used by the
   * visibility-resume fast path where a single queued payload should update
   * the UI right away without waiting for the throttle window.
   *
   * @param raw - Raw event payload string from EventSource.
   */
  function processSSEData(raw: string): void {
    const result = applySSEPayload(raw)
    if (!result) return
    emitSSEPayload(result.isDelta, result.isDelta ? undefined : result.data)
  }

  /**
   * Batches frequent SSE payloads to reduce render churn. When the tab is
   * hidden, only the latest payload is kept so the client can catch up quickly
   * after visibility resumes.
   *
   * @param raw - Raw event payload string from EventSource.
   */
  function throttleSSEProcess(raw: string): void {
    if (tabHidden) {
      pendingSSEQueue.length = 0
      pendingSSEQueue.push(raw)
      return
    }

    pendingSSEQueue.push(raw)
    if (sseThrottleTimer === null) {
      sseThrottleTimer = window.setTimeout(() => {
        let lastWasDelta = false
        let lastSnapshotData: SnapshotPayload = null
        let sawAny = false
        for (const data of pendingSSEQueue) {
          const result = applySSEPayload(data)
          if (!result) continue
          sawAny = true
          if (result.isDelta) {
            lastWasDelta = true
          } else {
            lastWasDelta = false
            lastSnapshotData = result.data
          }
        }
        pendingSSEQueue.length = 0
        sseThrottleTimer = null
        if (sawAny) {
          emitSSEPayload(lastWasDelta, lastSnapshotData)
        }
      }, SSE_THROTTLE_MS)
    }
  }

  function handleVisibilityChange(): void {
    tabHidden = document.hidden

    if (!tabHidden && pendingSSEQueue.length > 0) {
      if (sseThrottleTimer) {
        clearTimeout(sseThrottleTimer)
      }
      const lastData = pendingSSEQueue[pendingSSEQueue.length - 1]
      pendingSSEQueue.length = 0
      processSSEData(lastData)
    }
  }

  /**
   * Closes the socket and drops queued work without discarding the vehicle
   * state, so deltas after a reconnect still reconcile against the last
   * snapshot. Never emits an empty frame to the UI.
   */
  function disposeEventSource(): void {
    if (vehicleEventSource) {
      vehicleEventSource.close()
      vehicleEventSource = null
    }
    if (sseReconnectTimer) {
      window.clearTimeout(sseReconnectTimer)
      sseReconnectTimer = null
    }
    if (sseThrottleTimer) {
      window.clearTimeout(sseThrottleTimer)
      sseThrottleTimer = null
    }
    pendingSSEQueue.length = 0
    callbacks.onStatusChange('offline')
  }

  /** Explicit teardown: drops the accumulated state along with the socket. */
  function stopVehicleSSE(): void {
    disposeEventSource()
    vehicleStateMap.clear()
    sseBackoffMs = INITIAL_RECONNECT_MS
    sseReconnectAttempts = 0
  }

  /**
   * Schedules a reconnect with capped exponential backoff, jitter, and a
   * limit on consecutive failures. The last vehicle snapshot stays on screen
   * even when retries are exhausted.
   */
  function scheduleSSEReconnect(): void {
    if (sseReconnectTimer) return
    if (sseReconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      console.warn(
        'SSE reconnect attempts exhausted; keeping the last vehicle snapshot'
      )
      return
    }
    const capped = Math.min(sseBackoffMs, MAX_RECONNECT_MS)
    const delay = Math.round(capped * (0.5 + Math.random() * 0.5))
    sseReconnectTimer = window.setTimeout(() => {
      sseReconnectTimer = null
      startVehicleSSE()
    }, delay)
    sseBackoffMs = Math.min(sseBackoffMs * 2, MAX_RECONNECT_MS)
  }

  function startVehicleSSE(): boolean {
    if (typeof EventSource === 'undefined') return false
    if (vehicleEventSource) return true

    try {
      callbacks.onStatusChange('connecting')
      vehicleEventSource = new EventSource(url)

      vehicleEventSource.onopen = () => {
        sseReconnectAttempts = 0
        sseBackoffMs = INITIAL_RECONNECT_MS
        callbacks.onStatusChange('streaming')
      }

      vehicleEventSource.onmessage = (evt: MessageEvent) => {
        throttleSSEProcess(evt.data)
      }

      vehicleEventSource.addEventListener('snapshot', (evt: MessageEvent) => {
        throttleSSEProcess((evt as MessageEvent).data)
      })
      vehicleEventSource.addEventListener('vehicles', (evt: MessageEvent) => {
        throttleSSEProcess((evt as MessageEvent).data)
      })

      vehicleEventSource.onerror = () => {
        sseReconnectAttempts += 1
        disposeEventSource()
        scheduleSSEReconnect()
      }

      return true
    } catch (_e) {
      disposeEventSource()
      return false
    }
  }

  /** Explicit starts reset backoff state; reconnect timers call the inner fn. */
  function start(): boolean {
    sseBackoffMs = INITIAL_RECONNECT_MS
    sseReconnectAttempts = 0
    return startVehicleSSE()
  }

  return {
    start,
    stop: stopVehicleSSE,
    handleVisibilityChange
  }
}
