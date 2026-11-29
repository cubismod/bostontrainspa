import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initNearbyPage } from '../nearby-page'
import * as config from '../config'
import { createVehicleSSE } from '../sse'
import { getUiStoreState } from '../ui-store'
import type { VehicleFeature } from '../types'

const client = vi.hoisted(() => ({
  start: vi.fn(() => true),
  stop: vi.fn(),
  handleVisibilityChange: vi.fn(),
  callbacks: null as null | {
    setLatestFeatures: (features: VehicleFeature[]) => void
    onData: () => void
    onStatusChange: (state: 'streaming' | 'connecting' | 'offline') => void
  }
}))
const busClient = vi.hoisted(() => ({
  start: vi.fn(() => true),
  stop: vi.fn(),
  handleVisibilityChange: vi.fn(),
  callbacks: null as typeof client.callbacks
}))
vi.mock('../sse', () => ({
  createVehicleSSE: vi.fn((url, callbacks) => {
    const target = new URL(url).searchParams.has('frequent_buses')
      ? busClient
      : client
    target.callbacks = callbacks
    return target
  })
}))

function vehicle(id: string, lng: number, route = 'Red'): VehicleFeature {
  return {
    id,
    geometry: { type: 'Point', coordinates: [lng, 42.36565] },
    properties: { route }
  }
}

