import { formatDistanceToNow } from 'date-fns'
import {
  getUiStoreState,
  setAlertsError,
  setAlertsItems,
  setCountsError,
  setCountsRows,
  setModalState,
  type AlertView,
  type CountsRow,
  type CountsTotals,
  type PrideVehicleView
} from './ui-store'
import { isPrideVehicle } from './markers'
import { niceStatus } from './utils'
import type { VehicleFeature } from './types'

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
  | 'displayOpen'
  | 'nearbyOpen'

const modalStack: ModalKey[] = []

/**
 * Updates modal visibility in shared UI state while maintaining an LIFO stack
 * of currently opened modals used by the global Escape-key handler.
 *
 * @param modal - Modal state key to toggle.
 * @param isOpen - Whether the modal should be opened or closed.
 */
const setModalOpen = (modal: ModalKey, isOpen: boolean): void => {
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

export function buildPrideVehicleViews(
  features: VehicleFeature[]
): PrideVehicleView[] {
  return features
    .filter((feature) => feature.properties['marker-symbol'] !== 'building')
    .filter(isPrideVehicle)
    .map((feature) => ({
      id: String(feature.id ?? ''),
      route: feature.properties.route || 'Unknown route',
      headsign:
        feature.properties.headsign ||
        feature.properties.stop ||
        'Unknown destination',
      status: niceStatus(feature.properties.status || '')
    }))
    .filter((vehicle) => vehicle.id.length > 0)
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

function formatRelativeAlertTime(timestamp: string): string {
  const parsed = Date.parse(timestamp)
  if (Number.isNaN(parsed)) return ''
  return formatDistanceToNow(parsed, { addSuffix: true })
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
    setModalOpen('infoOpen', isOpening)
  })
  infoCloseButton.addEventListener('click', () =>
    setModalOpen('infoOpen', false)
  )
  infoBackdrop.addEventListener('click', () => setModalOpen('infoOpen', false))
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
    setModalOpen('countsOpen', isOpening)
    if (isOpening && !countsLoaded) {
      countsLoaded = true
      fetchAndPopulateCounts(vehiclesUrl)
    }
  })
  countsCloseButton.addEventListener('click', () =>
    setModalOpen('countsOpen', false)
  )
  countsBackdrop.addEventListener('click', () =>
    setModalOpen('countsOpen', false)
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
    setModalOpen('alertsOpen', isOpening)
    if (isOpening) {
      fetchAndPopulateAlerts(vehiclesUrl)
    }
  })
  alertsCloseButton.addEventListener('click', () =>
    setModalOpen('alertsOpen', false)
  )
  alertsBackdrop.addEventListener('click', () =>
    setModalOpen('alertsOpen', false)
  )
}

function initDisplayModal(): void {
  const displayButton = document.getElementById(
    'display-button'
  ) as HTMLButtonElement | null
  const displayModal = document.getElementById(
    'display-modal'
  ) as HTMLElement | null
  const displayBackdrop = document.getElementById(
    'display-modal-backdrop'
  ) as HTMLElement | null
  const displayCloseButton = document.getElementById(
    'display-modal-close'
  ) as HTMLButtonElement | null

  if (
    !displayButton ||
    !displayModal ||
    !displayBackdrop ||
    !displayCloseButton
  )
    return

  displayButton.addEventListener('click', () => {
    const isOpening = !getUiStoreState().modals.displayOpen
    setModalOpen('displayOpen', isOpening)
  })
  displayCloseButton.addEventListener('click', () =>
    setModalOpen('displayOpen', false)
  )
  displayBackdrop.addEventListener('click', () =>
    setModalOpen('displayOpen', false)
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
    setModalOpen('themeOpen', isOpening)
  })
  themeCloseButton.addEventListener('click', () =>
    setModalOpen('themeOpen', false)
  )
  themeBackdrop.addEventListener('click', () =>
    setModalOpen('themeOpen', false)
  )
}

export function initDashboardModals(vehiclesUrl: string): void {
  initInfoModal()
  initCountsModal(vehiclesUrl)
  initAlertsModal(vehiclesUrl)
  initThemeModal()
  initDisplayModal()

  document.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      const topModal = modalStack.pop()
      if (topModal) setModalOpen(topModal, false)
    }
  })
}
