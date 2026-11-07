import * as L from 'leaflet'

import { layerGroups } from './layer-groups'
import { onEachFeature, pointToLayer } from './markers'
import { VehicleFeature } from './types'

export function fetchAmtrakData(bos_url: string): Promise<void> {
  const url = bos_url
  return fetch(`${url}/trains/geojson`)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return res.json()
    })
    .then((data: any) => {
      if (data && data.features) {
        // Clear existing Amtrak markers before adding new ones
        layerGroups.amtrak.clearLayers()

        L.geoJSON(data, {
          pointToLayer: (feature: any, latlng: L.LatLng) => {
            const transformedFeature: VehicleFeature = {
              id: feature.id,
              geometry: feature.geometry,
              properties: {
                ...feature.properties,
                route: 'Amtrak',
                'marker-color': '#004080',
                'marker-symbol': 'rail',
                headsign:
                  feature.properties.headsign ||
                  feature.properties.route ||
                  'Amtrak',
                update_time:
                  feature.properties.update_time ||
                  feature.properties.timestamp ||
                  new Date().toISOString()
              }
            }

            const marker = pointToLayer(transformedFeature, latlng)
            onEachFeature(transformedFeature, marker)
            layerGroups.amtrak.addLayer(marker)
            return marker
          },
          filter: (feature) => {
            return feature.geometry.type === 'Point'
          }
        })
      }
    })
    .catch((_e) => {
      // Non-critical; ignore fetch errors silently
    })
}
