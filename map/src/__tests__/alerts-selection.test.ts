import Alpine from 'alpinejs'
import { beforeAll, afterEach, expect, it, vi } from 'vitest'
import { initUiStore, getUiStoreState, setAlertsItems } from '../ui-store'
import { initDialogs } from '../dialogs'
import { openAlert, toAlertView } from '../dashboard-modals'

beforeAll(() => initUiStore())
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

it('clears the route filter and focuses the selected alert after Alpine renders it', async () => {
  const root = document.createElement('div')
  root.setAttribute('x-data', '')
  root.innerHTML = `<dialog id="alerts-modal" data-dialog-key="alertsOpen"><div id="alerts-list"><template x-for="alert in $store.ui.alerts.filteredItems" :key="alert.id"><div class="app-alert-card" :data-alert-id="alert.id" tabindex="-1" x-text="alert.header"></div></template></div></dialog>`
  document.body.append(root)
  const state = getUiStoreState()
  setAlertsItems(state, [
    toAlertView({
      id: 'red',
      attributes: { header: 'Red delays', informed_entity: [{ route: 'Red' }] }
    }),
    toAlertView({
      id: 'lowell',
      attributes: {
        header: 'Lowell delays',
        informed_entity: [{ route: 'CR-Lowell' }]
      }
    })
  ])
  state.alerts.selectedRoute = 'Red'
  Alpine.initTree(root)
  initDialogs()
  const scroll = vi.fn()
  const oldScroll = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = scroll
  try {
    await Alpine.nextTick()
    expect(root.querySelector('[data-alert-id="lowell"]')).toBeNull()
    openAlert('lowell')
    await Alpine.nextTick()
    expect(state.alerts.selectedRoute).toBe('')
    expect(state.modals.alertsOpen).toBe(true)
    expect(document.activeElement).toBe(
      root.querySelector('[data-alert-id="lowell"]')
    )
    expect(scroll).toHaveBeenCalledWith({ block: 'center' })
  } finally {
    HTMLElement.prototype.scrollIntoView = oldScroll
    Alpine.destroyTree(root)
  }
})
