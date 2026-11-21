import * as L from 'leaflet'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildStopPopup,
  createStopsLayer,
  getStopVehicles,
  type MapStop
} from '../stops'
import { getSavedStops, saveStops } from '../map-preferences'
import type { VehicleFeature } from '../types'

const stop: MapStop = {
  id: 'place-pktrm',
  attributes: { name: 'Park Street', latitude: 42.356, longitude: -71.062 },
  routes: ['Red', 'Green-B']
}

function vehicle(id: string, route: string, lng = -71.062): VehicleFeature {
  return {
    id,
    geometry: { type: 'Point', coordinates: [lng, 42.356] },
    properties: {
      route,
      headsign: 'Alewife',
      stop: 'Park Street',
      parent_stop_id: 'place-pktrm',
      stop_eta: '2 minutes',
      status: 'IN_TRANSIT_TO'
    }
  }
}

let map: L.Map | undefined
function setup(
  isRouteVisible = (_route: string) => true,
  getFeatures = () => [vehicle('R1', 'Red')]
) {
  const host = document.createElement('div')
  document.body.append(host)
  Object.defineProperties(host, {
    clientWidth: { value: 800 },
    clientHeight: { value: 600 }
  })
  map = L.map(host)
  map.setView([42.356, -71.062], 14)
  const onStatus = vi.fn()
  const layer = createStopsLayer({
    map,
    baseUrl: 'https://example.com',
    getFeatures,
    isRouteVisible,
    onStatus
  })
  const markers = () => {
    const result: L.Marker[] = []
    map!.eachLayer((item) => {
      if (item instanceof L.Marker) result.push(item)
    })
    return result
  }
  return { layer, onStatus, markers }
}

function stopRequests() {
  return vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => String(url).includes('/stops/'))
}

async function settle() {
  await vi.waitFor(() =>
    expect(
      vi
        .mocked(fetch)
        .mock.settledResults.every((result) => result.type === 'fulfilled')
    ).toBe(true)
  )
  await new Promise<void>((resolve) => L.Util.requestAnimFrame(() => resolve()))
}

afterEach(() => {
  map?.remove()
  map = undefined
  document.body.replaceChildren()
  document.cookie = ''
  vi.unstubAllGlobals()
})

describe('stop nearby vehicles', () => {
  it('filters to serving routes, ranks by distance and uses nearby ETA rules', () => {
    const results = getStopVehicles(stop, [
      vehicle('far', 'Red', -71.12),
      vehicle('wrong-line', 'Orange'),
      vehicle('near', 'Green-B'),
      vehicle('wrong-branch', 'Green-E')
    ])
    expect(results.map((item) => item.id)).toEqual(['near', 'far'])
    expect(results[0].stopEta).toBe('2 min')
    expect(results[0].stop).toBe('Park Street')
  })

  it('labels next-stop ETAs and treats feed text as text', () => {
    const malicious = vehicle('R1', 'Red')
    malicious.properties.headsign = '<img src=x onerror=alert(1)>'
    const root = buildStopPopup(stop, [malicious])
    expect(root.querySelector('h2')?.textContent).toBe('Park Street')
    expect(root.querySelectorAll('.route-badge')).toHaveLength(2)
    expect(root.querySelector('img')).toBeNull()
    expect(root.textContent).toContain('Arriving · 2 min')
  })

  it('matches current or next station IDs and excludes other stops and unknown statuses', () => {
    const stopped = vehicle('stopped', 'Red')
    stopped.properties.status = 'STOPPED_AT'
    stopped.properties.stop_id = '70075'
    const arriving = vehicle('arriving', 'Red')
    arriving.properties.status = 'INCOMING_AT'
    const elsewhere = vehicle('elsewhere', 'Red')
    elsewhere.properties.parent_stop_id = 'place-davis'
    const unknown = vehicle('unknown', 'Red')
    unknown.properties.status = ''
    expect(
      getStopVehicles(stop, [stopped, arriving, elsewhere, unknown]).map(
        (item) => item.id
      )
    ).toEqual(['stopped', 'arriving'])
  })

  it('uses exact stop IDs or name fallback only when station IDs are unavailable', () => {
    const exact = vehicle('exact', 'Red')
    exact.properties.stop_id = stop.id
    exact.properties.parent_stop_id = null
    exact.properties.stop = 'Different display name'
    const legacy = vehicle('legacy', 'Red')
    legacy.properties.parent_stop_id = null
    legacy.properties.stop_id = '70075'
    legacy.properties.stop = ' park   street '
    const partial = vehicle('partial', 'Red')
    partial.properties.parent_stop_id = null
    partial.properties.stop = 'Park Street East'
    expect(
      getStopVehicles(stop, [exact, legacy, partial]).map((item) => item.id)
    ).toEqual(['exact', 'legacy'])
  })

  it('highlights stopped and arriving vehicles with icons and opens selected vehicles', () => {
    const stopped = vehicle('stopped', 'Red')
    stopped.properties.status = 'STOPPED_AT'
    const arriving = vehicle('arriving', 'Red')
    arriving.properties.status = 'INCOMING_AT'
    const select = vi.fn()
    const root = buildStopPopup(stop, [stopped, arriving], select)
    const buttons = root.querySelectorAll<HTMLButtonElement>('button')
    expect(buttons[0].textContent).toContain('Stopped')
    expect(buttons[0].textContent).not.toContain('2 min')
    expect(buttons[1].textContent).toContain('Arriving · 2 min')
    expect(
      root.querySelectorAll('.stop-popup-status [aria-hidden="true"]')
    ).toHaveLength(2)
    buttons[0].click()
    expect(select).toHaveBeenCalledWith('stopped')
    buttons[1].click()
    expect(select).toHaveBeenLastCalledWith('arriving')
  })

  it('shows only one status when the ETA is already Arriving', () => {
    const arriving = vehicle('arriving', 'Red')
    arriving.properties.status = 'INCOMING_AT'
    arriving.properties.stop_eta = '13 seconds'
    const root = buildStopPopup(stop, [arriving])
    expect(
      root.querySelector('.stop-popup-status > span:last-child')?.textContent
    ).toBe('Arriving')
    expect(root.querySelector('button')?.getAttribute('aria-label')).toMatch(
      /^Arriving\. View/
    )
  })

  it('shows only the stop name when empty and limits long vehicle lists', () => {
    expect(buildStopPopup(stop, [vehicle('O1', 'Orange')]).textContent).toBe(
      'Park Street'
    )
    expect(
      getStopVehicles(
        stop,
        Array.from({ length: 10 }, (_, i) => vehicle(String(i), 'Red'))
      )
    ).toHaveLength(6)
  })
})

