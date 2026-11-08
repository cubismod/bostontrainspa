import { initAlertsPage, registerAlertsPageStore } from './alerts-page'
import { fetchOngoingShutdowns } from './banner'
import { initStandalonePage } from './standalone-page'
import { getUiStoreState, initUiStore } from './ui-store'
import './styles/alerts-page.css'

initStandalonePage()
registerAlertsPageStore()
initUiStore()
void fetchOngoingShutdowns().then((shutdowns) => {
  getUiStoreState().banner.shutdowns = shutdowns
})
initAlertsPage()
