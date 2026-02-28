const vehicles_url: string =
  window.__CONFIG__?.vehiclesUrl ||
  import.meta.env.VEHICLES_URL ||
  'https://imt.ryanwallace.cloud'

console.log('Modals module loaded', { vehicles_url })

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

console.log('Info modal elements:', {
  infoButton,
  infoModal,
  infoBackdrop,
  infoCloseButton
})

const setInfoModalOpen = (isOpen: boolean): void => {
  if (!infoModal || !infoBackdrop) return
  infoModal.classList.toggle('is-open', isOpen)
  infoBackdrop.classList.toggle('is-open', isOpen)
  infoModal.setAttribute('aria-hidden', (!isOpen).toString())
  infoBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  infoModal.hidden = !isOpen
  infoBackdrop.hidden = !isOpen
}

if (infoButton && infoModal && infoBackdrop && infoCloseButton) {
  infoButton.addEventListener('click', () => {
    setInfoModalOpen(!infoModal.classList.contains('is-open'))
  })
  infoCloseButton.addEventListener('click', () => setInfoModalOpen(false))
  infoBackdrop.addEventListener('click', () => setInfoModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && infoModal.classList.contains('is-open')) {
      setInfoModalOpen(false)
    }
  })
}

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

const setCountsModalOpen = (isOpen: boolean): void => {
  if (!countsModal || !countsBackdrop) return
  countsModal.classList.toggle('is-open', isOpen)
  countsBackdrop.classList.toggle('is-open', isOpen)
  countsModal.setAttribute('aria-hidden', (!isOpen).toString())
  countsBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  countsModal.hidden = !isOpen
  countsBackdrop.hidden = !isOpen
}

const vehicleTypeLabels: Record<string, string> = {
  light_rail: 'Light Rail',
  heavy_rail: 'Heavy Rail',
  regional_rail: 'Regional Rail',
  bus: 'Bus'
}

const lineKeys = ['RL', 'GL', 'BL', 'OL', 'SL', 'CR']

async function fetchAndPopulateCounts(): Promise<void> {
  const tbody = document.getElementById('counts-table-body')
  if (!tbody) return

  try {
    const response = await fetch(`${vehicles_url}/vehicles/counts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    if (!data.success || !data.counts) {
      throw new Error('Invalid response')
    }

    tbody.innerHTML = ''

    for (const [type, counts] of Object.entries(
      data.counts as Record<string, Record<string, number>>
    )) {
      const label = vehicleTypeLabels[type] || type
      const row = document.createElement('tr')
      row.className = 'hover:bg-white/5'

      let cells = `<td class="py-3 pl-2 text-left text-slate-300">${label}</td>`
      for (const line of lineKeys) {
        cells += `<td class="py-3 pl-2 pr-2 text-right text-slate-200">${counts[line] || 0}</td>`
      }
      cells += `<td class="py-3 pl-2 pr-2 text-right font-semibold text-slate-200">${counts.total || 0}</td>`

      row.innerHTML = cells
      tbody.appendChild(row)
    }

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
  } catch (e) {
    console.error('Failed to fetch vehicle counts:', e)
    tbody.innerHTML =
      '<tr><td colspan="8" class="py-4 text-center text-red-400">Failed to load counts</td></tr>'
  }
}

if (countsButton && countsModal && countsBackdrop && countsCloseButton) {
  let countsLoaded = false
  countsButton.addEventListener('click', () => {
    const isOpening = !countsModal.classList.contains('is-open')
    setCountsModalOpen(isOpening)
    if (isOpening && !countsLoaded) {
      countsLoaded = true
      fetchAndPopulateCounts()
    }
  })
  countsCloseButton.addEventListener('click', () => setCountsModalOpen(false))
  countsBackdrop.addEventListener('click', () => setCountsModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && countsModal.classList.contains('is-open')) {
      setCountsModalOpen(false)
    }
  })
}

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

const setAlertsModalOpen = (isOpen: boolean): void => {
  if (!alertsModal || !alertsBackdrop) return
  alertsModal.classList.toggle('is-open', isOpen)
  alertsBackdrop.classList.toggle('is-open', isOpen)
  alertsModal.setAttribute('aria-hidden', (!isOpen).toString())
  alertsBackdrop.setAttribute('aria-hidden', (!isOpen).toString())
  alertsModal.hidden = !isOpen
  alertsBackdrop.hidden = !isOpen
}

async function fetchAndPopulateAlerts(): Promise<void> {
  const container = document.getElementById('alerts-list')
  if (!container) return

  try {
    const response = await fetch(`${vehicles_url}/alerts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    const alerts = Array.isArray(data) ? data : data.data
    if (!Array.isArray(alerts) || alerts.length === 0) {
      container.innerHTML =
        '<p class="text-sm text-slate-400">No active alerts</p>'
      return
    }

    container.innerHTML = ''

    for (const alert of alerts) {
      const severity = alert.attributes?.severity || 0
      let severityStyles = 'border-sky-500 bg-sky-500/10'
      let severityText = 'Info'
      if (severity >= 7) {
        severityStyles = 'border-red-500 bg-red-500/10'
        severityText = 'Severe'
      } else if (severity >= 4) {
        severityStyles = 'border-amber-500 bg-amber-500/10'
        severityText = 'Warning'
      }

      const alertEl = document.createElement('div')
      alertEl.className = `rounded-lg border p-3 ${severityStyles}`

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
        <span class="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0">${severityText}</span>
      `

      const body = document.createElement('p')
      body.className = 'text-xs text-slate-400'
      body.textContent = alert.attributes?.effect || ''

      alertEl.appendChild(header)
      alertEl.appendChild(body)
      container.appendChild(alertEl)
    }
  } catch (e) {
    console.error('Failed to fetch alerts:', e)
    container.innerHTML =
      '<p class="text-sm text-red-400">Failed to load alerts</p>'
  }
}

if (alertsButton && alertsModal && alertsBackdrop && alertsCloseButton) {
  let alertsLoaded = false
  alertsButton.addEventListener('click', () => {
    const isOpening = !alertsModal.classList.contains('is-open')
    setAlertsModalOpen(isOpening)
    if (isOpening && !alertsLoaded) {
      alertsLoaded = true
      fetchAndPopulateAlerts()
    }
  })
  alertsCloseButton.addEventListener('click', () => setAlertsModalOpen(false))
  alertsBackdrop.addEventListener('click', () => setAlertsModalOpen(false))
  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape' && alertsModal.classList.contains('is-open')) {
      setAlertsModalOpen(false)
    }
  })
}
