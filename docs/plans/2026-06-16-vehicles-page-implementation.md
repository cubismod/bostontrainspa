# Vehicles Page Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a `/vehicles` page with a real-time, filterable, sortable table of all active vehicles using the existing SSE stream.

**Architecture:** New Hugo layout + new Vite entry point (`vehicles.ts`) that reuses the SSE client, types, and utilities from the map. Alpine.js handles reactive table state (sorting, filtering). No Leaflet loaded on this page.

**Tech Stack:** Hugo, Vite, TypeScript, Alpine.js, Tailwind CSS, SSE (EventSource)

---

### Task 1: Add Vite multi-entry for vehicles

**Files:**
- Modify: `map/vite.config.ts:26-47`
- Modify: `map/package.json:46-50`

**Step 1: Update vite.config.ts to support two entry points**

Change the `input` from a single file to an object with two entries:

```typescript
// map/vite.config.ts — rollupOptions.input (line 28-31)
input: {
  main: resolve(
    fileURLToPath(new URL('.', import.meta.url)),
    'src/main.ts'
  ),
  vehicles: resolve(
    fileURLToPath(new URL('.', import.meta.url)),
    'src/vehicles.ts'
  )
},
```

Update `entryFileNames` in output to use `[name].js`:

```typescript
// map/vite.config.ts — rollupOptions.output (line 33)
entryFileNames: '[name].js',
```

**Step 2: Add vehicles.ts to sideEffects in package.json**

```json
// map/package.json — sideEffects
"sideEffects": [
  "*.css",
  "src/map.ts",
  "src/main.ts",
  "src/vehicles.ts"
]
```

**Step 3: Verify build still works**

Run: `task build:vite`
Expected: Builds without error, produces `static/main.js` and `static/vehicles.js` (plus `static/app.css`)

**Step 4: Commit**

```bash
git add map/vite.config.ts map/package.json
git commit -m "chore: add vehicles entry point to vite config"
```

---

### Task 2: Create carriages.ts helper

**Files:**
- Create: `map/src/carriages.ts`
- Create: `map/src/__tests__/carriages.test.ts`

**Step 1: Write the failing test**

```typescript
// map/src/__tests__/carriages.test.ts
import { describe, it, expect } from 'vitest'
import { renderCarriagePills, getLineGroup } from '../carriages'

describe('getLineGroup', () => {
  it('returns correct group for Red line', () => {
    expect(getLineGroup('Red')).toBe('red')
  })
  it('returns correct group for Green-B', () => {
    expect(getLineGroup('Green-B')).toBe('green')
  })
  it('returns correct group for CR-Worcester', () => {
    expect(getLineGroup('CR-Worcester')).toBe('commuter')
  })
  it('returns correct group for Amtrak', () => {
    expect(getLineGroup('Amtrak')).toBe('amtrak')
  })
  it('returns correct group for Silver Line', () => {
    expect(getLineGroup('SL1')).toBe('silver')
  })
})

describe('renderCarriagePills', () => {
  it('returns empty string for empty carriages', () => {
    expect(renderCarriagePills([], 'Red')).toBe('')
  })
  it('returns empty string for undefined carriages', () => {
    expect(renderCarriagePills(undefined, 'Red')).toBe('')
  })
  it('renders correct number of pills', () => {
    const html = renderCarriagePills(['1', '2', '3'], 'Red')
    expect(html).toContain('aria-label="3 carriages"')
  })
  it('includes line color in pill style', () => {
    const html = renderCarriagePills(['1'], 'Red')
    expect(html).toContain('#FA2D27')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `task test`
Expected: FAIL — `carriages.ts` not found

**Step 3: Write minimal implementation**

```typescript
// map/src/carriages.ts
import { return_colors } from './utils'

const LINE_GROUP_COLORS: Record<string, string> = {
  red: '#FA2D27',
  blue: '#2F5DA6',
  green: '#008150',
  orange: '#FD8A03',
  silver: '#9A9C9D',
  commuter: '#7B388C',
  amtrak: '#00537e'
}

export function getLineGroup(route: string): string {
  if (route.startsWith('Red') || route.startsWith('Mattapan')) return 'red'
  if (route.startsWith('Blue')) return 'blue'
  if (route.startsWith('Green')) return 'green'
  if (route.startsWith('Orange')) return 'orange'
  if (route.startsWith('SL') || route.startsWith('74') || route.startsWith('75'))
    return 'silver'
  if (route.startsWith('CR')) return 'commuter'
  if (
    route === 'Amtrak' ||
    route.startsWith('Acela') ||
    route.includes('Northeast Regional') ||
    route.includes('Downeaster')
  )
    return 'amtrak'
  return 'commuter'
}

