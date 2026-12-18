import type { AlertView } from './ui-store'
import type { VehicleFeature } from './types'
import type { MapStop } from './stops'
import { getRouteBadgesHtml, getRouteDisplayName, niceStatus } from './utils'
import { getVehicleTypeIcon } from './route-classification'
import { formatHeadsign } from './headsign'
import { toVehicleView } from './nearby-view'
import { fuzzyScore } from './search-match'
import { bindDialogTrigger, closeDialog } from './dialogs'

type SearchResult = {
  kind: 'vehicle' | 'stop' | 'alert'
  id: string
  title: string
  detail: string
  routes: string[]
  icon: string
  stop?: string
  distance?: number
}

export function initSearch(options: {
  getLocation: () => { lat: number; lng: number } | null
  getVehicles: () => VehicleFeature[]
  getStops: () => MapStop[]
  getAlerts: () => AlertView[]
  requestStops: () => void
  onStopsChanged: (listener: () => void) => void
  showStop: (id: string) => boolean
  showVehicle: (id: string) => void
  showAlert: (id: string) => void
}): void {
  const dialog = document.getElementById(
    'search-modal'
  ) as HTMLDialogElement | null
  const input = document.getElementById(
    'search-input'
  ) as HTMLInputElement | null
  const results = document.getElementById('search-results')
  const summary = document.getElementById('search-summary')
  const trigger = document.getElementById('search-button')
  if (!dialog || !input || !results || !trigger) return
  let location: { lat: number; lng: number } | null = null
  const collapsed = new Set<SearchResult['kind']>()
  const render = () => {
    const query = input.value.trim()
    results.replaceChildren()
    if (!query) {
      if (summary) summary.textContent = ''
      results.className = 'search-results'
      return
    }
    const candidates: Array<{ result: SearchResult; score: number }> = []
    for (const feature of options.getVehicles()) {
      if (feature.properties['marker-symbol'] === 'building') continue
      const id = String(feature.id ?? '')
      const route = getRouteDisplayName(feature.properties.route || 'Transit')
      const destination =
        feature.properties.headsign || feature.properties.stop || ''
      const title = destination ? formatHeadsign(destination) : `Vehicle ${id}`
      const view = toVehicleView(feature, location || { lat: 0, lng: 0 }, true)
      const score = fuzzyScore(
        query,
        `${id} ${route} ${title} ${feature.properties.stop || ''} ${feature.properties.last_stop || ''} ${feature.properties.status || ''}`
      )
      if (score !== null)
        candidates.push({
          result: {
            routes: [feature.properties.route || ''],
            icon: getVehicleTypeIcon(feature.properties.route || ''),
            stop: view?.stop
              ? `${view.stopPrefix} ${view.stop}${view.lastStop ? ` from ${view.lastStop}` : ''}`
              : undefined,
            distance: location && view ? view.distance : undefined,
            kind: 'vehicle',
            id,
            title,
            detail: `#${id}${location && view ? ` · ${view.distance.toFixed(1)} mi away` : ''}${view?.stop ? '' : ` · ${niceStatus(feature.properties.status || '')}`}`
          },
          score
        })
    }
    for (const stop of options.getStops()) {
      const score = fuzzyScore(
        query,
        `${stop.attributes.name} ${stop.id} ${stop.routes.join(' ')}`
      )
      if (score !== null)
        candidates.push({
          result: {
            routes: stop.routes,
            icon: 'location_on',
            kind: 'stop',
            id: stop.id,
            title: stop.attributes.name,
            detail: `Stop · ${stop.id}`
          },
          score
        })
    }
    for (const alert of options.getAlerts()) {
      const routeText = alert.routes.map((route) => route.label).join(', ')
      const score = fuzzyScore(
        query,
        `${alert.header} ${alert.effect} ${routeText} ${alert.id}`
      )
      if (score !== null)
        candidates.push({
          result: {
            routes: alert.routes.map((route) => route.id),
            icon: 'warning',
            kind: 'alert',
            id: alert.id,
            title: alert.header,
            detail: `${routeText || 'Systemwide'} · Service alert`
          },
          score
        })
    }
    candidates.sort((a, b) => {
      const relevance = a.score - b.score
      if (relevance) return relevance
      if (
        a.result.kind === 'vehicle' &&
        b.result.kind === 'vehicle' &&
        location
      ) {
        return (
          (a.result.distance ?? Infinity) - (b.result.distance ?? Infinity) ||
          a.result.title.localeCompare(b.result.title)
        )
      }
      return (
        a.result.kind.localeCompare(b.result.kind) ||
        a.result.title.localeCompare(b.result.title)
      )
    })
    const visible = (['vehicle', 'stop', 'alert'] as const).flatMap((kind) =>
      candidates.filter(({ result }) => result.kind === kind).slice(0, 30)
    )
    results.className = 'search-results'
    if (summary) summary.textContent = `${candidates.length} results`
    if (!candidates.length) {
      results.textContent =
        'No matches found. Try a route, destination, or stop name.'
      results.className = 'search-empty'
      return
    }
    const groups = new Map<SearchResult['kind'], HTMLElement>()
    for (const kind of ['vehicle', 'stop', 'alert'] as const) {
      const matches = visible.filter(({ result }) => result.kind === kind)
      if (!matches.length) continue
      const section = document.createElement('details')
      section.className = 'search-group'
      section.dataset.searchKind = kind
      section.open = !collapsed.has(kind)
      section.addEventListener('toggle', () => {
        if (section.open) collapsed.delete(kind)
        else collapsed.add(kind)
      })
      const heading = document.createElement('summary')
      heading.className = 'search-group-heading'
      heading.textContent = `${kind === 'vehicle' ? 'Vehicles' : kind === 'stop' ? 'Stops' : 'Service alerts'} · ${matches.length}`
      const chevron = document.createElement('span')
      chevron.className = 'material-symbols-rounded search-group-chevron'
      chevron.setAttribute('aria-hidden', 'true')
      chevron.textContent = 'expand_more'
      heading.append(chevron)
      const list = document.createElement('div')
      list.className = 'search-group-results'
      section.append(heading, list)
      groups.set(kind, list)
      results.append(section)
    }
    for (const { result } of visible) {
      const row = document.createElement('div')
      row.className = 'app-alert-card search-result'
      const icon = document.createElement('span')
      icon.className = 'material-symbols-rounded search-result-icon'
      icon.textContent = result.icon
      icon.setAttribute('aria-hidden', 'true')
      const copy = document.createElement('div')
      copy.className = 'search-result-copy'
      const title = document.createElement('button')
      title.type = 'button'
      title.className = 'search-result-select'
      title.textContent = result.title
      title.setAttribute(
        'aria-label',
        `${result.routes.map(getRouteDisplayName).join(', ')}. ${result.title}. ${result.detail}${result.stop ? `. ${result.stop}` : ''}`
      )
      const detail = document.createElement('span')
      detail.textContent = result.detail
      const badges = document.createElement('div')
      badges.className = 'route-badges search-route-badges'
      badges.innerHTML = getRouteBadgesHtml(result.routes)
      const heading = document.createElement('div')
      heading.className = 'search-result-heading'
      heading.append(badges, title)
      copy.append(heading, detail)
      if (result.stop) {
        const stop = document.createElement('span')
        stop.className = 'app-nearby-stop-name search-vehicle-stop'
        stop.textContent = result.stop
        copy.insertBefore(stop, detail)
      }
      row.append(icon, copy)
      title.addEventListener('click', () => {
        if (result.kind === 'stop') {
          if (options.showStop(result.id)) closeDialog('searchOpen')
          return
        }
        closeDialog('searchOpen')
        if (result.kind === 'vehicle') options.showVehicle(result.id)
        if (result.kind === 'alert') options.showAlert(result.id)
      })
      groups.get(result.kind)?.append(row)
    }
  }
  options.onStopsChanged(() => {
    if (dialog.open) render()
  })
  bindDialogTrigger('search-button', 'searchOpen', () => {
    location = options.getLocation()
    if (!location && navigator.permissions && navigator.geolocation) {
      void navigator.permissions
        .query({ name: 'geolocation' })
        .then((permission) => {
          if (permission.state !== 'granted') return
          navigator.geolocation.getCurrentPosition(
            (position) => {
              location = {
                lat: position.coords.latitude,
                lng: position.coords.longitude
              }
              if (dialog.open) render()
            },
            () => {},
            { maximumAge: 30000, timeout: 10000 }
          )
        })
        .catch(() => {})
    }
    options.requestStops()
    render()
    input.focus()
  })
  input.addEventListener('input', render)
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter')
      (
        Array.from(results.querySelectorAll<HTMLDetailsElement>('details'))
          .find((group) => group.open)
          ?.querySelector('button') as HTMLButtonElement | null
      )?.click()
  })
}
