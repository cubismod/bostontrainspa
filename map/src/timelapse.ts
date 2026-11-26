import { initTimelapsePage } from './timelapse/page'
import './styles/timelapse.css'

const dispose = initTimelapsePage()
if (import.meta.hot) import.meta.hot.dispose(dispose)
