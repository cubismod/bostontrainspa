import Alpine from 'alpinejs'
import { getConfig } from './config'
import { createNearbyView } from './nearby-view'
import { createVehicleSSE } from './sse'
import { getFeaturesArray, getFreshVehicleFeatures } from './vehicle-features'
import type { VehicleFeature } from './types'
import { getUiStoreState, setSseState } from './ui-store'
import { getCookie, setCookie } from './utils'
import { setInlineNotice } from './notifications'

const FREQUENT_BUSES_COOKIE = 'nearby-frequent-buses'

/** Connect the standalone page to the same nearby view and stream as the map. */
export function initNearbyPage(): () => void {
  const root = document.getElementById('nearby-page')
  const locate = document.getElementById(
    'nearby-locate'
  ) as HTMLButtonElement | null
  const status = document.getElementById('nearby-location-status')
  if (!root || !locate || !status) return () => {}

  let features: VehicleFeature[] = []
  let busFeatures: VehicleFeature[] = []
  const mapVehicleIds = new Set<string>()
  let center = { lat: 42.36565, lng: -71.05236 }
  let disposed = false
  let observationPending = false
  let locationRequest = 0
  const more = document.getElementById(
    'nearby-load-more'
  ) as HTMLButtonElement | null
  const nearby = createNearbyView(
    root,
    () => {
      const combined = new Map(
        [...busFeatures, ...features].map((feature) => [
          String(feature.id),
          feature
        ])
      )
      return Array.from(combined.values())
    },
    (hasMore) => {
      if (more) more.hidden = !hasMore
      if (!hasMore || !more || observationPending) return
      observationPending = true
      // Added rows can leave the button inside the observer's margin, so no
      // new intersection event fires. Recheck after Alpine renders the rows.
      void Alpine.nextTick().then(() => {
        observationPending = false
        if (disposed || document.hidden || more.hidden) return
        observer?.unobserve(more)
        observer?.observe(more)
      })
    },
    (feature) => mapVehicleIds.has(String(feature.id))
  )
  const loadMore = (): void => nearby.loadMore()
  const observer =
    more && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            if (
              !disposed &&
              !document.hidden &&
              entries.some((entry) => entry.isIntersecting)
            ) {
              loadMore()
            }
          },
          { rootMargin: '200px' }
        )
      : null
  if (more) {
    more.addEventListener('click', loadMore)
    observer?.observe(more)
  }
  const config = getConfig()
  const frequentBuses = document.getElementById(
    'nearby-frequent-buses'
  ) as HTMLInputElement | null
  const savedFrequentBuses = getCookie(FREQUENT_BUSES_COOKIE)
  if (
    frequentBuses &&
    (savedFrequentBuses === 'true' || savedFrequentBuses === 'false')
  ) {
    frequentBuses.checked = savedFrequentBuses === 'true'
  }
  const createStream = (
    includeFrequentBuses: boolean
  ): ReturnType<typeof createVehicleSSE> => {
    const params = new URLSearchParams()
    if (config.compressionEnabled) params.set('compress', 'true')
    if (includeFrequentBuses) params.set('frequent_buses', 'true')
    const query = params.size ? `?${params}` : ''
    return createVehicleSSE(`${config.vehiclesUrl}/vehicles/stream${query}`, {
      getFeaturesArray,
      setLatestFeatures: (latest) => {
        if (disposed) return
        if (includeFrequentBuses) {
          if (frequentBuses?.checked) {
            busFeatures = getFreshVehicleFeatures(latest)
          }
        } else {
          features = getFreshVehicleFeatures(latest)
          mapVehicleIds.clear()
          for (const feature of features) mapVehicleIds.add(String(feature.id))
        }
      },
      onData: () => nearby.refresh(),
      onStatusChange: (state) => {
        if (!includeFrequentBuses) setSseState(getUiStoreState(), state)
      }
    })
  }
  const stream = createStream(false)
  let busStream: ReturnType<typeof createVehicleSSE> | null = null
  const changeFrequentBuses = (): void => {
    if (frequentBuses) {
      setCookie(FREQUENT_BUSES_COOKIE, String(frequentBuses.checked))
    }
    busStream?.stop()
    busStream = null
    busFeatures = []
    if (frequentBuses?.checked) {
      busStream = createStream(true)
      busStream.start()
    }
    nearby.refresh()
  }
  frequentBuses?.addEventListener('change', changeFrequentBuses)

  const findLocation = (): void => {
    const request = ++locationRequest
    locate.disabled = true
    setInlineNotice(status, 'Finding your location…', 'info', 'my_location')
    const fallback = (): void => {
      if (disposed || request !== locationRequest) return
      locate.disabled = false
      setInlineNotice(
        status,
        'Central Boston · location unavailable',
        'warning'
      )
      center = { lat: 42.36565, lng: -71.05236 }
      nearby.start(center)
    }
    if (!navigator.geolocation) {
      fallback()
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (disposed || request !== locationRequest) return
        center = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        }
        locate.disabled = false
        setInlineNotice(status, '')
        nearby.start(center)
      },
      fallback,
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    )
  }
  const selectVehicle = (event: MouseEvent): void => {
    const row = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '[data-vehicle-id]'
    )
    const id = row?.dataset.vehicleId
    if (id && !row?.matches(':disabled')) {
      const url = new URL(root.dataset.mapUrl || '../', document.baseURI)
      url.searchParams.set('vehicle', id)
      window.location.assign(url.href)
    }
  }
  const visibilityChanged = (): void => {
    stream.handleVisibilityChange()
    busStream?.handleVisibilityChange()
    if (document.hidden) nearby.stop()
    else nearby.start(center)
  }
  const pause = (): void => {
    nearby.stop()
    stream.stop()
    busStream?.stop()
  }
  const resume = (): void => {
    nearby.start(center)
    stream.start()
    busStream?.start()
  }
  locate.addEventListener('click', findLocation)
  root.addEventListener('click', selectVehicle)
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', resume)
  resume()
  if (frequentBuses?.checked) changeFrequentBuses()
  findLocation()

  return () => {
    disposed = true
    pause()
    observer?.disconnect()
    more?.removeEventListener('click', loadMore)
    frequentBuses?.removeEventListener('change', changeFrequentBuses)
    locate.removeEventListener('click', findLocation)
    root.removeEventListener('click', selectVehicle)
    document.removeEventListener('visibilitychange', visibilityChanged)
    window.removeEventListener('pagehide', pause)
    window.removeEventListener('pageshow', resume)
  }
}
