import * as Sentry from '@sentry/browser'

import type { VehicleFeature } from './types'
import { applyDelta, isDeltaResponse } from './vehicle-delta'

export interface SSECallbacks {
  onData: (
    data: {
      type?: string
      features?: VehicleFeature[] | Record<string, VehicleFeature>
    } | null
  ) => void
  onStatusChange: (state: 'streaming' | 'connecting' | 'offline') => void
  getFeaturesArray: (
    features:
      | VehicleFeature[]
      | Record<string, VehicleFeature>
      | null
      | undefined
  ) => VehicleFeature[]
  setLatestFeatures: (features: VehicleFeature[]) => void
}

export interface VehicleSSE {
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
  let sseBackoffMs = 1000
  const vehicleStateMap: Map<string, VehicleFeature> = new Map()

  const pendingSSEQueue: string[] = []
  let sseThrottleTimer: number | null = null
  const SSE_THROTTLE_MS = 250
  let tabHidden = false

  /**
   * Parses one SSE payload and normalizes it into the callback contract,
   * including state map reconciliation for delta payloads.
   *
   * @param raw - Raw event payload string from EventSource.
   */
  function processSSEData(raw: string): void {
    if (!raw) return
    try {
      const data = JSON.parse(raw)
      if (isDeltaResponse(data)) {
        const features = applyDelta(vehicleStateMap, data)
        callbacks.setLatestFeatures(features)
        Sentry.setContext('sse_state', {
          mode: 'delta',
          vehicleCount: features.length,
          deltaUpdatedCount: Object.keys(data.updated ?? {}).length,
          deltaRemovedCount: (data.removed ?? []).length,
          lastUpdateMs: Date.now()
        })
        callbacks.onData({ type: 'FeatureCollection', features })
      } else {
        const features = callbacks.getFeaturesArray(data?.features)
        callbacks.setLatestFeatures(features)
        Sentry.setContext('sse_state', {
          mode: 'snapshot',
          vehicleCount: features.length,
          lastUpdateMs: Date.now()
        })
        callbacks.onData(data)
      }
    } catch (_e) {
      Sentry.withScope((scope) => {
        scope.setContext('sse_parse', {
          payloadLength: raw.length,
          payloadSnippet: raw.slice(0, 200)
        })
        Sentry.captureException(_e)
      })
    }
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
        for (const data of pendingSSEQueue) {
          processSSEData(data)
        }
        pendingSSEQueue.length = 0
        sseThrottleTimer = null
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

  function stopVehicleSSE(): void {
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
    vehicleStateMap.clear()
    callbacks.onStatusChange('offline')
  }

  /**
   * Schedules a reconnect attempt with capped exponential backoff.
   */
  function scheduleSSEReconnect(): void {
    if (sseReconnectTimer) return
    const delay = Math.min(sseBackoffMs, 30000)
    Sentry.addBreadcrumb({
      type: 'info',
      category: 'sse',
      message: 'SSE reconnect scheduled',
      data: { delayMs: delay },
      level: 'info'
    })
    sseReconnectTimer = window.setTimeout(() => {
      sseReconnectTimer = null
      startVehicleSSE()
    }, delay)
    sseBackoffMs *= 2
  }

  function startVehicleSSE(): boolean {
    if (typeof EventSource === 'undefined') return false
    if (vehicleEventSource) return true

    try {
      callbacks.onStatusChange('connecting')
      vehicleEventSource = new EventSource(url)

      vehicleEventSource.onopen = () => {
        sseBackoffMs = 1000
        callbacks.onStatusChange('streaming')
        Sentry.addBreadcrumb({
          type: 'navigation',
          category: 'sse',
          message: 'SSE stream connected',
          data: { url },
          level: 'info'
        })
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
        Sentry.addBreadcrumb({
          type: 'error',
          category: 'sse',
          message: 'SSE stream error — reconnecting',
          data: { backoffMs: sseBackoffMs },
          level: 'warning'
        })
        stopVehicleSSE()
        scheduleSSEReconnect()
      }

      return true
    } catch (_e) {
      stopVehicleSSE()
      return false
    }
  }

  return {
    start: startVehicleSSE,
    stop: stopVehicleSSE,
    handleVisibilityChange
  }
}
