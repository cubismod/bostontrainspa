import * as L from 'leaflet'
import { initMapSettings } from '../map-settings'
import { initAppThemeControls } from '../app-theme-controls'
import { initUiStore } from '../ui-store'
import { initDialogs, bindDialogTrigger } from '../dialogs'
import { getConfig } from '../config'
import { initStandalonePage } from '../standalone-page'
import {
  getRouteBadgeColor,
  getRouteBadgeHtml,
  getRouteDisplayName,
  return_colors
} from '../utils'
import type { VehicleFeature } from '../types'
import { prefersReducedMotion } from '../accessibility'
import {
  cinematicZoom,
  CinematicZoom,
  downtownZoomBoost,
  type CameraVehicle
} from './camera'
import {
  showNotification,
  dismissNotification,
  setInlineNotice
} from '../notifications'
import {
  createVehicleMotions,
  interpolatePosition,
  type VehicleMotion
} from './interpolation'
import {
  HOUR_MS,
  HISTORY_CHUNK_MS,
  snapshotIndexAt,
  type Snapshot
} from './history'
import {
  HistoryStream,
  historyChunkStart,
  windowSnapshotIndex,
  type HistoryWindow
} from './stream'

export function initTimelapsePage(): () => void {
  initStandalonePage()
  const config = getConfig()
  const element = <T extends HTMLElement>(id: string) => {
    const node = document.getElementById(`timelapse-${id}`)
    if (!node) throw new Error(`Missing timelapse control: ${id}`)
    return node as T
  }
  const notice = element<HTMLDivElement>('notice')
  const retry = element<HTMLButtonElement>('retry')
  const controls = element<HTMLFieldSetElement>('playback')
  const scrubber = element<HTMLInputElement>('scrubber')
  const time = element<HTMLTimeElement>('time')
  const count = element<HTMLSpanElement>('count')
  const play = element<HTMLButtonElement>('play')
  const playIcon = element<HTMLSpanElement>('play-icon')
  const previous = element<HTMLButtonElement>('previous')
  const next = element<HTMLButtonElement>('next')
  const speed = element<HTMLSelectElement>('speed')
  const cinematic = element<HTMLButtonElement>('cinematic')
  const cinematicIcon = element<HTMLSpanElement>('cinematic-icon')
  let cinematicEnabled = true
  const jump = element<HTMLButtonElement>('jump')
  let jumpEnabled = false
  let jumpingVehicle = false
  let trackedPlaybackMs = 0
  let nextTimedJump = 120_000
  let waitingVehicle: string | null = null
  let resumeWhenHistoryArrives = false
  const rangeGuide = element<HTMLDivElement>('range-guide')
  const rangeStart = element<HTMLTimeElement>('range-start')
  const rangeEnd = element<HTMLTimeElement>('range-end')
  const dayTicks = element<HTMLDivElement>('day-ticks')
  let rangeKey = ''
  let rangeTimer: ReturnType<typeof setTimeout> | undefined
  let draggingScrubber = false
  const lifetime = new AbortController()
  let request: AbortController | null = null
  let snapshots: Snapshot[] = []
  let selectedIndex = -1
  let playbackTime = 0
  let playing = false
  let animation = 0
  let lastTick = 0
  const paintInterval = 1000 / 30
  let nextPaint = 0
  let displayedMinute = NaN
  let lastRenderedTime: number | null = null
  let motions: { marker: L.Marker; motion: VehicleMotion }[] = []
  let disposed = false
  const stream = new HistoryStream(config.timelapseUrl, lifetime.signal)
  let currentWindow: HistoryWindow | null = null
  let buffering = false
  let prefetch: AbortController | null = null
  let failedPrefetch: number | null = null
  let seekTimer: ReturnType<typeof setTimeout> | undefined
  let retryTime: number | null = null
  let seekAnimation = 0
  let seekTarget: number | null = null
  let activeSeekChunk: number | null = null
  const markers = new Map<string, L.Marker>()
  let lastFollowPan = 0
  let lastCameraUpdate = -Infinity
  let cameraZooming = false
  const cameraZoom = new CinematicZoom()
  let densityVehicle = ''
  let lastDensityCheck = -Infinity
  let downtownBoost = 0
  let mapBeingDragged = false
  const popupObservations = new Map<
    string,
    { feature: VehicleFeature; timestamp: number }
  >()
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short'
  })
  const formatTime = (timestamp: number) => dateFormat.format(timestamp)
  let reducedMotion = prefersReducedMotion()
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  const updateMotionPreference = () => {
    const next = prefersReducedMotion()
    if (next === reducedMotion) return
    reducedMotion = next
    map.stop()
    if (snapshots.length && !buffering) renderPlayback(true)
  }
  motionPreference.addEventListener('change', updateMotionPreference, {
    signal: lifetime.signal
  })
  const accessibilityObserver = new MutationObserver(updateMotionPreference)
  accessibilityObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class']
  })
  const map = L.map('map', {
    preferCanvas: true,
    zoomSnap: 0.5,
    zoomAnimation: !reducedMotion,
    fadeAnimation: !reducedMotion,
    markerZoomAnimation: !reducedMotion
  }).setView([42.36565, -71.05236], 12)
  map.attributionControl.setPrefix(false)
  const page = document.querySelector<HTMLElement>('.timelapse-page')!
  const attribution = map.attributionControl.getContainer()!
  const syncAttributionHeight = () => {
    page.style.setProperty(
      '--timelapse-attribution-height',
      `${Math.ceil(attribution.getBoundingClientRect().height)}px`
    )
  }
  syncAttributionHeight()
  const attributionObserver =
    typeof ResizeObserver === 'undefined'
      ? undefined
      : new ResizeObserver(syncAttributionHeight)
  attributionObserver?.observe(attribution)
  if (document.getElementById('theme-modal')) {
    initUiStore()
    initAppThemeControls(lifetime.signal)
    initDialogs()
    bindDialogTrigger('theme-button', 'themeOpen')
    bindDialogTrigger('display-button', 'displayOpen')
  }
  const disposeMapSettings = initMapSettings(map, config.mtKey, {
    signal: lifetime.signal
  })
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
    resumeWhenHistoryArrives = false
    cameraZoom.reset()
    cancelAnimationFrame(animation)
    if (cinematicEnabled) map.stop()
    playIcon.textContent = 'play_arrow'
    play.setAttribute('aria-label', 'Play')
  }

  function pauseForInactiveVehicle(id: string): void {
    pause()
    setStatus('')
    showNotification({
      id: 'timelapse-tracking',
      message: `Vehicle ${id} is no longer active. ${jumpEnabled ? 'No other active vehicles are available. ' : ''}Playback paused. Press Play to continue.`,
      kind: 'info'
    })
  }

  function finishTracking(id: string, timed = false): void {
    const candidates = [...markers.entries()].filter(
      ([candidate]) => candidate !== id
    )
    if (timed && candidates.length === 0) return
    if (jumpEnabled && markers.size === 0) {
      waitingVehicle = id
      showNotification({
        id: 'timelapse-tracking',
        message: 'Waiting for active vehicles. Jump will resume automatically.',
        kind: 'info'
      })
      return
    }
    waitingVehicle = null
    if (jumpEnabled && candidates.length > 0) {
      const [nextId, marker] =
        candidates[Math.floor(Math.random() * candidates.length)]
      map.stop()
      lastCameraUpdate = -Infinity
      cameraZoom.reset()
      // Cut to the new vehicle rather than sweeping the map between trips.
      jumpingVehicle = true
      try {
        marker.openPopup()
      } finally {
        jumpingVehicle = false
      }
      showNotification({
        id: 'timelapse-tracking',
        message: timed
          ? `Two minutes tracked. Now tracking vehicle ${nextId}.`
          : `Vehicle ${id} is no longer active. Now tracking vehicle ${nextId}.`,
        kind: 'info'
      })
      return
    }
    pauseForInactiveVehicle(id)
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
      ...((feature.properties.speed ?? 0) > 0
        ? [`Speed: ${feature.properties.speed} mph`]
        : [])
    ]) {
      const line = document.createElement('p')
      line.textContent = text
      content.append(line)
    }
    return content
  }

  function centerOpenPopup(animate = true): void {
    if (cinematicEnabled && !reducedMotion) {
      followCinematic(true)
      return
    }
    for (const marker of markers.values()) {
      if (marker.isPopupOpen()) {
        if (!map.getCenter().equals(marker.getLatLng())) {
          lastFollowPan = performance.now()
          map.panTo(marker.getLatLng(), {
            animate: animate && !reducedMotion,
            duration: 0.35,
            easeLinearity: 0.2
          })
        }
        return
      }
    }
  }

  function* cameraVehicles(): IterableIterator<CameraVehicle> {
    for (const [id, marker] of markers) {
      const position = marker.getLatLng()
      yield {
        id,
        route: popupObservations.get(id)?.feature.properties.route || '',
        position: [position.lat, position.lng]
      }
    }
  }

  function followCinematic(initial = false): void {
    const now = performance.now()
    if (mapBeingDragged || cameraZooming || now < lastCameraUpdate) return
    const elapsed = Math.min(100, Math.max(0, now - lastCameraUpdate))
    lastCameraUpdate = now
    for (const [id, marker] of markers) {
      if (!marker.isPopupOpen()) continue
      const size = map.getSize()
      if (!size.x || !size.y) return
      const snapshot = snapshots[selectedIndex]
      const next = snapshots[selectedIndex + 1]
      const gap = next && snapshot ? next.timestamp - snapshot.timestamp : 0
      const motion = motions.find((entry) => entry.marker === marker)?.motion
      const position = marker.getLatLng()
      if (initial || densityVehicle !== id || now - lastDensityCheck >= 750) {
        downtownBoost = downtownZoomBoost(
          {
            id,
            route: popupObservations.get(id)?.feature.properties.route || '',
            position: [position.lat, position.lng]
          },
          cameraVehicles()
        )
        densityVehicle = id
        lastDensityCheck = now
      }
      const target = cinematicZoom(
        popupObservations.get(id)?.feature.properties.speed,
        motion,
        gap,
        Number(speed.value),
        size.x,
        size.y,
        downtownBoost
      )
      const zoom = Math.max(
        map.getMinZoom(),
        Math.min(
          map.getMaxZoom(),
          playing || initial
            ? cameraZoom.update(
                map.getZoom(),
                target,
                now,
                initial,
                downtownBoost > 0
              )
            : map.getZoom()
        )
      )
      if (initial || zoom !== map.getZoom()) {
        // Change framing once, rather than climbing a ladder of zoom levels.
        // Following resumes after Leaflet finishes the zoom animation.
        map.setView(position, zoom, { animate: playing && !initial })
        return
      }
      const point = map.latLngToContainerPoint(position)
      const safe = L.point(
        Math.max(size.x * 0.3, Math.min(size.x * 0.7, point.x)),
        Math.max(size.y * 0.3, Math.min(size.y * 0.6, point.y))
      )
      const offset = point.subtract(safe)
      if (Math.abs(offset.x) < 1 && Math.abs(offset.y) < 1) return
      if (
        !playing ||
        Math.abs(offset.x) > size.x ||
        Math.abs(offset.y) > size.y
      ) {
        // Seeking and sparse observations can jump miles. Cut directly instead
        // of sweeping the map across the intervening distance.
        map.panTo(position, { animate: false })
        return
      }
      // Follow at the existing paint cadence with a time-based damping factor.
      // No directional look-ahead or restarting pan animations on every tick.
      // Catch up promptly near the edge at fast playback, while retaining
      // gentle damping for small corrections at lower speeds.
      const edgePressure = Math.max(
        Math.abs(offset.x) / (size.x * 0.2),
        Math.abs(offset.y) / (size.y * 0.2)
      )
      const catchUp = Math.min(
        1,
        Math.max(1 - Math.exp(-elapsed / 250), edgePressure)
      )
      map.panBy(offset.multiplyBy(catchUp), { animate: false })
      return
    }
  }

  function followOpenPopup(): void {
    if (cinematicEnabled && !reducedMotion) {
      followCinematic()
      return
    }
    if (mapBeingDragged || performance.now() - lastFollowPan < 500) return
    for (const marker of markers.values()) {
      if (!marker.isPopupOpen()) continue
      const size = map.getSize()
      if (!size.x || !size.y) return
      const point = map.latLngToContainerPoint(marker.getLatLng())
      // Let the vehicle move around most of the map. Nudge the view only when
      // it leaves this broad safe area, instead of locking it to the center.
      const target = L.point(
        Math.max(size.x * 0.2, Math.min(size.x * 0.8, point.x)),
        Math.max(size.y * 0.18, Math.min(size.y * 0.68, point.y))
      )
      const offset = point.subtract(target)
      if (Math.abs(offset.x) < 1 && Math.abs(offset.y) < 1) return
      lastFollowPan = performance.now()
      map.panBy(offset, {
        animate: !reducedMotion,
        duration: 0.35,
        easeLinearity: 0.2
      })
      return
    }
  }

  function renderFrame(index: number, progress: number): void {
    if (index < 0 || !snapshots[index]) return
    selectedIndex = index
    const snapshot = snapshots[index]
    const visible = snapshot.vehicles
    const next = snapshots[index + 1]
    const nextMotions = reducedMotion
      ? []
      : createVehicleMotions(snapshot, next)
    const motionById = new Map(nextMotions.map((motion) => [motion.id, motion]))
    motions = []
    const present = new Set<string>()
    for (const feature of visible) {
      const id = String(feature.id)
      present.add(id)
      const oldRoute = popupObservations.get(id)?.feature.properties.route
      popupObservations.set(id, { feature, timestamp: snapshot.timestamp })
      const [lng, lat] = feature.geometry.coordinates
      const motion = motionById.get(id)
      const position: [number, number] = motion
        ? interpolatePosition(motion, progress)
        : [lat, lng]
      let marker = markers.get(id)
      if (!marker) {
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
        marker = L.marker(position, {
          icon,
          title: `${getRouteDisplayName(feature.properties.route || '')} · Vehicle ${id}`
        })
          .bindPopup(
            () => {
              const observation = popupObservations.get(id)
              return observation
                ? popup(observation.feature, observation.timestamp)
                : ''
            },
            { autoPan: false }
          )
          .addTo(vehicleLayer)
        markers.set(id, marker)
      } else {
        if (!marker.getLatLng().equals(L.latLng(position)))
          marker.setLatLng(position)
        if (feature.properties.route !== oldRoute) {
          const node = marker.getElement()
          const title = `${getRouteDisplayName(feature.properties.route || '')} · Vehicle ${id}`
          marker.options.title = title
          if (node) node.title = title
          const dot = node?.querySelector<HTMLElement>('.timelapse-vehicle-dot')
          if (dot)
            dot.style.backgroundColor = getRouteBadgeColor(
              feature.properties.route || ''
            )
        }
        if (marker.isPopupOpen()) marker.getPopup()?.update()
      }
      if (motion) motions.push({ marker, motion })
    }
    let finishedVehicle: string | null = null
    for (const [id, marker] of markers) {
      if (!present.has(id)) {
        if (playing && marker.isPopupOpen()) finishedVehicle = id
        vehicleLayer.removeLayer(marker)
        markers.delete(id)
        popupObservations.delete(id)
      }
    }
    // All stale markers are gone before choosing from the new observation.
    if (finishedVehicle !== null) finishTracking(finishedVehicle)
    else if (
      playing &&
      jumpEnabled &&
      waitingVehicle !== null &&
      markers.size > 0
    )
      finishTracking(waitingVehicle)
    count.textContent = `${visible.length} vehicles`
  }

  function renderPlayback(force = false, jumped = false): void {
    const index = currentWindow
      ? windowSnapshotIndex(currentWindow, playbackTime)
      : -1
    const snapshot = snapshots[index]
    if (!snapshot) {
      // Keep the last good map (including its open popup) while finding data.
      // Missing recordings are not evidence that a selected vehicle is inactive.
      if (!buffering) void loadAt(playbackTime, playing)
      return
    }
    const next = snapshots[index + 1]
    const progress =
      !reducedMotion && next
        ? (playbackTime - snapshot.timestamp) /
          (next.timestamp - snapshot.timestamp)
        : 0
    if (force || selectedIndex !== index) {
      renderFrame(index, progress)
    } else {
      for (const { marker, motion } of motions) {
        const position = L.latLng(interpolatePosition(motion, progress))
        if (!marker.getLatLng().equals(position)) marker.setLatLng(position)
      }
    }
    if (playing && jumpEnabled && waitingVehicle !== null && markers.size > 0)
      finishTracking(waitingVehicle)
    lastRenderedTime = playbackTime
    if (jumped) centerOpenPopup(false)
    else followOpenPopup()
    updatePlayhead()
  }

  function updatePlayhead(): void {
    const minute = Math.floor(playbackTime / 60_000)
    if (minute !== displayedMinute) {
      displayedMinute = minute
      time.dateTime = new Date(playbackTime).toISOString()
      const label = formatTime(playbackTime)
      time.textContent = label
      scrubber.setAttribute('aria-valuetext', label)
    }
    scrubber.value = String(playbackTime)
    const bounds = stream.bounds
    if (!bounds) return
    updateRangeGuide()
    controls.disabled = false
    scrubber.min = String(bounds.earliest)
    scrubber.max = String(bounds.latest)
    scrubber.disabled = play.disabled = bounds.earliest === bounds.latest
    previous.disabled = playbackTime <= bounds.earliest
    next.disabled = playbackTime >= bounds.latest
  }

  function updateRangeGuide(): void {
    const bounds = stream.bounds
    if (!bounds) return
    const key = `${bounds.earliest}/${bounds.latest}`
    if (key === rangeKey) return
    rangeKey = key
    rangeStart.dateTime = new Date(bounds.earliest).toISOString()
    rangeEnd.dateTime = new Date(bounds.latest).toISOString()
    rangeStart.textContent = formatTime(bounds.earliest)
    rangeEnd.textContent = formatTime(bounds.latest)
    const date = new Date(bounds.earliest)
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() + 1)
    const duration = bounds.latest - bounds.earliest
    const width = Math.max(1, dayTicks.clientWidth)
    const labelGap = 65
    const days = Math.ceil(duration / 86_400_000)
    const labelEvery = Math.max(
      1,
      Math.ceil(days / Math.max(1, width / labelGap))
    )
    const dayFormat = new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric'
    })
    const ticks = document.createDocumentFragment()
    const labelPositions: number[] = []
    let index = 0
    while (date.getTime() < bounds.latest) {
      const position = (date.getTime() - bounds.earliest) / duration
      const tick = document.createElement('span')
      tick.className = 'timelapse-day-tick'
      tick.style.setProperty('--tick-position', `${position * 100}%`)
      if (
        index % labelEvery === 0 &&
        position * width > labelGap / 2 &&
        (1 - position) * width > labelGap / 2
      ) {
        tick.textContent = dayFormat.format(date)
        labelPositions.push(position * width)
      }
      ticks.append(tick)
      // Advance by local calendar days so midnight ticks also work across DST.
      date.setDate(date.getDate() + 1)
      index++
    }
    const intervals = [0.5, 1, 2, 3, 6, 12, 24]
    const pixelsPerHour = duration > 0 ? (width * HOUR_MS) / duration : 0
    const tickHours =
      intervals.find((hours) => hours * pixelsPerHour >= 12) ?? 24
    const labelHours =
      intervals.find((hours) => hours * pixelsPerHour >= labelGap) ?? 24
    const timeFormat = new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit'
    })
    const halfHour = new Date(bounds.earliest)
    halfHour.setMinutes(Math.floor(halfHour.getMinutes() / 30) * 30, 0, 0)
    for (
      let timestamp = halfHour.getTime() + HOUR_MS / 2;
      timestamp < bounds.latest;
      timestamp += HOUR_MS / 2
    ) {
      const instant = new Date(timestamp)
      const hour = instant.getHours() + instant.getMinutes() / 60
      // Local midnights already have their own date labels and longer marks.
      if (hour === 0 || hour % tickHours !== 0) continue
      const position = (timestamp - bounds.earliest) / duration
      const pixels = position * width
      const tick = document.createElement('span')
      tick.className = 'timelapse-time-tick'
      tick.dataset.interval = String(tickHours)
      tick.style.setProperty('--tick-position', `${position * 100}%`)
      if (
        hour % labelHours === 0 &&
        pixels > labelGap / 2 &&
        width - pixels > labelGap / 2 &&
        labelPositions.every(
          (previous) => Math.abs(previous - pixels) >= labelGap
        )
      ) {
        tick.textContent = timeFormat.format(instant)
        labelPositions.push(pixels)
      }
      ticks.append(tick)
    }
    dayTicks.replaceChildren(ticks)
  }

  function showRangeGuide(): void {
    if (!stream.bounds) return
    clearTimeout(rangeTimer)
    rangeGuide.setAttribute('aria-hidden', 'false')
    if (!draggingScrubber)
      rangeTimer = setTimeout(
        () => rangeGuide.setAttribute('aria-hidden', 'true'),
        1400
      )
  }

  function clearMarkers(): void {
    const tracked = playing
      ? [...markers].find(([, marker]) => marker.isPopupOpen())
      : undefined
    if (tracked) pauseForInactiveVehicle(tracked[0])
    vehicleLayer.clearLayers()
    markers.clear()
    popupObservations.clear()
    motions = []
    selectedIndex = -1
    lastRenderedTime = null
  }

  function setStatus(message: string, error = false): void {
    dismissNotification('timelapse-tracking')
    setInlineNotice(
      notice,
      message,
      error ? 'error' : 'info',
      error ? 'error' : 'hourglass_top'
    )
    retry.hidden = !error
  }

  function cancelSeek(): void {
    clearTimeout(seekTimer)
    seekTimer = undefined
    cancelAnimationFrame(seekAnimation)
    seekAnimation = 0
  }

  function startTicking(): void {
    if (!playing || buffering || document.hidden) return
    cameraZoom.reset()
    lastTick = performance.now()
    nextPaint = lastTick
    animation = requestAnimationFrame(tick)
    maybePrefetch()
  }

  function maybePrefetch(neighbor = false): void {
    if (
      (!playing && !neighbor) ||
      buffering ||
      prefetch ||
      !currentWindow ||
      !stream.bounds
    )
      return
    const lead = 90 * 60_000
    let nextChunk = currentWindow.end
    if (!neighbor && stream.hasChunk(nextChunk)) nextChunk += HISTORY_CHUNK_MS
    if (
      nextChunk > stream.bounds.latest ||
      (!neighbor && playbackTime < nextChunk - lead) ||
      stream.hasChunk(nextChunk) ||
      failedPrefetch === nextChunk
    )
      return
    const active = new AbortController()
    prefetch = active
    const start = currentWindow.start
    void stream
      .loadChunk(nextChunk, active.signal, { background: true })
      .then(() => {
        if (
          active.signal.aborted ||
          buffering ||
          currentWindow?.start !== start
        )
          return
        currentWindow = stream.cachedWindow(playbackTime)
        snapshots = currentWindow.snapshots
        renderPlayback(true)
      })
      .catch(() => {
        if (!active.signal.aborted) failedPrefetch = nextChunk
      })
      .finally(() => {
        if (prefetch === active) prefetch = null
        if (!active.signal.aborted && failedPrefetch !== nextChunk)
          maybePrefetch()
      })
  }

  function tick(now: number): void {
    if (!playing || buffering || !stream.bounds) return
    const elapsed = Math.max(0, now - lastTick)
    let selected: string | undefined
    for (const [id, marker] of markers) {
      if (marker.isPopupOpen()) {
        selected = id
        break
      }
    }
    const target = Math.min(
      stream.bounds.latest,
      playbackTime + elapsed * Number(speed.value)
    )
    lastTick = now
    if (currentWindow && !stream.hasChunk(currentWindow.start)) {
      void loadAt(target, true)
      return
    }
    if (
      currentWindow &&
      (target < currentWindow.start || target >= currentWindow.end) &&
      stream.hasChunk(target)
    ) {
      currentWindow = stream.cachedWindow(target)
      snapshots = currentWindow.snapshots
      selectedIndex = -1
    }
    if (
      !currentWindow ||
      target < currentWindow.start ||
      target >= currentWindow.end
    ) {
      void loadAt(target, true)
      return
    }
    playbackTime = target
    if (now >= nextPaint || playbackTime >= stream.bounds.latest) {
      renderPlayback()
      nextPaint +=
        (Math.floor((now - nextPaint) / paintInterval) + 1) * paintInterval
      maybePrefetch()
    }
    if (!buffering && selected && markers.get(selected)?.isPopupOpen()) {
      trackedPlaybackMs += elapsed
      if (
        jumpEnabled &&
        trackedPlaybackMs >= nextTimedJump &&
        playbackTime < stream.bounds.latest
      ) {
        nextTimedJump = trackedPlaybackMs + 1000
        finishTracking(selected, true)
      }
    }
    if (playbackTime >= stream.bounds.latest) {
      pause()
      resumeWhenHistoryArrives =
        jumpEnabled &&
        (waitingVehicle !== null ||
          [...markers.values()].some((marker) => marker.isPopupOpen()))
    } else if (playing && !buffering) animation = requestAnimationFrame(tick)
  }

  async function loadAt(timestamp: number, resume = false): Promise<void> {
    cancelSeek()
    const bounds = stream.bounds
    if (!bounds) return
    cancelAnimationFrame(animation)
    request?.abort()
    if (!resume) {
      pause()
      prefetch?.abort()
      prefetch = null
    }
    const active = new AbortController()
    request = active
    buffering = true
    failedPrefetch = null
    const target = Math.max(bounds.earliest, Math.min(bounds.latest, timestamp))
    retryTime = target
    activeSeekChunk = resume ? null : historyChunkStart(target)
    seekTarget = resume ? null : target
    if (!resume) {
      playbackTime = target
      count.textContent = ''
      updatePlayhead()
    }
    setStatus(resume ? 'Buffering…' : 'Loading positions…')
    try {
      let requestedTime = target
      let resolvedTime = target
      let loaded: HistoryWindow
      for (;;) {
        loaded = await stream.windowAt(requestedTime, active.signal)
        if (active.signal.aborted) return
        resolvedTime = requestedTime
        if (windowSnapshotIndex(loaded, requestedTime) < 0) {
          // Stop prefetching so the serial request queue serves this search first.
          prefetch?.abort()
          prefetch = null
          setStatus('Looking for recorded positions…')
          const later = await stream.nextWindowAt(requestedTime, active.signal)
          if (active.signal.aborted) return
          if (!resume && seekTarget !== null && seekTarget !== requestedTime) {
            requestedTime = seekTarget
            continue
          }
          if (!later) {
            const keepWaiting =
              jumpEnabled &&
              (waitingVehicle !== null ||
                [...markers.values()].some((marker) => marker.isPopupOpen()))
            pause()
            resumeWhenHistoryArrives = keepWaiting
            buffering = false
            controls.removeAttribute('data-seeking')
            if (lastRenderedTime !== null) {
              playbackTime = lastRenderedTime
              count.textContent = `${markers.size} vehicles`
            } else count.textContent = 'No recorded positions'
            setStatus(
              lastRenderedTime !== null
                ? 'No later recorded positions are available.'
                : 'No recorded positions are available in this range.'
            )
            updatePlayhead()
            return
          }
          loaded = later.window
          resolvedTime = later.timestamp
        }
        if (!resume && seekTarget !== null && seekTarget !== requestedTime) {
          requestedTime = seekTarget
          continue
        }
        break
      }
      currentWindow = loaded
      snapshots = loaded.snapshots
      selectedIndex = -1
      playbackTime = resolvedTime
      buffering = false
      controls.removeAttribute('data-seeking')
      setStatus('')
      renderPlayback(true, resolvedTime !== requestedTime)
      if (!snapshots.some((snapshot) => snapshot.timestamp > playbackTime))
        maybePrefetch(true)
      if (playbackTime >= bounds.latest) {
        pause()
        resumeWhenHistoryArrives =
          jumpEnabled &&
          (waitingVehicle !== null ||
            [...markers.values()].some((marker) => marker.isPopupOpen()))
      }
      startTicking()
    } catch (error) {
      if (active.signal.aborted) return
      buffering = false
      pause()
      setStatus(
        error instanceof Error
          ? error.message
          : 'Unable to load positions. Please retry.',
        true
      )
    } finally {
      if (request === active) {
        request = null
        activeSeekChunk = null
        seekTarget = null
      }
    }
  }

  async function initialize(): Promise<void> {
    cancelSeek()
    pause()
    request?.abort()
    prefetch?.abort()
    prefetch = null
    const active = new AbortController()
    request = active
    retryTime = null
    buffering = true
    controls.disabled = true
    clearMarkers()
    setStatus('Finding available history…')
    try {
      const bounds = await stream.initialize(active.signal)
      if (active.signal.aborted) return
      if (!bounds) {
        buffering = false
        setStatus('No vehicle history available yet.', true)
        return
      }
      playbackTime = bounds.earliest
      updatePlayhead()
      await loadAt(bounds.earliest)
    } catch (error) {
      if (active.signal.aborted) return
      buffering = false
      setStatus(
        error instanceof Error
          ? error.message
          : 'Unable to load history. Please retry.',
        true
      )
    } finally {
      if (request === active) request = null
    }
  }

  function paintCachedSeek(): void {
    seekAnimation = 0
    const loaded = stream.cachedWindow(playbackTime)
    const previous = snapshots[selectedIndex]
    const following = snapshots[selectedIndex + 1]
    currentWindow = loaded
    snapshots = loaded.snapshots
    const index = snapshotIndexAt(snapshots, playbackTime)
    const samePair =
      previous === snapshots[index] && following === snapshots[index + 1]
    selectedIndex = samePair ? index : -1
    renderPlayback()
  }

  function seekTime(timestamp: number, immediate = false): void {
    trackedPlaybackMs = 0
    nextTimedJump = 120_000
    waitingVehicle = null
    resumeWhenHistoryArrives = false
    if (!stream.bounds) return
    pause()
    cancelSeek()
    playbackTime = Math.max(
      stream.bounds.earliest,
      Math.min(stream.bounds.latest, timestamp)
    )
    updatePlayhead()
    // Keep a useful download alive as the user moves within its chunk.
    if (
      request &&
      !request.signal.aborted &&
      activeSeekChunk === historyChunkStart(playbackTime)
    ) {
      seekTarget = playbackTime
      retryTime = playbackTime
      return
    }
    request?.abort()
    activeSeekChunk = null
    seekTarget = null
    prefetch?.abort()
    prefetch = null
    if (stream.hasHistory(playbackTime)) {
      buffering = false
      controls.removeAttribute('data-seeking')
      setStatus('')
      if (immediate) {
        paintCachedSeek()
        if (!snapshots.some((frame) => frame.timestamp > playbackTime))
          maybePrefetch(true)
      } else {
        seekAnimation = requestAnimationFrame(paintCachedSeek)
      }
      return
    }
    controls.setAttribute('data-seeking', 'true')
    map.closePopup()
    count.textContent = ''
    setStatus('Loading positions…')
    if (immediate) void loadAt(playbackTime)
    else
      seekTimer = setTimeout(() => {
        seekTimer = undefined
        void loadAt(playbackTime)
      }, 75)
  }

  async function refreshLatest(): Promise<void> {
    if (
      document.hidden ||
      playing ||
      buffering ||
      request ||
      prefetch ||
      !stream.bounds
    )
      return
    const active = new AbortController()
    request = active
    try {
      const previousLatest = stream.bounds.latest
      const changed = await stream.refreshLatest(active.signal)
      if (active.signal.aborted || !changed) return
      updatePlayhead()
      if (resumeWhenHistoryArrives && jumpEnabled) {
        resumeWhenHistoryArrives = false
        playing = true
        playIcon.textContent = 'pause'
        play.setAttribute('aria-label', 'Pause')
        void loadAt(previousLatest + 1, true)
      }
      // Extend the picker using metadata only. Fetch the new positions when
      // the user seeks or plays into them, rather than reloading while idle.
    } catch {
      // A background metadata failure should not interrupt cached playback.
    } finally {
      if (request === active) request = null
    }
  }

  const listen = (
    target: EventTarget,
    event: string,
    handler: EventListener
  ) => {
    target.addEventListener(event, handler, { signal: lifetime.signal })
  }
  listen(play, 'click', () => {
    if (playing) {
      pause()
      return
    }
    if (!stream.bounds || stream.bounds.latest === stream.bounds.earliest)
      return
    if (seekAnimation) {
      cancelAnimationFrame(seekAnimation)
      paintCachedSeek()
    }
    dismissNotification('timelapse-tracking')
    playing = true
    playIcon.textContent = 'pause'
    play.setAttribute('aria-label', 'Pause')
    if (seekTimer !== undefined) {
      clearTimeout(seekTimer)
      seekTimer = undefined
      void loadAt(playbackTime, true)
      return
    }
    if (playbackTime >= stream.bounds.latest) {
      void loadAt(stream.bounds.earliest, true)
    } else if (!buffering) startTicking()
  })
  listen(previous, 'click', () => {
    if (stream.bounds) seekTime(stream.bounds.earliest, true)
  })
  map.on('zoomstart', () => {
    cameraZooming = true
  })
  map.on('zoomend', () => {
    cameraZooming = false
    lastCameraUpdate = performance.now()
  })
  map.on('popupopen', () => {
    trackedPlaybackMs = 0
    nextTimedJump = 120_000
    dismissNotification('timelapse-tracking')
    cameraZoom.reset()
    centerOpenPopup(!jumpingVehicle)
  })
  map.on('popupclose', () => {
    trackedPlaybackMs = 0
    nextTimedJump = 120_000
    if (cinematicEnabled) map.stop()
  })
  listen(cinematic, 'click', () => {
    cinematicEnabled = !cinematicEnabled
    cinematic.setAttribute('aria-pressed', String(cinematicEnabled))
    cinematicIcon.textContent = cinematicEnabled ? 'videocam' : 'videocam_off'
    cinematic.title = cinematicEnabled
      ? 'Cinematic tracking on — select a vehicle to follow'
      : 'Cinematic tracking off'
    map.stop()
    lastCameraUpdate = -Infinity
    cameraZoom.reset()
    centerOpenPopup()
  })
  listen(jump, 'click', () => {
    jumpEnabled = !jumpEnabled
    if (!jumpEnabled) {
      waitingVehicle = null
      resumeWhenHistoryArrives = false
    }
    jump.setAttribute('aria-pressed', String(jumpEnabled))
    jump.title = jumpEnabled
      ? 'Jump on: automatically follow another random active vehicle'
      : 'Jump off: pause when the tracked vehicle becomes inactive'
  })
  map.on('dragstart', () => {
    mapBeingDragged = true
    map.stop()
  })
  map.on('dragend', () => {
    mapBeingDragged = false
    lastFollowPan = performance.now() + 600
    lastCameraUpdate = performance.now() + 600
  })
  listen(next, 'click', () => {
    if (stream.bounds) seekTime(stream.bounds.latest, true)
  })
  listen(scrubber, 'pointerdown', () => {
    pause()
    draggingScrubber = true
    showRangeGuide()
  })
  const finishScrubbing = () => {
    if (!draggingScrubber) return
    draggingScrubber = false
    showRangeGuide()
  }
  listen(window, 'pointerup', finishScrubbing)
  listen(window, 'pointercancel', finishScrubbing)
  listen(scrubber, 'focus', showRangeGuide)
  listen(scrubber, 'input', () => {
    showRangeGuide()
    seekTime(Number(scrubber.value))
  })
  listen(scrubber, 'change', () => seekTime(Number(scrubber.value), true))
  listen(window, 'resize', () => {
    rangeKey = ''
    updateRangeGuide()
  })
  listen(speed, 'change', () => {
    lastTick = performance.now()
    cameraZoom.reset()
    maybePrefetch()
  })
  listen(retry, 'click', () => {
    if (retryTime === null || !stream.bounds) void initialize()
    else void loadAt(retryTime)
  })
  listen(document, 'visibilitychange', () => {
    if (document.hidden) {
      const waiting =
        resumeWhenHistoryArrives ||
        (jumpEnabled &&
          playing &&
          (waitingVehicle !== null ||
            [...markers.values()].some((marker) => marker.isPopupOpen())))
      pause()
      resumeWhenHistoryArrives = waiting
      prefetch?.abort()
      prefetch = null
    } else if (
      resumeWhenHistoryArrives &&
      jumpEnabled &&
      !buffering &&
      stream.bounds &&
      playbackTime < stream.bounds.latest
    ) {
      resumeWhenHistoryArrives = false
      playing = true
      playIcon.textContent = 'pause'
      play.setAttribute('aria-label', 'Pause')
      startTicking()
    } else if (resumeWhenHistoryArrives) void refreshLatest()
  })
  listen(window, 'pagehide', () => {
    pause()
    request?.abort()
    prefetch?.abort()
    cancelSeek()
    clearTimeout(rangeTimer)
  })
  const refreshTimer = setInterval(() => {
    void refreshLatest()
  }, 60_000)
  void loadMap()
  void initialize()

  return () => {
    disposed = true
    dismissNotification('timelapse-tracking')
    pause()
    request?.abort()
    prefetch?.abort()
    cancelSeek()
    clearTimeout(rangeTimer)
    clearInterval(refreshTimer)
    lifetime.abort()
    accessibilityObserver.disconnect()
    attributionObserver?.disconnect()
    page.style.removeProperty('--timelapse-attribution-height')
    disposeMapSettings()
    map.remove()
  }
}
