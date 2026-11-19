import L from 'leaflet'
import { afterEach, describe, expect, it } from 'vitest'

import { balanceMapTilerAttribution } from '../map-attribution'

const sdkCredit =
  '<a href="https://www.maptiler.com/copyright/" target="_blank">&copy; MapTiler</a> <a href="https://www.openstreetmap.org/copyright" target="_blank">&copy; OpenStreetMap contributors</a>'
const osmCredit =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

describe('base map attribution lifecycle', () => {
  let map: L.Map
  afterEach(() => {
    map?.remove()
    document.body.innerHTML = ''
  })

  it('removes stale provider credits and does not accumulate them after repeated switches', () => {
    const container = document.createElement('div')
    document.body.append(container)
    map = L.map(container).setView([42.36, -71.05], 13)
    map.attributionControl.setPrefix(false)

    // Reproduce the SDK's onAdd/onRemove behavior without starting WebGL.
    const SdkLayer = L.Layer.extend({
      onAdd: (target: L.Map) => {
        target.attributionControl.addAttribution(sdkCredit)
      },
      onRemove: () => {}
    })
    const sdkLayer = new SdkLayer()
    balanceMapTilerAttribution(sdkLayer, map)
    const raster = L.tileLayer('/{z}/{x}/{y}.png', {
      attribution: osmCredit
    })

    for (let i = 0; i < 3; i++) {
      sdkLayer.addTo(map)
      const credit = map.attributionControl.getContainer()!
      expect(credit.textContent).toContain('MapTiler')
      sdkLayer.remove()
      raster.addTo(map)
      expect(credit.textContent).not.toContain('MapTiler')
      expect(credit.querySelectorAll('a')).toHaveLength(1)
      expect(credit.textContent).toContain('OpenStreetMap')
      raster.remove()
      expect(credit.textContent).toBe('')
    }
  })
})
