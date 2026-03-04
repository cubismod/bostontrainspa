type CountsByType = Record<string, Record<string, number>>

type AlertEntity = {
  attributes?: {
    severity?: number
    header?: string
    effect?: string
    updated_at?: string
  }
}

import * as Sentry from '@sentry/browser'

const vehicleTypeLabels: Record<string, string> = {
  light_rail: 'Light Rail',
  heavy_rail: 'Heavy Rail',
  regional_rail: 'Regional Rail',
  bus: 'Bus'
}

const lineKeys = ['RL', 'GL', 'BL', 'OL', 'SL', 'CR']

const setModalOpen = (
  modal: HTMLElement | null,
  backdrop: HTMLElement | null,
  isOpen: boolean
): void => {
  if (!modal || !backdrop) return
  modal.classList.toggle('is-open', isOpen)
  backdrop.classList.toggle('is-open', isOpen)
  modal.setAttribute('aria-hidden', (!isOpen).toString())
  backdrop.setAttribute('aria-hidden', (!isOpen).toString())
  modal.hidden = !isOpen
  backdrop.hidden = !isOpen
}

export function buildCountsRows(countsByType: CountsByType): {
  rows: string[]
} {
  const rows: string[] = []
  for (const [type, counts] of Object.entries(countsByType)) {
    const label = vehicleTypeLabels[type] || type
    let cells = `<td class="py-3 pl-2 text-left text-slate-300">${label}</td>`
    for (const line of lineKeys) {
      cells += `<td class="py-3 pl-2 pr-2 text-right text-slate-200">${counts[line] || 0}</td>`
    }
    cells += `<td class="py-3 pl-2 pr-2 text-right font-semibold text-slate-200">${counts.total || 0}</td>`
    rows.push(cells)
  }
  return { rows }
}

export function normalizeAlertsResponse(data: unknown): AlertEntity[] {
  if (Array.isArray(data)) return data as AlertEntity[]
  if (typeof data === 'object' && data !== null && 'data' in data) {
    const nested = (data as { data?: unknown }).data
    return Array.isArray(nested) ? (nested as AlertEntity[]) : []
  }
  return []
}

export function getSeverityMeta(severity: number): {
  styles: string
  text: string
} {
  if (severity >= 7) {
    return { styles: 'border-red-500 bg-red-500/10', text: 'Severe' }
  }
  if (severity >= 4) {
    return { styles: 'border-amber-500 bg-amber-500/10', text: 'Warning' }
  }
  return { styles: 'border-sky-500 bg-sky-500/10', text: 'Info' }
}

async function fetchAndPopulateCounts(vehiclesUrl: string): Promise<void> {
  const tbody = document.getElementById('counts-table-body')
  if (!tbody) return

  try {
    const response = await fetch(`${vehiclesUrl}/vehicles/counts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    if (!data.success || !data.counts) throw new Error('Invalid response')

    const { rows } = buildCountsRows(data.counts as CountsByType)
    tbody.innerHTML = ''
    rows.forEach((cells) => {
      const row = document.createElement('tr')
      row.className = 'hover:bg-white/5'
      row.innerHTML = cells
      tbody.appendChild(row)
    })

    const totals = data.totals_by_line
    ;(document.getElementById('total-rl') as HTMLElement).textContent = String(
      totals.RL || 0
    )
    ;(document.getElementById('total-gl') as HTMLElement).textContent = String(
      totals.GL || 0
    )
    ;(document.getElementById('total-bl') as HTMLElement).textContent = String(
      totals.BL || 0
    )
    ;(document.getElementById('total-ol') as HTMLElement).textContent = String(
      totals.OL || 0
    )
    ;(document.getElementById('total-sl') as HTMLElement).textContent = String(
      totals.SL || 0
    )
    ;(document.getElementById('total-cr') as HTMLElement).textContent = String(
      totals.CR || 0
    )
    ;(document.getElementById('total-all') as HTMLElement).textContent = String(
      totals.total || 0
    )
  } catch (error) {
    console.error('Failed to fetch vehicle counts:', error)
    Sentry.withScope((scope) => {
      scope.setContext('fetch', { endpoint: `${vehiclesUrl}/vehicles/counts` })
      Sentry.captureException(error)
    })
    tbody.innerHTML =
      '<tr><td colspan="8" class="py-4 text-center text-red-400">Failed to load counts</td></tr>'
  }
}

async function fetchAndPopulateAlerts(vehiclesUrl: string): Promise<void> {
  const container = document.getElementById('alerts-list')
  if (!container) return

  try {
    const response = await fetch(`${vehiclesUrl}/alerts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    const alerts = normalizeAlertsResponse(data)
    if (alerts.length === 0) {
      container.innerHTML =
        '<p class="text-sm text-slate-400">No active alerts</p>'
      return
    }

    container.innerHTML = ''

    for (const alert of alerts) {
      const severity = alert.attributes?.severity || 0
      const severityMeta = getSeverityMeta(severity)

      const alertEl = document.createElement('div')
      alertEl.className = `rounded-lg border p-3 ${severityMeta.styles}`

      const updatedAt = alert.attributes?.updated_at
        ? new Date(alert.attributes.updated_at).toLocaleString('en-US', {
            timeZone: 'America/New_York',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          })
        : ''

      const header = document.createElement('div')
      header.className = 'flex items-center justify-between gap-2 mb-1'
      header.innerHTML = `
        <div class="flex flex-col gap-0.5">
          <span class="text-xs font-semibold text-slate-300">${alert.attributes?.header || 'Alert'}</span>
          ${updatedAt ? `<span class="text-[10px] text-slate-500">${updatedAt}</span>` : ''}
        </div>
        <span class="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">${severityMeta.text}</span>
      `

      const body = document.createElement('p')
      body.className = 'text-xs text-slate-400'
      body.textContent = alert.attributes?.effect || ''

      alertEl.appendChild(header)
      alertEl.appendChild(body)
      container.appendChild(alertEl)
    }
  } catch (error) {
    console.error('Failed to fetch alerts:', error)
    Sentry.withScope((scope) => {
      scope.setContext('fetch', { endpoint: `${vehiclesUrl}/alerts` })
      Sentry.captureException(error)
    })
    container.innerHTML =
      '<p class="text-sm text-red-400">Failed to load alerts</p>'
  }
}

function initInfoModal(): void {
  const infoButton = document.getElementById(
    'info-button'
  ) as HTMLButtonElement | null
  const infoModal = document.getElementById('info-modal') as HTMLElement | null
  const infoBackdrop = document.getElementById(
    'info-modal-backdrop'
  ) as HTMLElement | null
  const infoCloseButton = document.getElementById(
    'info-modal-close'
  ) as HTMLButtonElement | null

  if (!infoButton || !infoModal || !infoBackdrop || !infoCloseButton) return

  infoButton.addEventListener('click', () => {
    setModalOpen(
      infoModal,
      infoBackdrop,
      !infoModal.classList.contains('is-open')
    )
  })
  infoCloseButton.addEventListener('click', () =>
    setModalOpen(infoModal, infoBackdrop, false)
  )
  infoBackdrop.addEventListener('click', () =>
    setModalOpen(infoModal, infoBackdrop, false)
  )
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && infoModal.classList.contains('is-open')) {
      setModalOpen(infoModal, infoBackdrop, false)
    }
  })
}

