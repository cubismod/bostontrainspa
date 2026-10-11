import { Chart, registerables } from 'chart.js'
import zoomPlugin from 'chartjs-plugin-zoom'
import { getCategoryZoomOptions } from './stats/zoom'
import { filterByRange, type StatsRange } from './stats/range'
import { getConfig } from './config'
import {
  LINE_KEYS,
  TYPE_KEYS,
  toLineChartData,
  type HistoricalCountSnapshot
} from './stats/history'
import {
  toSpeedChartData,
  SPEED_LINE_KEYS,
  type HistoricalSpeedSnapshot
} from './stats/speeds'
import { lineLabel } from './stats/labels'
import { applyAppTheme, DEFAULT_APP_THEME_SELECTION } from './app-theme'
import {
  getSavedAppTheme,
  getSavedCustomAppThemeColor
} from './map-preferences'
import { initStandalonePwaClass } from './pwa'
import './styles/stats.css'

Chart.register(...registerables, zoomPlugin)

const savedTheme = getSavedAppTheme()
const customColor = getSavedCustomAppThemeColor()
applyAppTheme(
  savedTheme?.mode === 'preset'
    ? savedTheme
    : savedTheme?.mode === 'custom' && customColor
      ? { mode: 'custom', color: customColor }
      : DEFAULT_APP_THEME_SELECTION
)
initStandalonePwaClass()

const chromeStyles = getComputedStyle(document.documentElement)
Chart.defaults.font.family = chromeStyles.getPropertyValue('--app-font-sans')
Chart.defaults.color = chromeStyles.getPropertyValue('--app-chrome-muted')
Chart.defaults.borderColor = chromeStyles.getPropertyValue(
  '--app-chrome-border'
)

const LINE_COLORS: Record<string, string> = {
  RL: '#DA291C',
  GL: '#00843D',
  BL: '#003DA5',
  OL: '#ED8B00',
  SL: '#A0A0A0',
  CR: '#7B388C',
  MT: '#FA2D27'
}

const TYPE_COLORS: Record<string, string> = {
  light_rail: '#00843D',
  heavy_rail: '#DA291C',
  regional_rail: '#7B388C',
  bus: '#EAB308'
}

const TYPE_LABELS: Record<string, string> = {
  light_rail: 'Light rail',
  heavy_rail: 'Heavy rail',
  regional_rail: 'Regional rail',
  bus: 'Bus'
}

