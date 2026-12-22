import { isBusRoute } from './route-classification'

export function setCookie(
  name: string,
  value: string,
  days: number = 365
): void {
  const expires = new Date()
  expires.setTime(expires.getTime() + days * 24 * 60 * 60 * 1000)
  document.cookie = `${name}=${value};expires=${expires.toUTCString()};path=/`
}

export function getCookie(name: string): string | null {
  const nameEQ = name + '='
  const ca = document.cookie.split(';')
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i]
    while (c.charAt(0) === ' ') c = c.substring(1, c.length)
    if (c.indexOf(nameEQ) === 0) return c.substring(nameEQ.length, c.length)
  }
  return null
}

export function niceStatus(status: string): string {
  if (status === 'INCOMING_AT') {
    return 'Arriving'
  }
  if (status === 'IN_TRANSIT_TO') {
    return 'In Transit'
  }
  if (status === 'STOPPED_AT') {
    return 'Stopped'
  }
  return status
}

export const FERRY_COLOR = '#0066FF'

export function isFerryRoute(route?: string): boolean {
  return Boolean(route?.startsWith('Boat'))
}

/**
 * Resolve a vehicle's display color. Ferry routes always use the app's ferry
 * color, even when the feed supplies MBTA's official aqua as `marker-color`.
 */
export function getVehicleColor(properties: {
  'marker-color'?: string
  route?: string
}): string {
  const route = properties.route || ''
  return isFerryRoute(route)
    ? FERRY_COLOR
    : properties['marker-color'] || return_colors(route)
}

export function return_colors(route: string): string {
  if (route.startsWith('Green')) {
    return '#008150'
  }
  if (route.startsWith('Blue')) {
    return '#2F5DA6'
  }
  if (route.startsWith('CR')) {
    return '#7B388C'
  }
  if (route.startsWith('Red') || route.startsWith('Mattapan')) {
    return '#FA2D27'
  }
  if (route.startsWith('Orange')) {
    return '#FD8A03'
  }
  if (
    route.startsWith('74') ||
    route.startsWith('75') ||
    route.startsWith('SL')
  ) {
    return '#9A9C9D'
  }
  if (isFerryRoute(route)) {
    return FERRY_COLOR
  }
  return '#3e2426'
}

const FERRY_ROUTE_NAMES: Record<string, string> = {
  'Boat-F1': 'Hingham Ferry',
  'Boat-F2H': 'Hingham/Hull Ferry',
  'Boat-F4': 'Charlestown Ferry',
  'Boat-F6': 'Winthrop Ferry',
  'Boat-F7': 'Quincy Ferry',
  'Boat-F10': 'Harbor Loop Ferry',
  'Boat-EastBoston': 'East Boston Ferry',
  'Boat-Lynn': 'Lynn Ferry'
}

const LINE_ROUTE_NAMES: Record<string, string> = {
  Red: 'Red Line',
  Blue: 'Blue Line',
  Orange: 'Orange Line',
  Mattapan: 'Mattapan Line',
  Green: 'Green Line',
  'Green-B': 'Green Line B',
  'Green-C': 'Green Line C',
  'Green-D': 'Green Line D',
  'Green-E': 'Green Line E',
  'CR-Fairmount': 'Fairmount Line',
  'CR-NewBedford': 'Fall River/New Bedford Line',
  'CR-Fitchburg': 'Fitchburg Line',
  'CR-Worcester': 'Framingham/Worcester Line',
  'CR-Franklin': 'Franklin/Foxboro Line',
  'CR-Greenbush': 'Greenbush Line',
  'CR-Haverhill': 'Haverhill Line',
  'CR-Kingston': 'Kingston Line',
  'CR-Lowell': 'Lowell Line',
  'CR-Needham': 'Needham Line',
  'CR-Newburyport': 'Newburyport/Rockport Line',
  'CR-Providence': 'Providence/Stoughton Line',
  'CR-Foxboro': 'Foxboro Event Service',
  SL1: 'Silver Line SL1',
  SL2: 'Silver Line SL2',
  SL3: 'Silver Line SL3',
  SL4: 'Silver Line SL4',
  SL5: 'Silver Line SL5',
  SLW: 'Silver Line SLW'
}

export function getRouteDisplayName(route: string): string {
  if (route.startsWith('Boat')) {
    return FERRY_ROUTE_NAMES[route] || route.slice(5)
  }
  return LINE_ROUTE_NAMES[route] || route
}

const DARK_TEXT_ROUTES = new Set(['#FD8A03', '#9A9C9D', '#FFFF00', '#b5c0cf'])

export function getRouteBadgeColor(route: string): string {
  if (isBusRoute(route) && !route.startsWith('SL')) return '#FFFF00'
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  ) {
    return '#00537e'
  }
  const color = return_colors(route)
  return color === '#3e2426' ? '#b5c0cf' : color
}

function getRouteTextColor(route: string): string {
  const bg = getRouteBadgeColor(route)
  return DARK_TEXT_ROUTES.has(bg) ? '#000000' : '#FFFFFF'
}

function escapeBadgeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function renderRouteBadge(
  route: string,
  content: string,
  grouped = false,
  tag: 'span' | 'summary' = 'span'
): string {
  return `<${tag} class="route-badge${grouped ? ' route-badge--group' : ''}" style="background-color:${getRouteBadgeColor(route)};color:${getRouteTextColor(route)};">${content}</${tag}>`
}

/** Shared route badge markup for vehicle popups, stops and alerts. */
export function getRouteBadgeHtml(
  route: string,
  label = getRouteDisplayName(route)
): string {
  return renderRouteBadge(route, escapeBadgeText(label))
}

/** Shared compact route groups: branch pills and expandable commuter rail lines. */
export function getRouteBadgesHtml(
  routes: string[],
  labelForRoute = getRouteDisplayName
): string {
  const unique = [...new Set(routes)]
  const branches = unique.filter((route) => /^Green-[BCDE]$/.test(route)).sort()
  const commuter = unique.filter((route) => route.startsWith('CR-'))
  let commuterAdded = false
  let greenAdded = false
  return unique
    .map((route) => {
      if (
        commuter.length >= 3 &&
        (route === 'CR' || commuter.includes(route))
      ) {
        if (commuterAdded) return ''
        commuterAdded = true
        const summary = renderRouteBadge(
          'CR',
          `<span>Commuter Rail</span><span class="route-badge-count">${commuter.length} lines</span><span class="material-symbols-rounded route-badge-chevron" aria-hidden="true">expand_more</span>`,
          false,
          'summary'
        )
        const lines = commuter
          .map((id) => `<li>${escapeBadgeText(labelForRoute(id))}</li>`)
          .join('')
        return `<details class="route-badge-disclosure" data-route-group="commuter">${summary}<ul class="route-badge-lines" role="list">${lines}</ul></details>`
      }
      if (
        branches.length > 1 &&
        (route === 'Green' || branches.includes(route))
      ) {
        if (greenAdded) return ''
        greenAdded = true
        const pills = branches
          .map(
            (branch) =>
              `<span class="route-badge-branch">${branch.slice(-1)}</span>`
          )
          .join('')
        return renderRouteBadge('Green', `<span>Green</span>${pills}`, true)
      }
      return getRouteBadgeHtml(route, labelForRoute(route))
    })
    .join('')
}
