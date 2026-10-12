import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initNearbyPage } from '../nearby-page'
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
vi.mock('../sse', () => ({
  createVehicleSSE: vi.fn((_url, callbacks) => {
    client.callbacks = callbacks
    return client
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
    document.body.innerHTML = `
      <main id="nearby-page"><div id="nearby-list"></div><button id="nearby-load-more" hidden>Load more vehicles</button></main>
      <button id="nearby-locate"></button>
      <p id="nearby-location-status"></p>`
    getUiStoreState().nearbyVehicles = []
  })
  afterEach(() => {
    cleanup?.()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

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
      document.getElementById('nearby-location-status')?.textContent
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
    expect(document.getElementById('nearby-location-status')?.textContent).toBe(
      ''
    )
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
      document.getElementById('nearby-location-status')?.textContent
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
