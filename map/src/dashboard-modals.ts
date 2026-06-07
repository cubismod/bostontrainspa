import {
  getUiStoreState,
  setAlertsError,
  setAlertsItems,
  setCountsError,
  setCountsRows,
  setModalState,
  type AlertView,
  type CountsRow,
  type CountsTotals
} from './ui-store'

type CountsByType = Record<string, Record<string, number>>

type AlertEntity = {
  id?: string
  attributes?: {
    severity?: number
    header?: string
    effect?: string
    updated_at?: string
  }
}

const vehicleTypeLabels: Record<string, string> = {
  light_rail: 'Light Rail',
  heavy_rail: 'Heavy Rail',
  regional_rail: 'Regional Rail',
  bus: 'Bus'
}

type ModalKey =
  | 'infoOpen'
  | 'countsOpen'
  | 'alertsOpen'
  | 'themeOpen'
  | 'nearbyOpen'
  | 'predictionsOpen'

const modalStack: ModalKey[] = []

/**
 * Updates modal visibility in shared UI state while maintaining an LIFO stack
 * of currently opened modals used by the global Escape-key handler.
 *
 * @param modal - Modal state key to toggle.
 * @param isOpen - Whether the modal should be opened or closed.
 */
export const setDashboardModalOpen = (
  modal: ModalKey,
  isOpen: boolean
): void => {
  const state = getUiStoreState()
  setModalState(state, modal, isOpen)
  if (isOpen) {
    const index = modalStack.indexOf(modal)
    if (index !== -1) {
      modalStack.splice(index, 1)
    }
    modalStack.push(modal)
    return
  }
  const index = modalStack.indexOf(modal)
  if (index !== -1) {
    modalStack.splice(index, 1)
  }
}

export function buildCountsRows(countsByType: CountsByType): {
  rows: CountsRow[]
} {
  const rows: CountsRow[] = []
  for (const [type, counts] of Object.entries(countsByType)) {
    rows.push({
      key: type,
      label: vehicleTypeLabels[type] || type,
      RL: counts.RL || 0,
      GL: counts.GL || 0,
      BL: counts.BL || 0,
      OL: counts.OL || 0,
      SL: counts.SL || 0,
      CR: counts.CR || 0,
      total: counts.total || 0
    })
  }
  return { rows }
}

/**
 * Normalizes alert API responses so downstream code can always work with an
 * array regardless of whether alerts are returned directly or nested under
 * a `data` field.
 *
 * @param data - Unknown API response payload.
 * @returns Array of alert entities, or an empty array when shape is invalid.
 */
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

export function formatRelativeAlertTime(timestamp: string): string {
  const parsed = Date.parse(timestamp)
  if (Number.isNaN(parsed)) return ''

  const elapsedMs = Date.now() - parsed
  if (elapsedMs < 60_000) return 'just now'

  const elapsedMinutes = Math.floor(elapsedMs / 60_000)
  if (elapsedMinutes < 60) {
    return `${elapsedMinutes} minute${elapsedMinutes === 1 ? '' : 's'} ago`
  }

  const elapsedHours = Math.floor(elapsedMinutes / 60)
  if (elapsedHours < 24) {
    return `${elapsedHours} hour${elapsedHours === 1 ? '' : 's'} ago`
  }

  const elapsedDays = Math.floor(elapsedHours / 24)
  return `${elapsedDays} day${elapsedDays === 1 ? '' : 's'} ago`
}

function toCountsTotals(data: unknown): CountsTotals {
  const maybeTotals = (data || {}) as Partial<CountsTotals>
  return {
    RL: maybeTotals.RL || 0,
    GL: maybeTotals.GL || 0,
    BL: maybeTotals.BL || 0,
    OL: maybeTotals.OL || 0,
    SL: maybeTotals.SL || 0,
    CR: maybeTotals.CR || 0,
    total: maybeTotals.total || 0
  }
}

function toAlertView(alert: AlertEntity): AlertView {
  const severity = alert.attributes?.severity || 0
  const severityMeta = getSeverityMeta(severity)
  const updatedAt = alert.attributes?.updated_at
    ? formatRelativeAlertTime(alert.attributes.updated_at)
    : ''
  return {
    id: alert.id || `${alert.attributes?.header || 'alert'}-${updatedAt}`,
    header: alert.attributes?.header || 'Alert',
    effect: alert.attributes?.effect || '',
    severityText: severityMeta.text,
    severityStyles: severityMeta.styles,
    updatedAt
  }
}