export function getLineColor(route: string): string {
  return LINE_GROUP_COLORS[getLineGroup(route)] || return_colors(route)
}

export function renderCarriagePills(
  carriages: string[] | undefined,
  route: string
): string {
  if (!carriages || carriages.length === 0) return ''
  const color = getLineColor(route)
  const pills = carriages
    .map(
      () =>
        `<span class="inline-block h-[10px] w-[18px] rounded-sm border border-white/20" style="background-color:${color}"></span>`
    )
    .join('')
  return `<span class="flex items-center gap-0.5" aria-label="${carriages.length} carriages">${pills}</span>`
}
```

**Step 4: Run test to verify it passes**

Run: `task test`
Expected: PASS

**Step 5: Commit**

```bash
git add map/src/carriages.ts map/src/__tests__/carriages.test.ts
git commit -m "feat: add carriage pill rendering helper"
```

---

### Task 3: Create vehicles.ts entry point with SSE + Alpine table

**Files:**
- Create: `map/src/vehicles.ts`

**Step 1: Write vehicles.ts**

This is the core module. It:
1. Imports CSS + shared utilities
2. Fetches config
3. Creates an Alpine.js component with sort/filter state
4. Connects to the SSE stream
5. Exposes the component to `window` for Alpine `x-data`

```typescript
// map/src/vehicles.ts
import './styles/map.css'
import { createVehicleSSE, type VehicleSSE } from './sse'
import { getConfig } from './config'
import { getFeaturesArray } from './map-utils'
import { getRouteBadgeHtml, niceStatus, return_colors } from './utils'
import { getLineGroup, renderCarriagePills } from './carriages'
import type { VehicleFeature } from './types'

const LINE_LABELS: Record<string, string> = {
  red: 'Red',
  blue: 'Blue',
  green: 'Green',
  orange: 'Orange',
  silver: 'Silver',
  commuter: 'Commuter Rail',
  amtrak: 'Amtrak'
}

