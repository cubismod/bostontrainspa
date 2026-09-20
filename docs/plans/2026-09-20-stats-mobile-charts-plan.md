# Stats Mobile Charts Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make `/stats/` charts usable on mobile for wide time ranges with synced pinch-zoom plus global range/reset buttons.

**Architecture:** Extend `map/src/stats/zoom.ts` with touch-aware pinch/pan options, add pure `map/src/stats/range.ts` for time-window slicing, add one sticky control bar in `layouts/_default/stats.html`, wire range state + cross-chart zoom sync in `map/src/stats.ts`. No new dependencies.

**Tech Stack:** TypeScript, Chart.js 4 + chartjs-plugin-zoom 2, Hugo layout, Vitest, pnpm (never npm).

**Constraints:** Work off current branch `charts-mobile`. DO NOT COMMIT — keep all work uncommitted per user preference (skill default of per-step commits is explicitly overridden).

---

### Task 1: Range filter helper (TDD)

**Files:**
- Create: `map/src/stats/range.ts`
- Create: `map/src/stats/range.test.ts`
- Test: `map/src/stats/range.test.ts`

**Step 1: Write the failing test**

```ts
import { describe, it, expect } from 'vitest'
import { filterByRange } from './range'

const snap = (timestamp: string) => ({ timestamp }) as never
const NOW = new Date('2026-09-20T12:00:00.000Z').getTime()

describe('filterByRange', () => {
  it('returns all snapshots for all', () => {
    const snaps = [snap('2026-09-01T00:00:00.000Z'), snap('2026-09-20T11:00:00.000Z')]
    expect(filterByRange(snaps, 'all', NOW)).toEqual(snaps)
  })
  it('slices to last 24h inclusive', () => {
    const snaps = [
      snap('2026-09-19T11:59:59.000Z'),
      snap('2026-09-19T12:00:00.000Z'),
      snap('2026-09-20T12:00:00.000Z')
    ]
    expect(filterByRange(snaps, '24h', NOW).map((s: { timestamp: string }) => s.timestamp)).toEqual([
      '2026-09-19T12:00:00.000Z',
      '2026-09-20T12:00:00.000Z'
    ])
  })
  it('slices 7d and 30d by timestamp', () => {
    const snaps = [snap('2026-09-10T12:00:00.000Z'), snap('2026-09-15T12:00:00.000Z')]
    expect(filterByRange(snaps, '7d', NOW)).toHaveLength(1)
    expect(filterByRange(snaps, '30d', NOW)).toHaveLength(2)
  })
  it('returns [] for empty or invalid timestamps', () => {
    expect(filterByRange([], '24h', NOW)).toEqual([])
    expect(filterByRange([snap('not-a-date')], '24h', NOW)).toEqual([])
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm test src/stats/range.test.ts` in `map/`
Expected: FAIL with "Failed to resolve import ./range" (module does not exist).

**Step 3: Write minimal implementation**

```ts
export type StatsRange = '24h' | '7d' | '30d' | 'all'

const RANGE_MS: Record<Exclude<StatsRange, 'all'>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000
}

export function filterByRange<T extends { timestamp: string }>(
  snapshots: T[],
  range: StatsRange,
  now: number = Date.now()
): T[] {
  if (range === 'all') return snapshots
  const cutoff = now - RANGE_MS[range]
  return snapshots.filter((s) => {
    const t = new Date(s.timestamp).getTime()
    return Number.isFinite(t) && t >= cutoff && t <= now
  })
}
```

**Step 4: Run test to verify it passes**

Run: `pnpm test src/stats/range.test.ts` in `map/`
Expected: PASS (4 tests).

**Step 5: Do NOT commit (explicit constraint — keep uncommitted)**

---

### Task 2: Touch-aware zoom options (TDD)

**Files:**
- Modify: `map/src/stats/zoom.ts`
- Modify: `map/src/stats/zoom.test.ts`
- Test: `map/src/stats/zoom.test.ts`