describe('stop layer lifecycle', () => {
  it('updates alert badges and details on the same stop marker and stops refreshing when disabled', async () => {
    let active = true
    const highAlert = {
      id: 'severe',
      attributes: {
        header: 'Service suspended.',
        effect: 'SUSPENSION',
        severity: 8,
        informed_entity: [
          { stop: 'platform', route: 'Red' },
          { stop: stop.id, route: 'Red' }
        ]
      }
    }
    const lowAlert = {
      ...highAlert,
      id: 'advisory',
      attributes: {
        ...highAlert.attributes,
        severity: 3,
        header: 'Boarding location has changed.'
      }
    }
    const premiumParkingAlert = {
      ...highAlert,
      id: 'premium-parking',
      attributes: {
        ...highAlert.attributes,
        header:
          'Oak Grove Station notice: Premium parking is available at this location.'
      }
    }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          json: async () => ({
            data: url.endsWith('/alerts')
              ? active
                ? [highAlert, lowAlert]
                : [lowAlert, premiumParkingAlert]
              : [stop]
          })
        })
      )
    )
    const feature = vehicle('R1', 'Red')
    feature.properties.stop_id = 'platform'
    const { layer, markers } = setup(
      () => true,
      () => [feature]
    )
    let refresh = () => {}
    const nativeSetInterval = globalThis.setInterval
    const interval = vi
      .spyOn(globalThis, 'setInterval')
      .mockImplementation((callback, delay, ...args) => {
        if (delay !== 60_000) return nativeSetInterval(callback, delay, ...args)
        refresh = callback as () => void
        return 123 as unknown as ReturnType<typeof setInterval>
      })
    const clear = vi.spyOn(globalThis, 'clearInterval')
    layer.addRoutes(['Red'])
    expect(fetch).not.toHaveBeenCalled()
    layer.setEnabled(true)
    await settle()
    layer.syncVisibility()
    await vi.waitFor(() =>
      expect(
        markers()[0]?.getElement()?.querySelector('.stop-marker-warning')
      ).toBeTruthy()
    )
    const marker = markers()[0]
    expect(markers()).toHaveLength(1)
    expect(marker.getElement()?.getAttribute('aria-label')).toContain(
      '1 high severity alert'
    )
    marker.openPopup()
    expect(marker.getPopup()?.getElement()?.textContent).toContain(
      'Service suspended.'
    )
    expect(marker.getPopup()?.getElement()?.textContent).toContain('2 min')
    expect(marker.getPopup()?.getElement()?.textContent).toContain(
      'Boarding location has changed.'
    )
    active = false
    refresh()
    await vi.waitFor(() =>
      expect(
        marker.getElement()?.querySelector('.stop-marker-warning')
      ).toBeNull()
    )
    expect(markers()[0]).toBe(marker)
    expect(
      marker.getElement()?.querySelector('.stop-marker-warning')
    ).toBeNull()
    expect(marker.getPopup()?.getElement()?.textContent).not.toContain(
      'Service suspended.'
    )
    expect(marker.getPopup()?.getElement()?.textContent).toContain(
      'Boarding location has changed.'
    )
    expect(marker.getPopup()?.getElement()?.textContent).toContain(
      'Premium parking is available at this location.'
    )
    expect(
      marker
        .getPopup()
        ?.getElement()
        ?.querySelectorAll('.alert-stop-popup-item--high')
    ).toHaveLength(0)
    layer.setEnabled(false)
    const requests = vi.mocked(fetch).mock.calls.length
    expect(clear).toHaveBeenCalledWith(123)
    refresh()
    await Promise.resolve()
    expect(fetch).toHaveBeenCalledTimes(requests)
    expect(markers()).toHaveLength(0)
    interval.mockRestore()
    clear.mockRestore()
  })

  it('shows lower severity alerts on a search-selected stop while the stop layer is off', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          json: async () => ({
            data: url.endsWith('/alerts')
              ? [
                  {
                    id: 'advisory',
                    attributes: {
                      severity: 2,
                      header: 'Boarding location has changed.',
                      informed_entity: [{ stop: stop.id }]
                    }
                  }
                ]
              : [stop]
          })
        })
      )
    )
    const { layer, markers } = setup()
    layer.addRoutes(['Red'])
    layer.requestStops()
    await settle()
    expect(layer.showStop(stop.id)).toBe(true)
    await vi.waitFor(() =>
      expect(markers()[0].getPopup()?.getElement()?.textContent).toContain(
        'Boarding location has changed.'
      )
    )
    expect(markers()).toHaveLength(1)
    expect(
      markers()[0].getElement()?.querySelector('.stop-marker-warning')
    ).toBeNull()
    expect(getSavedStops()).toBe(false)
  })

  it('searches hidden routes and opens their stops without enabling their layers', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const { layer, markers } = setup(() => false)
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    expect(stopRequests()).toHaveLength(0)
    layer.requestStops()
    await settle()
    expect(fetch).toHaveBeenCalledWith('https://example.com/stops/Red')
    expect(markers()).toHaveLength(0)
    expect(layer.showStop(stop.id)).toBe(true)
    expect(markers()).toHaveLength(1)
    expect(markers()[0].isPopupOpen()).toBe(true)
    expect(markers()[0].getElement()?.getAttribute('aria-label')).toContain(
      'Red Line'
    )
    markers()[0].closePopup()
    layer.syncVisibility()
    expect(markers()).toHaveLength(0)
  })

  it('shows only the selected stop with Stops off, then removes it on close', async () => {
    const other = {
      ...stop,
      id: 'place-other',
      attributes: { ...stop.attributes, latitude: 42.3561 }
    }
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [stop, other] })
      })
    )
    const { layer, markers } = setup()
    saveStops(false)
    layer.setEnabled(false)
    layer.addRoutes(['Red'])
    layer.requestStops()
    await settle()
    expect(layer.showStop(stop.id)).toBe(true)
    layer.syncVisibility()
    expect(markers()).toHaveLength(1)
    expect(markers()[0].isPopupOpen()).toBe(true)
    expect(getSavedStops()).toBe(false)
    const first = markers()[0]
    expect(layer.showStop(other.id)).toBe(true)
    layer.syncVisibility()
    expect(markers()).toHaveLength(1)
    expect(markers()[0]).not.toBe(first)
    markers()[0].closePopup()
    layer.syncVisibility()
    expect(markers()).toHaveLength(0)
    expect(map!.getPane('stops')!.inert).toBe(true)
    expect(getSavedStops()).toBe(false)
  })

  it('can turn off stops while a search-selected popup is open', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const { layer, markers } = setup()
    layer.addRoutes(['Red'])
    layer.requestStops()
    await settle()
    layer.showStop(stop.id)
    expect(markers()[0].isPopupOpen()).toBe(true)
    layer.setEnabled(false)
    expect(markers()).toHaveLength(0)
  })

  it.each([false, true])(
    'loads search stops at low zoom with the stop layer enabled=%s and notifies results',
    async (enabled) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ data: [stop] })
        })
      )
      const { layer, markers } = setup()
      map!.setZoom(12)
      layer.setEnabled(enabled)
      layer.addRoutes(['Red'])
      const changed = vi.fn()
      layer.onStopsChanged(changed)
      expect(stopRequests()).toHaveLength(0)
      layer.requestStops()
      await settle()
      expect(fetch).toHaveBeenCalledWith('https://example.com/stops/Red')
      expect(layer.getStops()).toEqual([{ ...stop, routes: ['Red'] }])
      expect(changed).toHaveBeenCalled()
      expect(markers()).toHaveLength(0)
    }
  )

  it('loads lazily, merges shared stops, skips null coordinates and reuses cached requests', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [
            stop,
            {
              id: 'invalid',
              attributes: { name: 'Invalid', latitude: null, longitude: null }
            }
          ]
        })
      })
    )
    const { layer, markers } = setup()
    layer.addRoutes(['Red', 'Green-B'])
    expect(stopRequests()).toHaveLength(0)
    layer.setEnabled(true)
    await settle()
    expect(stopRequests()).toHaveLength(2)
    expect(fetch).toHaveBeenCalledWith('https://example.com/stops/Red')
    expect(markers()).toHaveLength(1)
    expect(markers()[0].getElement()?.getAttribute('aria-label')).toContain(
      'Red Line, Green Line B'
    )
    markers()[0].openPopup()
    expect(markers()[0].getPopup()?.getElement()?.textContent).toContain(
      '2 min'
    )
    layer.setEnabled(false)
    expect(markers()).toHaveLength(0)
    layer.setEnabled(true)
    await settle()
    expect(stopRequests()).toHaveLength(2)
    expect(markers()).toHaveLength(1)
  })

  it('mounts only nearby stops, reuses icons, and restores culled stops when panning', async () => {
    const nearby = Array.from({ length: 20 }, (_, i) => ({
      ...stop,
      id: `near-${i}`,
      attributes: { ...stop.attributes, latitude: 42.356 + i * 0.00001 }
    }))
    const distant = Array.from({ length: 480 }, (_, i) => ({
      ...stop,
      id: `far-${i}`,
      attributes: { ...stop.attributes, latitude: 42.8 + i * 0.00001 }
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [...nearby, ...distant] })
      })
    )
    const { layer, markers } = setup()
    layer.addRoutes(['Green-B'])
    layer.setEnabled(true)
    await settle()
    expect(markers()).toHaveLength(20)
    expect(document.querySelectorAll('.stop-marker')).toHaveLength(20)
    expect(new Set(markers().map((marker) => marker.getIcon())).size).toBe(1)
    const first = markers()[0]
    const setIcon = vi.spyOn(first, 'setIcon')
    const setPosition = vi.spyOn(first, 'setLatLng')
    layer.syncVisibility()
    expect(setIcon).not.toHaveBeenCalled()
    expect(setPosition).not.toHaveBeenCalled()
    map!.setView([42.802, -71.062], 14, { animate: false })
    await settle()
    expect(markers()).toHaveLength(480)
    expect(map!.hasLayer(first)).toBe(false)
    map!.setView([42.356, -71.062], 14, { animate: false })
    await settle()
    expect(markers()).toHaveLength(20)
    expect(map!.hasLayer(first)).toBe(true)
  })

  it('does not rebuild unchanged popup content and updates changed vehicle details', async () => {
    const current = vehicle('R1', 'Red')
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const { layer, markers } = setup(undefined, () => [current])
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    await settle()
    markers()[0].openPopup()
    const content = markers()[0]
      .getPopup()!
      .getElement()!
      .querySelector<HTMLElement>('.popup-content-shell')!
    const replace = vi.spyOn(content, 'replaceChildren')
    for (let i = 0; i < 20; i++) layer.refreshPopup()
    expect(replace).not.toHaveBeenCalled()
    current.properties.headsign = 'Braintree'
    layer.refreshPopup()
    expect(replace).toHaveBeenCalledTimes(1)
    expect(content.textContent).toContain('Red Line to Braintree')
  })

  it('keeps commuter rail line details expanded and focused during live popup updates', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const current = vehicle('R1', 'Red')
    const { layer, markers } = setup(undefined, () => [current])
    layer.addRoutes(['Red', 'CR-Fairmount', 'CR-Needham', 'CR-Worcester'])
    layer.setEnabled(true)
    await settle()
    markers()[0].openPopup()
    const popup = markers()[0].getPopup()!.getElement()!
    const summary = popup.querySelector('summary')!
    summary.click()
    summary.focus()
    current.properties.headsign = 'Braintree'
    layer.refreshPopup()
    expect(popup.querySelector('details')?.open).toBe(true)
    expect(document.activeElement).toBe(popup.querySelector('summary'))
  })

  it('realigns loaded markers when route geometry arrives and preserves station data', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const { layer, markers } = setup()
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    await settle()
    expect(markers()[0].getLatLng().lat).toBe(stop.attributes.latitude)
    layer.setShapes([
      {
        properties: { route: 'Red' },
        geometry: {
          type: 'LineString',
          coordinates: [
            [-71.07, 42.3561],
            [-71.05, 42.3561]
          ]
        }
      }
    ])
    expect(markers()[0].getLatLng().lat).toBeCloseTo(42.3561, 7)
    expect(stop.attributes.latitude).toBe(42.356)
  })

  it('follows route visibility and keeps in-flight responses hidden after disabling', async () => {
    let visible = false
    let respond!: (value: unknown) => void
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        url.endsWith('/alerts')
          ? Promise.resolve({ ok: true, json: async () => ({ data: [] }) })
          : new Promise((resolve) => {
              respond = resolve
            })
      )
    )
    const { layer, markers } = setup(() => visible)
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    expect(stopRequests()).toHaveLength(0)
    visible = true
    layer.syncVisibility()
    expect(stopRequests()).toHaveLength(1)
    layer.setEnabled(false)
    respond({ ok: true, json: async () => ({ data: [stop] }) })
    await settle()
    expect(markers()).toHaveLength(0)
    layer.setEnabled(true)
    expect(markers()).toHaveLength(1)
    visible = false
    layer.syncVisibility()
    expect(markers()).toHaveLength(0)
  })

  it('reports failed requests and retries them when re-enabled', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          url.endsWith('/alerts')
            ? { ok: true, json: async () => ({ data: [] }) }
            : stopRequests().length === 1
              ? { ok: false, status: 502 }
              : { ok: true, json: async () => ({ data: [stop] }) }
        )
      )
    )
    const { layer, onStatus, markers } = setup()
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    await settle()
    expect(onStatus).toHaveBeenLastCalledWith(
      expect.stringContaining('could not load')
    )
    layer.setEnabled(false)
    layer.setEnabled(true)
    await settle()
    expect(markers()).toHaveLength(1)
    expect(onStatus).toHaveBeenLastCalledWith('')
    vi.restoreAllMocks()
  })

  it('loads on zoom-in and gradually fades markers out without invisible interaction targets', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue({ ok: true, json: async () => ({ data: [stop] }) })
    )
    const { layer, markers } = setup()
    map!.setZoom(13, { animate: false })
    layer.addRoutes(['Red'])
    layer.setEnabled(true)
    const pane = map!.getPane('stops')!
    expect(stopRequests()).toHaveLength(0)
    expect(pane.style.getPropertyValue('--stop-opacity')).toBe('0')
    expect(pane.inert).toBe(true)
    map!.setZoom(15, { animate: false })
    await settle()
    expect(markers()).toHaveLength(1)
    expect(pane.style.getPropertyValue('--stop-opacity')).toBe('1')
    expect(pane.inert).toBe(false)
    map!.setZoom(14, { animate: false })
    expect(pane.style.getPropertyValue('--stop-opacity')).toBe('0.5')
    markers()[0].openPopup()
    map!.setZoom(13, { animate: false })
    expect(pane.style.getPropertyValue('--stop-opacity')).toBe('0')
    expect(pane.dataset.hidden).toBe('true')
    expect(pane.inert).toBe(true)
    expect(markers()[0].isPopupOpen()).toBe(false)
    layer.setEnabled(false)
    map!.setZoom(16, { animate: false })
    expect(markers()).toHaveLength(0)
    expect(pane.inert).toBe(true)
  })

  it('defaults to disabled and persists the stop setting', () => {
    expect(getSavedStops()).toBe(false)
    saveStops(true)
    expect(getSavedStops()).toBe(true)
    saveStops(false)
    expect(getSavedStops()).toBe(false)
  })
})