const LINE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'red', label: 'Red' },
  { key: 'blue', label: 'Blue' },
  { key: 'green', label: 'Green' },
  { key: 'orange', label: 'Orange' },
  { key: 'silver', label: 'Silver' },
  { key: 'commuter', label: 'CR' },
  { key: 'amtrak', label: 'Amtrak' }
]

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
  sortId: number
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
    sortId: parseInt(id, 10) || 0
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
          return (a.sortId - b.sortId) * dir
        }
        const aVal = (a as Record<string, string>)[col] || ''
        const bVal = (b as Record<string, string>)[col] || ''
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

    init() {
      const config = getConfig()
      this.sse = createVehicleSSE(
        `${config.vehiclesUrl}/vehicles/stream?delta=true`,
        {
          onData: (data) => {
            const features = getFeaturesArray(data?.features)
            this.vehicles = features
              .filter((f) => f.geometry.type === 'Point')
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
```

**Step 2: Extract getFeaturesArray to a shared module**

The `getFeaturesArray` function in `map.ts` is not exported. Create a small shared module so both `map.ts` and `vehicles.ts` can use it.

- Create: `map/src/map-utils.ts`

```typescript
// map/src/map-utils.ts
import type { VehicleFeature } from './types'

export function getFeaturesArray(
  features: VehicleFeature[] | Record<string, VehicleFeature> | null | undefined
): VehicleFeature[] {
  if (Array.isArray(features)) {
    return features
  } else if (features && typeof features === 'object') {
    return Object.values(features)
  }
  return []
}
```

Then update `map.ts` to import from `map-utils.ts` instead of defining it locally:
- Modify: `map/src/map.ts:172-181` — replace the local `getFeaturesArray` with `import { getFeaturesArray } from './map-utils'`
- Remove the local function definition at lines 172-181

**Step 3: Verify typecheck passes**

Run: `task typecheck`
Expected: PASS

**Step 4: Commit**

```bash
git add map/src/vehicles.ts map/src/map-utils.ts map/src/map.ts
git commit -m "feat: add vehicles page entry point with SSE table"
```

---

### Task 4: Create Hugo layout for /vehicles

**Files:**
- Create: `layouts/vehicles.html`

**Step 1: Write the layout**

```html
<!-- layouts/vehicles.html -->
<!doctype html>
<html lang="en">
  <head>
    {{ $title := "Vehicles" | printf "%s | %s" .Title }}
    {{ $description := "Live list of all active MBTA vehicles." }}
    {{ $image := site.Params.social_image | default "/android-chrome-512x512.png" | absURL }}
    {{ $publisher := site.Params.author | default site.Title }}
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <meta name="theme-color" content="#020617" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="Train Tracker" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="description" content="{{ $description }}" />
    <meta name="author" content="{{ $publisher }}" />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="{{ .Permalink }}" />
    <title>{{ $title }}</title>
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="{{ site.Title }}" />
    <meta property="og:title" content="{{ $title }}" />
    <meta property="og:description" content="{{ $description }}" />
    <meta property="og:url" content="{{ .Permalink }}" />
    <meta property="og:image" content="{{ $image }}" />
    <meta property="og:locale" content="en_US" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="{{ $title }}" />
    <meta name="twitter:description" content="{{ $description }}" />
    <meta name="twitter:image" content="{{ $image }}" />
    <link rel="manifest" href="/site.webmanifest" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="preconnect" href="{{ site.Params.vehicles_url }}" crossorigin />
    <link rel="stylesheet" href="/app.css" />
    <script>
      window.__CONFIG__ = {
        vehiclesUrl: "{{ site.Params.vehicles_url }}",
        bosUrl: "{{ site.Params.bos_url }}",
        mtKey: "{{ site.Params.mt_key }}",
      };
    </script>
  </head>
  <body class="bg-slate-950 text-slate-100 min-h-screen font-[var(--app-font-sans)]" style="padding-top: env(safe-area-inset-top)">
    <div x-data="window.vehiclesTableApp()" x-init="init()" x-destroy="destroy()">
      <!-- Header -->
      <header class="sticky top-0 z-10 border-b border-white/10 bg-slate-950/95 backdrop-blur-md">
        <div class="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div class="flex items-center gap-3">
            <a href="/" class="inline-flex items-center justify-center rounded-full border border-white/10 bg-white/5 p-2 transition hover:border-white/25 hover:bg-white/10" aria-label="Back to map">
              <span class="material-symbols-rounded text-lg">arrow_back</span>
            </a>
            <div>
              <h1 class="text-sm font-semibold uppercase tracking-[0.2em] text-slate-300">Vehicles</h1>
              <p class="text-xs text-slate-500" x-show="!loading">
                <span x-text="activeCount"></span> active
                <span x-show="filter !== 'all'"> on <span x-text="filter"></span></span>
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold"
                  :class="connected ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200' : 'border-amber-400/40 bg-amber-500/20 text-amber-200'">
              <span class="h-1.5 w-1.5 rounded-full" :class="connected ? 'bg-emerald-400' : 'bg-amber-400'"></span>
              <span x-text="connected ? 'Live' : 'Connecting...'"></span>
            </span>
          </div>
        </div>
      </header>

      <!-- Filter bar -->
      <div class="border-b border-white/5 bg-slate-950/80">
        <div class="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2 sm:px-6">
          <template x-for="f in [
            {key:'all',label:'All',color:''},
            {key:'red',label:'Red',color:'#FA2D27'},
            {key:'blue',label:'Blue',color:'#2F5DA6'},
            {key:'green',label:'Green',color:'#008150'},
            {key:'orange',label:'Orange',color:'#FD8A03'},
            {key:'silver',label:'Silver',color:'#9A9C9D'},
            {key:'commuter',label:'CR',color:'#7B388C'},
            {key:'amtrak',label:'Amtrak',color:'#00537e'}
          ]" :key="f.key">
            <button
              @click="setFilter(f.key)"
              :class="filter === f.key
                ? 'border-white/30 text-white'
                : 'border-white/10 text-slate-400 hover:border-white/20 hover:text-slate-200'"
              class="inline-flex shrink-0 items-center rounded-full border px-3 py-1.5 text-xs font-semibold transition"
              :style="filter === f.key && f.color ? `background-color:${f.color}20;border-color:${f.color}60` : ''"
              x-text="f.label"
            ></button>
          </template>
        </div>
      </div>

      <!-- Loading state -->
      <div x-show="loading" class="flex items-center justify-center py-24">
        <div class="flex flex-col items-center gap-3">
          <div class="h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-slate-200"></div>
          <p class="text-sm text-slate-400">Loading vehicles...</p>
        </div>
      </div>

      <!-- Empty state -->
      <div x-show="!loading && filteredVehicles.length === 0" class="flex items-center justify-center py-24">
        <p class="text-sm text-slate-400">No vehicles currently in service.</p>
      </div>

      <!-- Table -->
      <div x-show="!loading && filteredVehicles.length > 0" class="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div class="overflow-x-auto rounded-lg border border-white/10">
          <table class="w-full text-xs">
            <thead>
              <tr class="border-b border-white/10 bg-white/5">
                <th @click="toggleSort('route')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  Route<span x-text="sortIndicator('route')"></span>
                </th>
                <th @click="toggleSort('id')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  ID<span x-text="sortIndicator('id')"></span>
                </th>
                <th @click="toggleSort('status')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  Status<span x-text="sortIndicator('status')"></span>
                </th>
                <th @click="toggleSort('stop')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  Stop<span x-text="sortIndicator('stop')"></span>
                </th>
                <th @click="toggleSort('destination')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  Destination<span x-text="sortIndicator('destination')"></span>
                </th>
                <th @click="toggleSort('occupancy')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  Occupancy<span x-text="sortIndicator('occupancy')"></span>
                </th>
                <th @click="toggleSort('eta')" class="cursor-pointer px-3 py-2.5 text-left font-semibold text-slate-300 hover:text-white transition">
                  ETA<span x-text="sortIndicator('eta')"></span>
                </th>
                <th class="px-3 py-2.5 text-left font-semibold text-slate-300">Cars</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/5">
              <template x-for="v in filteredVehicles" :key="v.id">
                <tr class="hover:bg-white/5 transition">
                  <td class="px-3 py-2.5" x-html="v.routeBadge"></td>
                  <td class="px-3 py-2.5 font-mono text-slate-200" x-text="v.id"></td>
                  <td class="px-3 py-2.5">
                    <span class="inline-flex items-center rounded border border-sky-300 bg-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-950" x-text="v.status"></span>
                  </td>
                  <td class="max-w-[200px] truncate px-3 py-2.5 text-slate-300" x-text="v.stop"></td>
                  <td class="max-w-[200px] truncate px-3 py-2.5 text-slate-300" x-text="v.destination"></td>
                  <td class="px-3 py-2.5 text-slate-300" x-text="v.occupancy"></td>
                  <td class="px-3 py-2.5 text-slate-300" x-text="v.eta"></td>
                  <td class="px-3 py-2.5" x-html="v.carriagesHtml"></td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <script defer src="/vehicles.js"></script>
  </body>
</html>
```

**Step 2: Verify Hugo can serve the page**

Run: `task build:vite` then `hugo server --config hugo.local.toml`
Expected: `/vehicles/` loads with the table page, SSE connects, table populates

**Step 3: Commit**

```bash
git add layouts/vehicles.html
git commit -m "feat: add /vehicles page layout"
```

---

### Task 5: Add vehicles page styles to map.css

**Files:**
- Modify: `map/src/styles/map.css`

**Step 1: Add minimal page-specific styles**

Append to the end of `map.css`:

```css
/* Vehicles page table */
.vehicles-table tbody tr {
  transition: background-color 0.15s ease;
}

.vehicles-table th {
  user-select: none;
  white-space: nowrap;
}

.route-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
}
```

**Step 2: Run format + typecheck**

Run: `task format && task typecheck`
Expected: PASS

**Step 3: Commit**

```bash
git add map/src/styles/map.css
git commit -m "style: add vehicles page table styles"
```

---

### Task 6: Run full CI and verify

**Files:** None (verification only)

**Step 1: Run full CI checks**

Run: `task ci`
Expected: All PASS (format, lint, typecheck, test)

**Step 2: Manual verification**

1. Run `task dev` to start the dev server
2. Open `http://localhost:1313/vehicles/` (or the Hugo server port)
3. Verify:
   - Page loads with dark theme, header, filter bar
   - SSE connects (Live indicator turns green)
   - Table populates with vehicles
   - Clicking filter pills filters the table
   - Clicking column headers sorts the table
   - Carriage pills render with correct line colors
   - "Back to map" link works
   - Responsive layout works on narrow viewport

**Step 3: Commit any fixes if needed**