**Step 1: Extend the failing test**

Add to `map/src/stats/zoom.test.ts`:

```ts
it('enables pinch zoom with x limits', () => {
  const opts = getCategoryZoomOptions()
  expect(opts.plugins.zoom.zoom?.pinch?.enabled).toBe(true)
  expect(opts.plugins.zoom.limits?.x?.min).toBe('original')
  expect(opts.plugins.zoom.limits?.x?.max).toBe('original')
})

it('uses no modifier key on touch devices', () => {
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 2, configurable: true })
  const touchOpts = getCategoryZoomOptions()
  expect(touchOpts.plugins.zoom.pan?.modifierKey).toBeUndefined()
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 0, configurable: true })
  const desktopOpts = getCategoryZoomOptions()
  expect(desktopOpts.plugins.zoom.pan?.modifierKey).toBe('ctrl')
})
```

Note: `zoom.test.ts` runs in node env by default — `window` may be undefined. If so, use `vi.stubGlobal('navigator', { maxTouchPoints: 2 })` instead; keep whichever works and adjust plan file only if needed (do not expand scope).

**Step 2: Run test to verify it fails**

Run: `pnpm test src/stats/zoom.test.ts` in `map/`
Expected: FAIL — `pinch` undefined, `limits` undefined.

**Step 3: Write minimal implementation**

Replace `map/src/stats/zoom.ts` with:

```ts
export interface CategoryZoomOptions {
  plugins: {
    zoom: {
      pan: { enabled: boolean; mode: 'x'; modifierKey?: 'ctrl' }
      zoom: {
        drag: { enabled: boolean }
        pinch: { enabled: boolean }
        mode: 'x'
        onZoomComplete?: (args: { chart: unknown }) => void
      }
      limits?: { x: { min: 'original'; max: 'original' } }
    }
  }
}

function isTouchDevice(): boolean {
  try {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.maxTouchPoints === 'number' &&
      navigator.maxTouchPoints > 0
    )
  } catch {
    return false
  }
}

export function getCategoryZoomOptions(
  onZoomComplete?: CategoryZoomOptions['plugins']['zoom']['zoom']['onZoomComplete']
): CategoryZoomOptions {
  const touch = isTouchDevice()
  return {
    plugins: {
      zoom: {
        pan: {
          enabled: true,
          mode: 'x',
          ...(touch ? {} : { modifierKey: 'ctrl' as const })
        },
        zoom: {
          drag: { enabled: true },
          pinch: { enabled: true },
          mode: 'x',
          ...(onZoomComplete ? { onZoomComplete } : {})
        },
        limits: { x: { min: 'original', max: 'original' } }
      }
    }
  }
}
```

**Step 4: Run test to verify it passes**

Run: `pnpm test src/stats/zoom.test.ts` in `map/`
Expected: PASS (existing 2 + new 2).

**Step 5: Do NOT commit (explicit constraint — keep uncommitted)**

---

### Task 3: Sticky control bar in stats layout

**Files:**
- Modify: `layouts/_default/stats.html:25-31`
- Test: manual DOM check (buttons exist)

**Step 1: Add control bar + responsive hint + touch CSS**

After the `<p id="stats-status">` block, insert:

```html
<div class="sticky top-0 z-10 mt-4 flex flex-wrap items-center gap-2 bg-slate-950/90 py-2 backdrop-blur" role="toolbar" aria-label="Chart time range and zoom">
  <button data-range="24h" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200">24h</button>
  <button data-range="7d" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200">7d</button>
  <button data-range="30d" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200">30d</button>
  <button data-range="all" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200">All</button>
  <span class="mx-1 h-4 w-px bg-white/10"></span>
  <button id="stats-zoom-in" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200" aria-label="Zoom in">+</button>
  <button id="stats-zoom-out" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200" aria-label="Zoom out">−</button>
  <button id="stats-reset" class="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-200">Reset</button>
</div>
<p class="mt-1 hidden text-xs text-slate-500 sm:block">Drag to zoom, Ctrl-drag to pan, double-click to reset.</p>
<p class="mt-1 text-xs text-slate-500 sm:hidden">Pinch to zoom, drag sideways to pan, tap Reset to reset.</p>
```

