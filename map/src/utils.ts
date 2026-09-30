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
  if (route.startsWith('Boat')) {
    return '#0066FF'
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

export function getRouteDisplayName(route: string): string {
  if (route.startsWith('Boat')) {
    return FERRY_ROUTE_NAMES[route] || route.slice(5)
  }
  return route
}

function getRouteLabel(route: string): string {
  if (route === 'Red') return 'RL'
  if (route === 'Blue') return 'BL'
  if (route === 'Orange') return 'OL'
  if (route === 'Mattapan') return 'M'
  if (route.startsWith('Green-')) return 'GL-' + route.charAt(6)
  if (route.startsWith('CR-')) return route.slice(3).toUpperCase()
  if (route.startsWith('Boat-')) return getRouteDisplayName(route)
  return route
}

const DARK_TEXT_ROUTES = new Set(['#FD8A03', '#9A9C9D', '#FFFF00'])

function getRouteBadgeColor(route: string): string {
  if (/^\d/.test(route)) return '#FFFF00'
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  ) {
    return '#00537e'
  }
  return return_colors(route)
}

function getRouteTextColor(route: string): string {
  const bg = getRouteBadgeColor(route)
  return DARK_TEXT_ROUTES.has(bg) ? '#000000' : '#FFFFFF'
}

export function getRouteBadgeHtml(route: string): string {
  const label = getRouteLabel(route)
  const bg = getRouteBadgeColor(route)
  const fg = getRouteTextColor(route)
  const escaped = label
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
  return `<span class="route-badge" style="background-color:${bg};color:${fg};">${escaped}</span>`
}
