import * as L from 'leaflet'
import { createOpenStreetMapLayer, mapTilerStyle } from '../base-map'
import { getConfig } from '../config'
import { balanceMapTilerAttribution } from '../map-attribution'
import { getSavedColorMode, getSavedMapStyle } from '../map-preferences'
import { initStandalonePage } from '../standalone-page'
import {
  getRouteBadgeColor,
  getRouteBadgeHtml,
  getRouteDisplayName,
  return_colors
} from '../utils'
import type { VehicleFeature } from '../types'
import {
  HISTORY_DAYS,
  HOUR_MS,
  loadEarliestTimestamp,
  loadHistory,
  localDateTime,
  snapshotIndexAt,
  type Snapshot
} from './history'

export function initTimelapsePage(): () => void {
  initStandalonePage()
  const config = getConfig()
  const element = <T extends HTMLElement>(id: string) => {
    const node = document.getElementById(`timelapse-${id}`)
    if (!node) throw new Error(`Missing timelapse control: ${id}`)
    return node as T
  }
  const form = element<HTMLFormElement>('form')
  const settings = element<HTMLDetailsElement>('settings')
  const startInput = element<HTMLInputElement>('start')
  const duration = element<HTMLSelectElement>('duration')
  const status = element<HTMLParagraphElement>('status')
  const controls = element<HTMLFieldSetElement>('playback')
  const scrubber = element<HTMLInputElement>('scrubber')
  const time = element<HTMLTimeElement>('time')
  const count = element<HTMLSpanElement>('count')
  const play = element<HTMLButtonElement>('play')
  const playIcon = element<HTMLSpanElement>('play-icon')
  const previous = element<HTMLButtonElement>('previous')
  const next = element<HTMLButtonElement>('next')
  const speed = element<HTMLSelectElement>('speed')
  const lifetime = new AbortController()
  let request: AbortController | null = null
  let snapshots: Snapshot[] = []
  let selectedIndex = -1
  let playbackTime = 0
  let playing = false
  let animation = 0
  let lastTick = 0
  let disposed = false
  let earliestStart: number | null = null
  const markers = new Map<string, L.Marker>()
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  })
  const formatTime = (timestamp: number) => dateFormat.format(timestamp)
  const reducedMotion =
    document.documentElement.classList.contains('a11y-reduce-motion')
  const map = L.map('map', {
    preferCanvas: true,
    zoomAnimation: !reducedMotion,
    fadeAnimation: !reducedMotion,
    markerZoomAnimation: !reducedMotion
  }).setView([42.36565, -71.05236], 12)
  map.attributionControl.setPrefix(false)
  const raster = createOpenStreetMapLayer().addTo(map)
  const vehicleLayer = L.layerGroup().addTo(map)
  const shapes = L.geoJSON(undefined, {
    style: (feature) => ({
      color: return_colors(feature?.properties?.route || ''),
      weight: 3,
      opacity: 0.65
    }),
    interactive: false
  }).addTo(map)

  async function loadMap(): Promise<void> {
    const style =
      getSavedMapStyle() || (config.mtKey ? 'basic' : 'openstreetmap')
    if (config.mtKey && style !== 'openstreetmap') {
      try {
        const { MaptilerLayer } = await import('@maptiler/leaflet-maptilersdk')
        if (disposed) return
        const color = getSavedColorMode()
        const dark =
          color === 'dark' ||
          (color !== 'light' &&
            window.matchMedia('(prefers-color-scheme: dark)').matches)
        const layer = new MaptilerLayer({
          apiKey: config.mtKey,
          style: mapTilerStyle(style, dark)
        })
        balanceMapTilerAttribution(layer, map)
        layer.addTo(map)
        raster.remove()
      } catch {
        // The raster map remains usable if WebGL or the SDK is unavailable.
      }
    }
    try {
      const response = await fetch(
        `${config.timelapseUrl.replace(/\/$/, '')}/shapes`,
        { signal: lifetime.signal }
      )
      if (!response.ok) throw new Error('Shapes unavailable')
      const shapeData = await response.json()
      if (disposed || !shapeData) return
      shapes.addData(shapeData)
    } catch {
      // Reference shapes are optional; history playback remains available.
    }
  }

  function pause(): void {
    playing = false
    cancelAnimationFrame(animation)
    playIcon.textContent = 'play_arrow'
    play.setAttribute('aria-label', 'Play')
  }

  function popup(feature: VehicleFeature, timestamp: number): HTMLElement {
    const content = document.createElement('div')
    content.className = 'timelapse-popup'
    // The badge helper escapes feed text; all other feed values use textContent.
    const badge = document.createElement('div')
    badge.innerHTML = getRouteBadgeHtml(feature.properties.route || '')
    content.append(badge)
    for (const text of [
      `Vehicle ${feature.id}`,
      formatTime(timestamp),
      ...(feature.properties.speed !== undefined
        ? [`Speed: ${feature.properties.speed} mph`]
        : [])
    ]) {
      const line = document.createElement('p')
      line.textContent = text
      content.append(line)
    }
    return content
  }

  function renderFrame(index: number): void {
    if (index < 0 || !snapshots[index]) return
    const changed = index !== selectedIndex
    selectedIndex = index
    if (!changed) return
    const snapshot = snapshots[index]
    const visible = snapshot.vehicles
    const present = new Set<string>()
    for (const feature of visible) {
      const id = String(feature.id)
      present.add(id)
      const [lng, lat] = feature.geometry.coordinates
      const dot = document.createElement('span')
      dot.className = 'timelapse-vehicle-dot'
      dot.style.backgroundColor = getRouteBadgeColor(
        feature.properties.route || ''
      )
      dot.setAttribute('aria-hidden', 'true')
      const icon = L.divIcon({
        className: 'timelapse-vehicle-marker',
        html: dot,
        iconSize: [14, 14],
        iconAnchor: [7, 7]
      })
      let marker = markers.get(id)
      if (!marker) {
        marker = L.marker([lat, lng], {
          icon,
          title: `${getRouteDisplayName(feature.properties.route || '')} · Vehicle ${id}`
        })
          .bindPopup(popup(feature, snapshot.timestamp))
          .addTo(vehicleLayer)
        markers.set(id, marker)
      } else {
        marker.setLatLng([lat, lng])
        marker.setIcon(icon)
        marker.setPopupContent(popup(feature, snapshot.timestamp))
      }
    }
    for (const [id, marker] of markers) {
      if (!present.has(id)) {
        vehicleLayer.removeLayer(marker)
        markers.delete(id)
      }
    }
    time.dateTime = new Date(snapshot.timestamp).toISOString()
    time.textContent = formatTime(snapshot.timestamp)
    count.textContent = `${visible.length} vehicles · ${snapshots.length} ${snapshots.length === 1 ? 'snapshot' : 'snapshots'}`
    scrubber.value = String(snapshot.timestamp)
    scrubber.setAttribute(
      'aria-valuetext',
      `${formatTime(snapshot.timestamp)}, snapshot ${index + 1} of ${snapshots.length}`
    )
    previous.disabled = index === 0
    next.disabled = index === snapshots.length - 1
  }

  function tick(now: number): void {
    if (!playing) return
    const end = snapshots[snapshots.length - 1].timestamp
    playbackTime = Math.min(
      end,
      playbackTime + (now - lastTick) * Number(speed.value)
    )
    lastTick = now
    renderFrame(snapshotIndexAt(snapshots, playbackTime))
    if (playbackTime >= end) pause()
    else animation = requestAnimationFrame(tick)
  }

  function seek(index: number): void {
    pause()
    if (!snapshots[index]) return
    playbackTime = snapshots[index].timestamp
    renderFrame(index)
  }

  function resetFrames(): void {
    snapshots = []
    selectedIndex = -1
    vehicleLayer.clearLayers()
    markers.clear()
    controls.disabled = true
    scrubber.value = scrubber.min = scrubber.max = '0'
    scrubber.removeAttribute('aria-valuetext')
    time.textContent = 'Vehicle timelapse'
    time.removeAttribute('datetime')
    count.textContent = ''
  }

  function closeSettings(): void {
    if (!settings.open) return
    settings.open = false
    settings.querySelector('summary')?.focus()
  }

  async function load(
    start = new Date(startInput.value).getTime()
  ): Promise<void> {
    const end = start + Number(duration.value) * HOUR_MS
    const now = Date.now()
    if (
      !Number.isFinite(start) ||
      start >= now ||
      start <
        Math.floor(
          (earliestStart ?? now - HISTORY_DAYS * 24 * HOUR_MS) / 60_000
        ) *
          60_000
    ) {
      status.textContent = 'Choose a start time within the available history.'
      status.dataset.error = 'true'
      status.hidden = false
      return
    }
    request?.abort()
    request = new AbortController()
    const active = request
    pause()
    resetFrames()
    status.dataset.error = 'false'
    status.hidden = false
    status.textContent = 'Loading history…'
    closeSettings()
    form.setAttribute('aria-busy', 'true')
    try {
      const result = await loadHistory(
        config.timelapseUrl,
        start,
        Math.min(end, now),
        active.signal,
        (loaded, total) => {
          status.textContent = `Loading history… ${loaded} of ${total} hourly ranges.`
        }
      )
      if (active.signal.aborted) return
      snapshots = result
      if (!snapshots.length) {
        status.textContent =
          'No snapshots in this range. Choose another time in Settings.'
        return
      }
      const first = snapshots[0].timestamp
      const last = snapshots[snapshots.length - 1].timestamp
      scrubber.min = String(first)
      scrubber.max = String(last)
      controls.disabled = false
      play.disabled = snapshots.length < 2
      scrubber.disabled = snapshots.length < 2
      status.textContent =
        snapshots.length > 1
          ? `${snapshots.length} recorded snapshots loaded.`
          : 'Only one snapshot available. Try a wider range in Settings.'
      status.hidden = true
      seek(0)
    } catch (error) {
      if (active.signal.aborted) return
      status.dataset.error = 'true'
      status.textContent =
        error instanceof Error
          ? error.message
          : 'Unable to load history. Try again.'
    } finally {
      if (request === active) form.removeAttribute('aria-busy')
    }
  }

  async function loadEarliest(): Promise<void> {
    request?.abort()
    const active = new AbortController()
    request = active
    form.setAttribute('aria-busy', 'true')
    status.textContent = 'Finding earliest history…'
    try {
      const timestamp = await loadEarliestTimestamp(
        config.timelapseUrl,
        active.signal
      )
      if (active.signal.aborted) return
      if (timestamp === null) {
        status.textContent =
          'No vehicle history available yet. Try Latest hour later.'
        return
      }
      // Match the minute precision of the input, rounding down so fractional
      // source timestamps and second-rounded snapshot labels stay in range.
      earliestStart = Math.floor(timestamp / 60_000) * 60_000
      startInput.min = localDateTime(earliestStart)
      startInput.value = localDateTime(earliestStart)
      await load(earliestStart)
    } catch (error) {
      if (active.signal.aborted) return
      status.dataset.error = 'true'
      status.hidden = false
      status.textContent =
        error instanceof Error
          ? error.message
          : 'Unable to find earliest history. Try Latest hour.'
    } finally {
      if (request === active) form.removeAttribute('aria-busy')
    }
  }

  function recent(hours = 1): void {
    // Minute precision matches the native datetime-local control.
    const now = Math.floor(Date.now() / 60_000) * 60_000
    startInput.min = localDateTime(
      earliestStart ?? now - HISTORY_DAYS * 24 * HOUR_MS + 60_000
    )
    startInput.max = localDateTime(now)
    startInput.value = localDateTime(
      Math.max(earliestStart ?? -Infinity, now - hours * HOUR_MS)
    )
    duration.value = String(hours)
    void load()
  }

  const listen = (
    target: EventTarget,
    event: string,
    handler: EventListener
  ) => {
    target.addEventListener(event, handler, { signal: lifetime.signal })
  }
  listen(form, 'submit', (event) => {
    event.preventDefault()
    void load()
  })
  listen(element('recent'), 'click', () => recent())
  listen(play, 'click', () => {
    if (playing) {
      pause()
      return
    }
    if (snapshots.length < 2) return
    if (playbackTime >= snapshots[snapshots.length - 1].timestamp) seek(0)
    playing = true
    playIcon.textContent = 'pause'
    play.setAttribute('aria-label', 'Pause')
    lastTick = performance.now()
    animation = requestAnimationFrame(tick)
  })
  listen(previous, 'click', () => seek(selectedIndex - 1))
  listen(next, 'click', () => seek(selectedIndex + 1))
  listen(scrubber, 'input', () =>
    seek(snapshotIndexAt(snapshots, Number(scrubber.value)))
  )
  listen(speed, 'change', () => {
    lastTick = performance.now()
  })
  listen(settings, 'keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Escape') closeSettings()
  })
  listen(document, 'click', (event) => {
    if (event.target instanceof Node && !settings.contains(event.target)) {
      closeSettings()
    }
  })
  listen(document, 'visibilitychange', () => {
    if (document.hidden) pause()
  })
  listen(window, 'pagehide', () => {
    pause()
    request?.abort()
  })
  void loadMap()
  startInput.max = localDateTime(Date.now())
  duration.value = '24'
  void loadEarliest()

  return () => {
    disposed = true
    pause()
    request?.abort()
    lifetime.abort()
    map.remove()
  }
}
