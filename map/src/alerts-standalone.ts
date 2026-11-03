import { initAlertsPage, registerAlertsPageStore } from './alerts-page'
import { initStandalonePage } from './standalone-page'
import { initUiStore } from './ui-store'
import './styles/alerts-page.css'

initStandalonePage()
registerAlertsPageStore()
initUiStore()
initAlertsPage()