function initCountsModal(vehiclesUrl: string): void {
  const countsButton = document.getElementById(
    'counts-button'
  ) as HTMLButtonElement | null
  const countsModal = document.getElementById(
    'counts-modal'
  ) as HTMLElement | null
  const countsBackdrop = document.getElementById(
    'counts-modal-backdrop'
  ) as HTMLElement | null
  const countsCloseButton = document.getElementById(
    'counts-modal-close'
  ) as HTMLButtonElement | null

  if (!countsButton || !countsModal || !countsBackdrop || !countsCloseButton)
    return

  let countsLoaded = false
  countsButton.addEventListener('click', () => {
    const isOpening = !countsModal.classList.contains('is-open')
    setModalOpen(countsModal, countsBackdrop, isOpening)
    if (isOpening && !countsLoaded) {
      countsLoaded = true
      fetchAndPopulateCounts(vehiclesUrl)
    }
  })
  countsCloseButton.addEventListener('click', () =>
    setModalOpen(countsModal, countsBackdrop, false)
  )
  countsBackdrop.addEventListener('click', () =>
    setModalOpen(countsModal, countsBackdrop, false)
  )
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && countsModal.classList.contains('is-open')) {
      setModalOpen(countsModal, countsBackdrop, false)
    }
  })
}

function initAlertsModal(vehiclesUrl: string): void {
  const alertsButton = document.getElementById(
    'alerts-button'
  ) as HTMLButtonElement | null
  const alertsModal = document.getElementById(
    'alerts-modal'
  ) as HTMLElement | null
  const alertsBackdrop = document.getElementById(
    'alerts-modal-backdrop'
  ) as HTMLElement | null
  const alertsCloseButton = document.getElementById(
    'alerts-modal-close'
  ) as HTMLButtonElement | null

  if (!alertsButton || !alertsModal || !alertsBackdrop || !alertsCloseButton)
    return

  let alertsLoaded = false
  alertsButton.addEventListener('click', () => {
    const isOpening = !alertsModal.classList.contains('is-open')
    setModalOpen(alertsModal, alertsBackdrop, isOpening)
    if (isOpening && !alertsLoaded) {
      alertsLoaded = true
      fetchAndPopulateAlerts(vehiclesUrl)
    }
  })
  alertsCloseButton.addEventListener('click', () =>
    setModalOpen(alertsModal, alertsBackdrop, false)
  )
  alertsBackdrop.addEventListener('click', () =>
    setModalOpen(alertsModal, alertsBackdrop, false)
  )
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && alertsModal.classList.contains('is-open')) {
      setModalOpen(alertsModal, alertsBackdrop, false)
    }
  })
}

export function initDashboardModals(vehiclesUrl: string): void {
  initInfoModal()
  initCountsModal(vehiclesUrl)
  initAlertsModal(vehiclesUrl)
}
