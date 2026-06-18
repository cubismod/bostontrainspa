import './styles/map.css'
import Alpine from 'alpinejs'
import { createVehicleSSE, type VehicleSSE } from './sse'
import { getConfig } from './config'
import { getFeaturesArray } from './map-utils'
import { getRouteBadgeHtml, niceStatus } from './utils'
import { getLineGroup, renderCarriagePills } from './carriages'
import type { VehicleFeature } from './types'

interface VehicleTableRow {
  id: string
  route: string
  routeBadge: string
  lineGroup: string
  status: string
  stop: string
  destination: string
  occupancy: string
  eta: string
  carriagesHtml: string
  sortRoute: string
  sortId: string
}

function featureToRow(f: VehicleFeature): VehicleTableRow {
  const route = f.properties.route || ''
  const id = String(f.id ?? '')
  return {
    id,
    route,
    routeBadge: getRouteBadgeHtml(route),
    lineGroup: getLineGroup(route),
    status: niceStatus(f.properties.status || ''),
    stop: f.properties.stop || '—',
    destination: f.properties.headsign || f.properties.stop || '—',
    occupancy: f.properties.occupancy_status || '—',
    eta: f.properties.stop_eta || '—',
    carriagesHtml: renderCarriagePills(f.properties.carriages, route),
    sortRoute: route,
    sortId: id
  }
}

function vehiclesTableApp() {
  return {
    vehicles: [] as VehicleTableRow[],
    filter: 'all',
    sortColumn: 'route',
    sortDirection: 'asc' as 'asc' | 'desc',
    connected: false,
    loading: true,
    paused: false,
    sse: null as VehicleSSE | null,

    get filteredVehicles(): VehicleTableRow[] {
      let list = this.vehicles
      if (this.filter !== 'all') {
        list = list.filter((v) => v.lineGroup === this.filter)
      }
      return [...list].sort((a, b) => {
        const col = this.sortColumn
        const dir = this.sortDirection === 'asc' ? 1 : -1
        if (col === 'route') {
          return a.sortRoute.localeCompare(b.sortRoute) * dir
        }
        if (col === 'id') {
          return a.sortId.localeCompare(b.sortId) * dir
        }
        const aVal = String((a as unknown as Record<string, string>)[col] || '')
        const bVal = String((b as unknown as Record<string, string>)[col] || '')
        return aVal.localeCompare(bVal) * dir
      })
    },

    get activeCount(): number {
      return this.filteredVehicles.length
    },

    setFilter(key: string) {
      this.filter = key
    },

    toggleSort(column: string) {
      if (this.sortColumn === column) {
        this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc'
      } else {
        this.sortColumn = column
        this.sortDirection = 'asc'
      }
    },

    sortIndicator(column: string): string {
      if (this.sortColumn !== column) return ''
      return this.sortDirection === 'asc' ? ' ▲' : ' ▼'
    },

    togglePause() {
      this.paused = !this.paused
    },

    init() {
      const config = getConfig()
      this.sse = createVehicleSSE(
        `${config.vehiclesUrl}/vehicles/stream?delta=true`,
        {
          onData: (data) => {
            if (this.paused) return
            const features = getFeaturesArray(data?.features)
            this.vehicles = features
              .filter((f) => {
                if (f.geometry.type !== 'Point') return false
                const route = f.properties.route || ''
                if (
                  route === 'Amtrak' ||
                  route.startsWith('Acela') ||
                  route.includes('Northeast Regional')
                )
                  return false
                return true
              })
              .map(featureToRow)
            this.loading = false
          },
          onStatusChange: (state) => {
            this.connected = state === 'streaming'
          },
          getFeaturesArray,
          setLatestFeatures: () => {}
        }
      )
      this.sse.start()
    },

    destroy() {
      this.sse?.stop()
    }
  }
}

// Expose to Alpine.js
;(window as unknown as Record<string, unknown>).vehiclesTableApp =
  vehiclesTableApp

Alpine.start()