async function fetchAndPopulateCounts(vehiclesUrl: string): Promise<void> {
  const state = getUiStoreState()

  try {
    const response = await fetch(`${vehiclesUrl}/vehicles/counts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    if (!data.success || !data.counts) throw new Error('Invalid response')

    const { rows } = buildCountsRows(data.counts as CountsByType)
    setCountsRows(state, rows, toCountsTotals(data.totals_by_line))
  } catch (error) {
    console.error('Failed to fetch vehicle counts:', error)
    setCountsError(state, 'Failed to load counts')
  }
}

async function fetchAndPopulateAlerts(vehiclesUrl: string): Promise<void> {
  const state = getUiStoreState()

  try {
    const response = await fetch(`${vehiclesUrl}/alerts`)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = await response.json()

    const alerts = normalizeAlertsResponse(data)
    setAlertsItems(state, alerts.map(toAlertView))
  } catch (error) {
    console.error('Failed to fetch alerts:', error)
    setAlertsError(state, 'Failed to load alerts')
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
    const isOpening = !getUiStoreState().modals.infoOpen
    setDashboardModalOpen('infoOpen', isOpening)
  })
  infoCloseButton.addEventListener('click', () =>
    setDashboardModalOpen('infoOpen', false)
  )
  infoBackdrop.addEventListener('click', () =>
    setDashboardModalOpen('infoOpen', false)
  )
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
    const isOpening = !getUiStoreState().modals.countsOpen
    setDashboardModalOpen('countsOpen', isOpening)
    if (isOpening && !countsLoaded) {
      countsLoaded = true
      fetchAndPopulateCounts(vehiclesUrl)
    }
  })
  countsCloseButton.addEventListener('click', () =>
    setDashboardModalOpen('countsOpen', false)
  )
  countsBackdrop.addEventListener('click', () =>
    setDashboardModalOpen('countsOpen', false)
  )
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

  void fetchAndPopulateAlerts(vehiclesUrl)

  alertsButton.addEventListener('click', () => {
    const isOpening = !getUiStoreState().modals.alertsOpen
    setDashboardModalOpen('alertsOpen', isOpening)
    if (isOpening) {
      fetchAndPopulateAlerts(vehiclesUrl)
    }
  })
  alertsCloseButton.addEventListener('click', () =>
    setDashboardModalOpen('alertsOpen', false)
  )
  alertsBackdrop.addEventListener('click', () =>
    setDashboardModalOpen('alertsOpen', false)
  )
}

function initThemeModal(): void {
  const themeButton = document.getElementById(
    'theme-button'
  ) as HTMLButtonElement | null
  const themeModal = document.getElementById(
    'theme-modal'
  ) as HTMLElement | null
  const themeBackdrop = document.getElementById(
    'theme-modal-backdrop'
  ) as HTMLElement | null
  const themeCloseButton = document.getElementById(
    'theme-modal-close'
  ) as HTMLButtonElement | null

  if (!themeButton || !themeModal || !themeBackdrop || !themeCloseButton) return

  themeButton.addEventListener('click', () => {
    const isOpening = !getUiStoreState().modals.themeOpen
    setDashboardModalOpen('themeOpen', isOpening)
  })
  themeCloseButton.addEventListener('click', () =>
    setDashboardModalOpen('themeOpen', false)
  )
  themeBackdrop.addEventListener('click', () =>
    setDashboardModalOpen('themeOpen', false)
  )
}

function initPredictionsModal(): void {
  const predictionsModal = document.getElementById(
    'predictions-modal'
  ) as HTMLElement | null
  const predictionsBackdrop = document.getElementById(
    'predictions-modal-backdrop'
  ) as HTMLElement | null
  const predictionsCloseButton = document.getElementById(
    'predictions-modal-close'
  ) as HTMLButtonElement | null

  if (
    !predictionsModal ||
    !predictionsBackdrop ||
    !predictionsCloseButton
  )
    return

  predictionsCloseButton.addEventListener('click', () =>
    setDashboardModalOpen('predictionsOpen', false)
  )
  predictionsBackdrop.addEventListener('click', () =>
    setDashboardModalOpen('predictionsOpen', false)
  )
}

export function initDashboardModals(vehiclesUrl: string): void {
  initInfoModal()
  initCountsModal(vehiclesUrl)
  initAlertsModal(vehiclesUrl)
  initThemeModal()
  initPredictionsModal()

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      const topModal = modalStack.pop()
      if (topModal) setDashboardModalOpen(topModal, false)
    }
  })
}
