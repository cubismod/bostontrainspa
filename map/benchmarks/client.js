import * as L from 'leaflet'
import { createStopsLayer } from '../src/stops'

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
const settle = async () => {
  await frame()
  await frame()
  await frame()
}
const fixtures = await (await fetch('/stops.json')).json()
const shapes = await (await fetch('/shapes.json')).json()
const routes = Object.keys(fixtures)
const nativeFetch = window.fetch.bind(window)
window.fetch = (url, ...args) => {
  if (String(url).startsWith('/benchmark-api/stops/')) {
    return Promise.resolve(
      new Response(
        JSON.stringify({
          data: fixtures[decodeURIComponent(String(url).split('/').at(-1))]
        }),
        { headers: { 'Content-Type': 'application/json' } }
      )
    )
  }
  return nativeFetch(url, ...args)
}
let baseline
if (BENCHMARK_BASELINE)
  baseline = (await import('/baseline.js')).default.createStopsLayer

const percentile = (values, fraction) =>
  [...values].sort((a, b) => a - b)[Math.ceil(values.length * fraction) - 1]
async function sample(factory) {
  if (document.hidden) throw new Error('Keep the benchmark tab visible')
  const map = L.map('map', {
    zoomControl: false,
    preferCanvas: true,
    zoomAnimation: false,
    fadeAnimation: false
  }).setView([42.3515, -71.118], 15)
  try {
    L.geoJSON(
      {
        type: 'FeatureCollection',
        features: shapes.map((shape) => ({ type: 'Feature', ...shape }))
      },
      { style: { color: '#008953', weight: 4 } }
    ).addTo(map)
    await settle()
    let vehicles = []
    const start = performance.now()
    const layer = factory({
      map,
      baseUrl: '/benchmark-api',
      getFeatures: () => vehicles,
      isRouteVisible: () => true,
      onStatus: () => {}
    })
    layer.setShapes(shapes)
    layer.addRoutes(routes)
    layer.setEnabled(true)
    await settle()
    const setup = performance.now() - start
    const mounted = document.querySelectorAll('.stop-marker').length
    const syncStart = performance.now()
    for (let i = 0; i < 100; i++) layer.syncVisibility()
    const sync = performance.now() - syncStart
    const gaps = []
    let panCpu = 0
    let previous = performance.now()
    for (let i = 0; i < 60; i++) {
      const panStart = performance.now()
      map.panBy([i < 30 ? 12 : -12, 0], { animate: false })
      panCpu += performance.now() - panStart
      await frame()
      const now = performance.now()
      gaps.push(now - previous)
      previous = now
      if (document.hidden)
        throw new Error('Tab became hidden; rerun in foreground')
    }
    let marker
    map.eachLayer((item) => {
      if (
        item.getPopup &&
        item.options.title?.startsWith('Babcock Street stop')
      )
        marker = item
    })
    const name = marker.options.title.split(' stop ·')[0]
    const stop = Object.values(fixtures)
      .flat()
      .find((stop) => stop.attributes.name === name)
    const route = Object.entries(fixtures).find(([, stops]) =>
      stops.some((candidate) => candidate.id === stop.id)
    )[0]
    vehicles = [
      {
        id: 'benchmark-vehicle',
        geometry: {
          type: 'Point',
          coordinates: [stop.attributes.longitude, stop.attributes.latitude]
        },
        properties: {
          route,
          headsign: 'Benchmark destination',
          parent_stop_id: stop.id,
          stop: name,
          status: 'IN_TRANSIT_TO',
          stop_eta: '2 minutes'
        }
      }
    ]
    marker.openPopup()
    await settle()
    const popup = document.querySelector('.stop-popup')
    if (!popup?.querySelector('[data-vehicle-id]'))
      throw new Error('Vehicle popup did not open')
    const observer = new MutationObserver(() => {})
    observer.observe(popup, { subtree: true, childList: true })
    const updateStart = performance.now()
    for (let i = 0; i < 100; i++) layer.refreshPopup()
    const popupRefresh = performance.now() - updateStart
    const popupMutations = observer.takeRecords().length
    observer.disconnect()
    vehicles[0].properties.headsign = 'Changed destination'
    layer.refreshPopup()
    if (!popup.textContent.includes('Changed destination'))
      throw new Error('Changed popup was not rendered')
    return {
      setup,
      sync,
      popupRefresh,
      popupMutations,
      mounted,
      panCpu,
      panP95: percentile(gaps, 0.95),
      panOver25: gaps.filter((gap) => gap > 25).length
    }
  } finally {
    map.remove()
  }
}
document.querySelector('#run').addEventListener('click', async (event) => {
  event.target.disabled = true
  const output = document.querySelector('#results')
  try {
    const samples = { current: [], ...(baseline ? { before: [] } : {}) }
    for (let i = -2; i < 12; i++) {
      const order = i % 2 ? ['current', 'before'] : ['before', 'current']
      for (const name of order) {
        if (name === 'before' && !baseline) continue
        output.textContent = `${i < 0 ? 'Warmup' : 'Run ' + (i + 1)}: ${name}`
        const result = await sample(
          name === 'before' ? baseline : createStopsLayer
        )
        if (i >= 0) samples[name].push(result)
      }
    }
    const summary = Object.fromEntries(
      Object.entries(samples).map(([name, rows]) => [
        name,
        Object.fromEntries(
          Object.keys(rows[0]).map((key) => [
            key,
            {
              median: percentile(
                rows.map((row) => row[key]),
                0.5
              ),
              p95: percentile(
                rows.map((row) => row[key]),
                0.95
              )
            }
          ])
        )
      ])
    )
    const report = {
      captured: new Date().toISOString(),
      userAgent: navigator.userAgent,
      viewport: {
        width: innerWidth,
        height: innerHeight,
        dpr: devicePixelRatio
      },
      scenario:
        '1000x600 map; zoom 15; Green B/C/D/E + Red/Orange/Blue; 100 syncs; 60 pan frames; no tiles',
      summary,
      samples
    }
    await fetch('/results', { method: 'POST', body: JSON.stringify(report) })
    output.textContent = JSON.stringify(report, null, 2)
  } catch (error) {
    output.textContent = String(error)
  } finally {
    event.target.disabled = false
  }
})