describe('standalone nearby page', () => {
  let cleanup: () => void
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    document.cookie = ''
    document.body.innerHTML = `
      <main id="nearby-page"><div id="nearby-list"></div><button id="nearby-load-more" hidden>Load more vehicles</button></main>
      <button id="nearby-locate"></button>
      <input id="nearby-frequent-buses" type="checkbox" />
      <p id="nearby-location-status"></p>`
    getUiStoreState().nearbyVehicles = []
  })
  afterEach(() => {
    cleanup?.()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('remembers enabling and disabling frequent buses across page visits', () => {
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    const checkbox = document.getElementById(
      'nearby-frequent-buses'
    ) as HTMLInputElement
    checkbox.click()
    expect(document.cookie).toContain('nearby-frequent-buses=true')
    expect(document.cookie).toContain('expires=')
    expect(document.cookie).toContain('path=/')
    cleanup()

    checkbox.checked = false
    vi.clearAllMocks()
    cleanup = initNearbyPage()
    expect(checkbox.checked).toBe(true)
    expect(busClient.start).toHaveBeenCalledOnce()
    checkbox.click()
    expect(document.cookie).toContain('nearby-frequent-buses=false')
    cleanup()

    vi.clearAllMocks()
    cleanup = initNearbyPage()
    expect(checkbox.checked).toBe(false)
    expect(busClient.start).not.toHaveBeenCalled()
  })

  it.each(['', 'nearby-frequent-buses=invalid'])(
    'keeps frequent buses disabled without a valid saved preference (%s)',
    (cookie) => {
      vi.stubGlobal('navigator', {})
      document.cookie = cookie
      cleanup = initNearbyPage()
      expect(
        (document.getElementById('nearby-frequent-buses') as HTMLInputElement)
          .checked
      ).toBe(false)
      expect(busClient.start).not.toHaveBeenCalled()
    }
  )

  it.each([false, true])(
    'adds frequent buses alongside the regular stream (compression: %s)',
    (compressionEnabled) => {
      vi.stubGlobal('navigator', {})
      vi.spyOn(config, 'getConfig').mockReturnValue({
        ...config.getConfig(),
        compressionEnabled
      })
      cleanup = initNearbyPage()
      const checkbox = document.getElementById(
        'nearby-frequent-buses'
      ) as HTMLInputElement
      const regularCallbacks = client.callbacks!
      regularCallbacks.setLatestFeatures([
        vehicle('silver', -71.06, 'SL1'),
        vehicle('train', -71.07)
      ])
      regularCallbacks.onData()
      checkbox.click()
      expect(client.stop).not.toHaveBeenCalled()
      expect(client.start).toHaveBeenCalledOnce()
      expect(busClient.start).toHaveBeenCalledOnce()
      const busUrl = new URL(vi.mocked(createVehicleSSE).mock.lastCall![0])
      expect(busUrl.searchParams.get('frequent_buses')).toBe('true')
      expect(busUrl.searchParams.get('compress')).toBe(
        compressionEnabled ? 'true' : null
      )
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'silver',
        'train'
      ])
      busClient.callbacks!.setLatestFeatures([vehicle('bus', -71.05236, '39')])
      busClient.callbacks!.onData()
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'bus',
        'silver',
        'train'
      ])
      expect(
        getUiStoreState().nearbyVehicles.map((v) => v.canTrackOnMap)
      ).toEqual([false, true, true])
      // Each feed continues updating independently, without clearing the other.
      regularCallbacks.setLatestFeatures([vehicle('train', -71.052)])
      regularCallbacks.onData()
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'bus',
        'train'
      ])
      busClient.callbacks!.setLatestFeatures([])
      busClient.callbacks!.onData()
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'train'
      ])
      busClient.callbacks!.setLatestFeatures([vehicle('bus', -71.05236, '39')])
      busClient.callbacks!.onData()
      document.dispatchEvent(new Event('visibilitychange'))
      expect(busClient.handleVisibilityChange).toHaveBeenCalledOnce()
      window.dispatchEvent(new Event('pagehide'))
      expect(busClient.stop).toHaveBeenCalledOnce()
      window.dispatchEvent(new Event('pageshow'))
      expect(busClient.start).toHaveBeenCalledTimes(2)
      checkbox.click()
      expect(busClient.stop).toHaveBeenCalledTimes(2)
      expect(client.stop).toHaveBeenCalledOnce()
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'train'
      ])
      checkbox.click()
      // If the supplemental feed includes a regular vehicle, show it only once.
      busClient.callbacks!.setLatestFeatures([
        vehicle('bus', -71.05236, '39'),
        vehicle('train', -71.1)
      ])
      busClient.callbacks!.onData()
      expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
        'bus',
        'train'
      ])
      expect(getUiStoreState().nearbyVehicles[1].lng).toBe(-71.052)
      expect(getUiStoreState().nearbyVehicles[1].canTrackOnMap).toBe(true)
      regularCallbacks.setLatestFeatures([])
      regularCallbacks.onData()
      expect(getUiStoreState().nearbyVehicles[1].canTrackOnMap).toBe(false)
      regularCallbacks.setLatestFeatures([vehicle('train', -71.052)])
      regularCallbacks.onData()
      expect(getUiStoreState().nearbyVehicles[1].canTrackOnMap).toBe(true)
      cleanup()
      expect(busClient.stop).toHaveBeenCalledTimes(3)
      checkbox.click()
      expect(createVehicleSSE).toHaveBeenCalledTimes(3)
    }
  )

  it('uses the Hugo map URL for vehicle links under a subpath', () => {
    vi.stubGlobal('navigator', {})
    const assign = vi.fn()
    const originalWindow = window
    vi.stubGlobal(
      'window',
      new Proxy(originalWindow, {
        get(target, property) {
          if (property === 'location') return { assign }
          return Reflect.get(target, property)
        }
      })
    )
    const root = document.getElementById('nearby-page')!
    root.dataset.mapUrl = '/tracker/'
    root.innerHTML +=
      '<button data-vehicle-id="bus / 39"><span>Select</span></button>'
    cleanup = initNearbyPage()
    root
      .querySelector('button[data-vehicle-id] span')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true }))
    const url = new URL(assign.mock.calls[0][0])
    expect(url.pathname).toBe('/tracker/')
    expect(url.searchParams.get('vehicle')).toBe('bus / 39')
  })

  it('uses Boston when location is unavailable and updates from the shared stream', () => {
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    expect(client.start).toHaveBeenCalledOnce()
    expect(
      document
        .getElementById('nearby-location-status')
        ?.querySelector('[data-notice-message]')?.textContent
    ).toContain('Central Boston')
    client.callbacks!.setLatestFeatures([
      vehicle('far', -71.2),
      vehicle('near', -71.05236),
      vehicle('amtrak', -71.05236, 'Amtrak')
    ])
    client.callbacks!.onData()
    expect(getUiStoreState().nearbyVehicles.map((v) => v.id)).toEqual([
      'near',
      'far'
    ])
    client.callbacks!.onStatusChange('offline')
    expect(getUiStoreState().sse.text).toBe('Offline')
    cleanup()
    client.callbacks!.setLatestFeatures([])
    vi.advanceTimersByTime(6000)
    expect(getUiStoreState().nearbyVehicles).toHaveLength(2)
  })

  it('ranks near the user location and supports retrying location access', () => {
    const locate = vi.fn((success: PositionCallback) =>
      success({
        coords: { latitude: 42.36565, longitude: -71.2 }
      } as GeolocationPosition)
    )
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: locate } })
    cleanup = initNearbyPage()
    client.callbacks!.setLatestFeatures([
      vehicle('boston', -71.05236),
      vehicle('user', -71.2)
    ])
    client.callbacks!.onData()
    expect(getUiStoreState().nearbyVehicles[0].id).toBe('user')
    expect(
      document
        .getElementById('nearby-location-status')
        ?.querySelector('[data-notice-message]')?.textContent
    ).toBe('')
    expect(document.getElementById('nearby-location-status')?.hidden).toBe(true)
    document.getElementById('nearby-locate')!.click()
    expect(locate).toHaveBeenCalledTimes(2)
  })

  it('handles denied location and ignores callbacks after disposal', () => {
    let success: PositionCallback
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn(
          (callback: PositionCallback, failure: PositionErrorCallback) => {
            success = callback
            failure({ code: 1 } as GeolocationPositionError)
          }
        )
      }
    })
    cleanup = initNearbyPage()
    expect(
      (document.getElementById('nearby-locate') as HTMLButtonElement).disabled
    ).toBe(false)
    cleanup()
    success!({ coords: { latitude: 0, longitude: 0 } } as GeolocationPosition)
    expect(
      document
        .getElementById('nearby-location-status')
        ?.querySelector('[data-notice-message]')?.textContent
    ).toContain('Central Boston')
  })

  it('stops and restarts the stream when leaving and restoring the page', () => {
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    window.dispatchEvent(new Event('pagehide'))
    expect(client.stop).toHaveBeenCalledOnce()
    window.dispatchEvent(new Event('pageshow'))
    expect(client.start).toHaveBeenCalledTimes(2)
  })
  it('loads further batches on scroll, keeps them during updates and stops at the end', () => {
    let intersect: IntersectionObserverCallback
    const disconnect = vi.fn()
    const observe = vi.fn()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          intersect = callback
        }
        observe = observe
        unobserve = vi.fn()
        disconnect = disconnect
      }
    )
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    const more = document.getElementById(
      'nearby-load-more'
    ) as HTMLButtonElement
    expect(observe).toHaveBeenCalledWith(more)
    const vehicles = Array.from({ length: 30 }, (_, index) =>
      vehicle(String(index), -71.05236 - index * 0.001)
    )
    client.callbacks!.setLatestFeatures(vehicles.reverse())
    client.callbacks!.onData()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(12)
    expect(more.hidden).toBe(false)
    const scroll = (): void =>
      intersect!(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver
      )
    scroll()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(24)
    expect(getUiStoreState().nearbyVehicles[23].id).toBe('23')
    client.callbacks!.onData()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(24)
    more.click()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(30)
    expect(more.hidden).toBe(true)
    scroll()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(30)
    cleanup()
    expect(disconnect).toHaveBeenCalled()
  })

  it('keeps loading when new rows leave the button inside the scroll margin', async () => {
    let intersect: IntersectionObserverCallback
    const unobserve = vi.fn()
    const observe = vi.fn(() => {
      queueMicrotask(() => {
        intersect(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver
        )
      })
    })
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          intersect = callback
        }
        observe = observe
        unobserve = unobserve
        disconnect = vi.fn()
      }
    )
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    client.callbacks!.setLatestFeatures(
      Array.from({ length: 40 }, (_, index) => vehicle(String(index), -71.05))
    )
    client.callbacks!.onData()
    await vi.advanceTimersByTimeAsync(20)
    expect(getUiStoreState().nearbyVehicles).toHaveLength(40)
    expect(document.getElementById('nearby-load-more')!.hidden).toBe(true)
    expect(unobserve).toHaveBeenCalled()

    client.callbacks!.setLatestFeatures(
      Array.from({ length: 60 }, (_, index) => vehicle(String(index), -71.05))
    )
    client.callbacks!.onData()
    cleanup()
    observe.mockClear()
    await vi.advanceTimersByTimeAsync(20)
    expect(observe).not.toHaveBeenCalled()
  })

  it('lets users load more when IntersectionObserver is unavailable', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    vi.stubGlobal('navigator', {})
    cleanup = initNearbyPage()
    client.callbacks!.setLatestFeatures(
      Array.from({ length: 13 }, (_, index) => vehicle(String(index), -71.05))
    )
    client.callbacks!.onData()
    document.getElementById('nearby-load-more')!.click()
    expect(getUiStoreState().nearbyVehicles).toHaveLength(13)
  })
})
