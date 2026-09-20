import { Chart, registerables } from 'chart.js'
import zoomPlugin from 'chartjs-plugin-zoom'
import { getCategoryZoomOptions } from './stats/zoom'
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

Chart.register(...registerables, zoomPlugin)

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

function setStatus(message: string): void {
  const el = document.getElementById('stats-status')
  if (el) el.textContent = message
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

async function load(): Promise<void> {
  setStatus('Loading vehicle history…')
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
  const chartData = toLineChartData(data.snapshots ?? [])
  if (chartData.labels.length === 0) {
    setStatus('No historical snapshots available.')
    return
  }
  const labels = chartData.labels.map(shortLabel)
  const zoom = getCategoryZoomOptions()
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

  const charts: Chart[] = []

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

  const speedData = toSpeedChartData(speedsData.snapshots ?? [])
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

  for (const chart of charts) {
    chart.canvas.addEventListener('dblclick', () => {
      chart.resetZoom()
    })
  }

  setStatus(
    `${chartData.labels.length} snapshots, ${chartData.labels[0] ?? ''} → ${chartData.labels[chartData.labels.length - 1] ?? ''}`
  )
}

load().catch((err: unknown) => {
  setStatus(err instanceof Error ? err.message : 'Failed to load stats.')
})
