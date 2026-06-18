import { return_colors } from './utils'

const LINE_GROUP_COLORS: Record<string, string> = {
  red: '#FA2D27',
  blue: '#2F5DA6',
  green: '#008150',
  orange: '#FD8A03',
  silver: '#9A9C9D',
  commuter: '#7B388C',
  amtrak: '#00537e'
}

export function getLineGroup(route: string): string {
  if (route.startsWith('Red') || route.startsWith('Mattapan')) return 'red'
  if (route.startsWith('Blue')) return 'blue'
  if (route.startsWith('Green')) return 'green'
  if (route.startsWith('Orange')) return 'orange'
  if (
    route.startsWith('SL') ||
    route.startsWith('74') ||
    route.startsWith('75')
  )
    return 'silver'
  if (route.startsWith('CR')) return 'commuter'
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  )
    return 'amtrak'
  return 'commuter'
}

export function getLineColor(route: string): string {
  return LINE_GROUP_COLORS[getLineGroup(route)] || return_colors(route)
}

export function renderCarriagePills(
  carriages: string[] | undefined,
  route: string
): string {
  if (!carriages || carriages.length === 0) return ''
  const color = getLineColor(route)
  const pills = carriages
    .map(
      () =>
        `<span class="inline-block h-[10px] w-[18px] rounded-sm border border-white/20" style="background-color:${color}"></span>`
    )
    .join('')
  return `<span class="flex items-center gap-0.5" aria-label="${carriages.length} carriages">${pills}</span>`
}
