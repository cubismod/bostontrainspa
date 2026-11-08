import { initAlertsPage, registerAlertsPageStore } from './alerts-page'
import { fetchUpcomingShutdowns } from './banner'
import { initStandalonePage } from './standalone-page'
import { getUiStoreState, initUiStore } from './ui-store'
import './styles/alerts-page.css'

initStandalonePage()
registerAlertsPageStore()
initUiStore()
void fetchUpcomingShutdowns().then((shutdowns) => {
  getUiStoreState().banner.shutdowns = shutdowns
})
initAlertsPage()
