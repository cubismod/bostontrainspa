import './styles/map.css'
import { initSchematicMap } from './schematic-map'

if (typeof window !== 'undefined' && document.getElementById('map')) {
  initSchematicMap().catch((error) => {
    console.error('Failed to initialize schematic map:', error)
  })
}