Replace the existing single hint `<p class="mt-1 text-xs text-slate-500">Drag to zoom…</p>` with the two responsive hints above. Change each chart container `class="relative mt-4 h-80"` → `class="relative mt-4 h-72 sm:h-80"` and add `style="touch-action: pan-y"` on each of the 5 container divs.

**Step 2: Verify markup**

Run: `pnpm build` in `map/` then `task build:hugo` at repo root; open built `/stats/` HTML and confirm `#stats-reset`, `[data-range]`, responsive hints present.
Expected: buttons render, no Hugo errors.

**Step 3: Do NOT commit (explicit constraint — keep uncommitted)**

---

### Task 4: Wire range state + zoom sync in stats.ts

**Files:**
- Modify: `map/src/stats.ts:60-230`
- Test: `pnpm test` full suite + manual mobile-viewport check

**Step 1: Implement wiring (no new test file — covered by Tasks 1-2 + manual check)**

Key changes to `map/src/stats.ts`:
1. Import `filterByRange, type StatsRange` from `./stats/range`.
2. Keep raw snapshots: `let allCounts: HistoricalCountSnapshot[]`, `let allSpeeds: HistoricalSpeedSnapshot[]`, `let currentRange: StatsRange = 'all'`, `let charts: Chart[] = []`, `let isSyncing = false`.
3. Extract `renderRange()` that filters both arrays by `currentRange`, runs `toLineChartData` / `toSpeedChartData`, assigns `chart.data.labels` + datasets, calls `chart.update()`, then `chart.resetZoom()`. On empty labels: `setStatus('No snapshots in selected range.')` and return early without throwing.
4. Build `baseOptions` with `getCategoryZoomOptions(({ chart }) => syncZoom(chart as Chart))` where `syncZoom(source)` copies `source.scales.x.min/max` to every other chart via `c.zoomScale('x', { min, max })` guarded by `isSyncing`.
5. Wire buttons: `document.querySelectorAll('[data-range]')` → set `currentRange`, call `renderRange()`; `#stats-zoom-in` → `charts[0]?.zoom(1.25)`; `#stats-zoom-out` → `charts[0]?.zoom(0.8)`; `#stats-reset` → `charts.forEach((c) => c.resetZoom())`. Keep existing `dblclick → resetZoom` handler. Set `aria-pressed` on active range button.

**Step 2: Run checks**

Run in `map/`: `pnpm typecheck`, `pnpm lint`, `pnpm test`
Expected: typecheck clean, lint clean, all tests PASS (existing ~213 + new ~6).

**Step 3: Manual mobile check**

Run: `pnpm build` in `map/`; serve and emulate iPhone-width viewport; cycle 24h/7d/30d/All, pinch-zoom one chart and confirm all 5 follow, tap Reset.
Expected: no console errors, page vertical scroll still works with one-finger swipe.

**Step 4: Do NOT commit (explicit constraint — keep uncommitted)**

---

### Task 5: Full verification (no commits)

**Step 1: Run repo checks**

Run at repo root: `task ci` (or if too heavy: `pnpm --dir map format:check && pnpm --dir map lint && pnpm --dir map typecheck && pnpm --dir map test`)
Expected: all PASS.

**Step 2: Report — leave `git status` showing modified files uncommitted for user review.**

---

## Self-review checklist

- [ ] No `npm`/`npx` used (only `pnpm`/`pnpx`)
- [ ] No commits made (uncommitted per user preference)
- [ ] Worked off `charts-mobile` branch, no worktree created
- [ ] Pinch enabled, desktop ctrl-pan preserved, x-limits set
- [ ] Single synced control bar, all 5 charts follow range + zoom
- [ ] Empty-range handled via status text, no throw