function shortLabel(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(undefined, {
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

type ZoomableChart = Chart & {
  zoom: (scale: number) => void
  zoomScale: (scaleId: string, range: { min?: unknown; max?: unknown }) => void
  resetZoom: () => void
}

function asZoomable(chart: Chart): ZoomableChart {
  return chart as ZoomableChart
}

async function load(): Promise<void> {
  const [countsRes, speedsRes] = await Promise.all([
    fetch(`${getConfig().vehiclesUrl}/historical/vehicles/counts`),
    fetch(`${getConfig().vehiclesUrl}/historical/vehicles/speeds`)
  ])
  if (!countsRes.ok)
    throw new Error(`history request failed: ${countsRes.status}`)
  if (!speedsRes.ok)
    throw new Error(`speeds request failed: ${speedsRes.status}`)
  const data = (await countsRes.json()) as {
    snapshots: HistoricalCountSnapshot[]
  }
  const speedsData = (await speedsRes.json()) as {
    snapshots: HistoricalSpeedSnapshot[]
  }
  const allCounts = data.snapshots ?? []
  const allSpeeds = speedsData.snapshots ?? []
  if (allCounts.length === 0 && allSpeeds.length === 0) {
    return
  }

  let currentRange: StatsRange = 'all'
  const charts: Chart[] = []
  let isSyncing = false

  function syncZoom(source: Chart): void {
    if (isSyncing) return
    isSyncing = true
    try {
      const xScale = source.scales['x']
      const min = xScale?.min
      const max = xScale?.max
      for (const target of charts) {
        if (target === source) continue
        asZoomable(target).zoomScale('x', { min, max })
      }
    } finally {
      isSyncing = false
    }
  }

  const zoom = getCategoryZoomOptions(({ chart }) => {
    syncZoom(chart as Chart)
  })
  const baseOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { labels: { color: '#e2e8f0' } },
      zoom: zoom.plugins.zoom
    },
    scales: {
      x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 } },
      y: {
        beginAtZero: true,
        ticks: { color: '#94a3b8', precision: 0 }
      }
    }
  }

  const lineCanvas = document.getElementById(
    'stats-lines'
  ) as HTMLCanvasElement | null
  const typeCanvas = document.getElementById(
    'stats-types'
  ) as HTMLCanvasElement | null
  const avgCanvas = document.getElementById(
    'stats-speed-avg'
  ) as HTMLCanvasElement | null
  const minCanvas = document.getElementById(
    'stats-speed-min'
  ) as HTMLCanvasElement | null
  const maxCanvas = document.getElementById(
    'stats-speed-max'
  ) as HTMLCanvasElement | null
  if (!lineCanvas || !typeCanvas || !avgCanvas || !minCanvas || !maxCanvas)
    throw new Error('stats canvases missing')

  function currentFiltered(): {
    counts: HistoricalCountSnapshot[]
    speeds: HistoricalSpeedSnapshot[]
  } {
    const now = Date.now()
    return {
      counts: filterByRange(allCounts, currentRange, now),
      speeds: filterByRange(allSpeeds, currentRange, now)
    }
  }

  function markActiveRange(): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>(
      '[data-range]'
    )) {
      btn.setAttribute(
        'aria-pressed',
        String(btn.dataset['range'] === currentRange)
      )
    }
  }

  const initial = currentFiltered()
  const chartData = toLineChartData(initial.counts)
  const labels = chartData.labels.map(shortLabel)

  charts.push(
    new Chart(lineCanvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          ...LINE_KEYS.map((k) => ({
            label: lineLabel(k),
            data: chartData.byLine[k],
            borderColor: LINE_COLORS[k],
            backgroundColor: LINE_COLORS[k],
            tension: 0.2,
            pointRadius: 0
          })),
          {
            label: 'Total',
            data: chartData.totalByLine,
            borderColor: '#f8fafc',
            backgroundColor: '#f8fafc',
            borderWidth: 2,
            borderDash: [6, 3],
            tension: 0.2,
            pointRadius: 0
          }
        ]
      },
      options: baseOptions
    })
  )

  charts.push(
    new Chart(typeCanvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          ...TYPE_KEYS.map((k) => ({
            label: TYPE_LABELS[k] ?? k,
            data: chartData.byType[k],
            borderColor: TYPE_COLORS[k],
            backgroundColor: TYPE_COLORS[k],
            tension: 0.2,
            pointRadius: 0
          })),
          {
            label: 'Total',
            data: chartData.totalByType,
            borderColor: '#f8fafc',
            backgroundColor: '#f8fafc',
            borderWidth: 2,
            borderDash: [6, 3],
            tension: 0.2,
            pointRadius: 0
          }
        ]
      },
      options: baseOptions
    })
  )

  const speedData = toSpeedChartData(initial.speeds)
  const speedLabels = speedData.labels.map(shortLabel)
  const speedEntries = [
    { canvas: avgCanvas, series: speedData.avg },
    { canvas: minCanvas, series: speedData.min },
    { canvas: maxCanvas, series: speedData.max }
  ] as const
  for (const { canvas, series } of speedEntries) {
    charts.push(
      new Chart(canvas, {
        type: 'line',
        data: {
          labels: speedLabels,
          datasets: SPEED_LINE_KEYS.map((k) => ({
            label: lineLabel(k),
            data: series[k],
            borderColor: LINE_COLORS[k],
            backgroundColor: LINE_COLORS[k],
            tension: 0.2,
            pointRadius: 0,
            spanGaps: true
          }))
        },
        options: {
          ...baseOptions,
          scales: {
            ...baseOptions.scales,
            y: {
              ...baseOptions.scales.y,
              title: { display: true, text: 'mph', color: '#94a3b8' }
            }
          }
        }
      })
    )
  }

  function renderRange(): void {
    const { counts, speeds } = currentFiltered()
    const nextCounts = toLineChartData(counts)
    const nextSpeeds = toSpeedChartData(speeds)
    const nextLabels = nextCounts.labels.map(shortLabel)
    const nextSpeedLabels = nextSpeeds.labels.map(shortLabel)
    if (nextCounts.labels.length === 0 && nextSpeeds.labels.length === 0) {
      return
    }
    const [lineChart, typeChart, avgChart, minChart, maxChart] = charts
    if (!lineChart || !typeChart || !avgChart || !minChart || !maxChart) return
    lineChart.data.labels = nextLabels
    lineChart.data.datasets.forEach((ds, i) => {
      if (i < LINE_KEYS.length)
        ds.data = nextCounts.byLine[LINE_KEYS[i]!] as never
      else ds.data = nextCounts.totalByLine as never
    })
    typeChart.data.labels = nextLabels
    typeChart.data.datasets.forEach((ds, i) => {
      if (i < TYPE_KEYS.length)
        ds.data = nextCounts.byType[TYPE_KEYS[i]!] as never
      else ds.data = nextCounts.totalByType as never
    })
    const speedCharts = [avgChart, minChart, maxChart]
    const speedSeries = [nextSpeeds.avg, nextSpeeds.min, nextSpeeds.max]
    speedCharts.forEach((chart, ci) => {
      chart.data.labels = nextSpeedLabels
      const series = speedSeries[ci]!
      chart.data.datasets.forEach((ds, i) => {
        ds.data = series[SPEED_LINE_KEYS[i]!] as never
      })
    })
    for (const chart of charts) {
      chart.update()
      asZoomable(chart).resetZoom()
    }
    markActiveRange()
  }

  for (const chart of charts) {
    chart.canvas.addEventListener('dblclick', () => {
      asZoomable(chart).resetZoom()
    })
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>(
    '[data-range]'
  )) {
    btn.addEventListener('click', () => {
      const range = btn.dataset['range'] as StatsRange | undefined
      if (
        range !== '3h' &&
        range !== '6h' &&
        range !== '12h' &&
        range !== '24h' &&
        range !== '3d' &&
        range !== '5d' &&
        range !== 'all'
      )
        return
      currentRange = range
      renderRange()
    })
  }
  document.getElementById('stats-zoom-in')?.addEventListener('click', () => {
    const first = charts[0]
    if (first) asZoomable(first).zoom(1.25)
  })
  document.getElementById('stats-zoom-out')?.addEventListener('click', () => {
    const first = charts[0]
    if (first) asZoomable(first).zoom(0.8)
  })
  document.getElementById('stats-reset')?.addEventListener('click', () => {
    for (const chart of charts) asZoomable(chart).resetZoom()
  })

  markActiveRange()
}

load().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Failed to load stats.')
})
