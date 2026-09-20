# Stats Page Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a new `/stats` page with two Chart.js line graphs from `/historical/vehicles/counts`.

**Architecture:** Hugo `content/stats.md` + `layouts/stats.html` loads new Vite bundle `static/stats.js` built from `map/src/stats.ts`. Transform layer `map/src/stats/history.ts` is pure + unit-tested; `stats.ts` handles fetch/render only.

**Tech Stack:** Hugo, Vite multi-entry, TypeScript, Chart.js (npm), Tailwind, Vitest.

---

### Task 1: Add chart.js dependency

**Files:**
- Modify: `map/package.json`
- Test: `map/pnpm-lock.yaml` updated

**Step 1: Add dep**

Run: `pnpm add chart.js` (in `map/`, never npm)
Expected: `chart.js` in dependencies, lock updated.

**Step 2: Verify install**

Run: `pnpm list chart.js` in `map/`
Expected: shows installed version.

### Task 2: Stats transform (TDD)

**Files:**
- Create: `map/src/stats/history.ts`
- Create: `map/src/stats/history.test.ts`

**Step 1: Write failing test**

```ts
import { describe, it, expect } from 'vitest'
import { toLineChartData } from './history'

const snap = (timestamp: string, totals_by_line: Record<string, number>, totalsByType: Record<string, number>) => ({
  timestamp,
  counts: {
    light_rail: { total: totalsByType.light_rail ?? 0 },
    heavy_rail: { total: totalsByType.heavy_rail ?? 0 },
    regional_rail: { total: totalsByType.regional_rail ?? 0 },
    bus: { total: totalsByType.bus ?? 0 },
  },
  totals_by_line,
})

describe('toLineChartData', () => {
  it('maps snapshots to labels + line/type series', () => {
    const out = toLineChartData([
      snap('2026-09-03T02:26:59.000Z', { RL: 18, GL: 53 }, { light_rail: 55, heavy_rail: 37, regional_rail: 21, bus: 19 }),
    ] as never)
    expect(out.labels).toEqual(['2026-09-03T02:26:59.000Z'])
    expect(out.byLine.RL).toEqual([18])
    expect(out.byType.light_rail).toEqual([55])
  })
  it('defaults missing values to 0', () => {
    const out = toLineChartData([snap('t', {}, {})] as never)
    expect(out.byLine.RL).toEqual([0])
    expect(out.byType.bus).toEqual([0])
  })
})
```

**Step 2: Run test, expect FAIL**

Run: `pnpm test src/stats/history.test.ts` in `map/`
Expected: FAIL, module not found.

**Step 3: Minimal implementation**

```ts
export const LINE_KEYS = ['RL', 'GL', 'BL', 'OL', 'SL', 'CR'] as const
export const TYPE_KEYS = ['light_rail', 'heavy_rail', 'regional_rail', 'bus'] as const
// toLineChartData(snapshots) -> { labels, byLine: Record<LineKey, number[]>, byType: Record<TypeKey, number[]> }
// labels = snapshots.map(s => s.timestamp); missing counts default to 0
```

**Step 4: Run test, expect PASS**

Run: `pnpm test src/stats/history.test.ts` in `map/`
Expected: PASS.

### Task 3: Stats entry + Vite multi-entry

**Files:**
- Create: `map/src/stats.ts`
- Modify: `map/vite.config.ts`
- Modify: `map/src/vite-env.d.ts` (only if needed)

**Step 1: Implement `stats.ts`**

Fetch `${getConfig().vehiclesUrl}/historical/vehicles/counts`, transform via Task 2, render two `Chart` line charts on `#stats-lines` + `#stats-types` canvases. Handle loading/error text in `#stats-status`. No filtering — all snapshots as-is.

**Step 2: Multi-entry build**

```ts
input: {
  main: resolve(..., 'src/main.ts'),
  stats: resolve(..., 'src/stats.ts'),
},
output: { entryFileNames: '[name].js', ... } // main.js? keep app.js compat
```

Constraint: keep existing `static/app.js` output name for map (rename-safe: map `main` -> `app`). Verify `layouts/index.html` still loads `/app.css` + `/app.js`.

**Step 3: Verify**

Run: `pnpm build` in `map/`; check `static/stats.js` exists.
Expected: build PASS, no `app.js` regression.

### Task 4: Hugo /stats page

**Files:**
- Create: `content/stats.md` (title "Vehicle Stats", layout `stats`)
- Create: `layouts/stats.html` (standalone dark slate, back-to-map link, 2 canvases, loads `/stats.js`)

Follow `layouts/_default/single.html` styling; reuse `baseof.html` blocks (`head`, `main`).

**Step 1: Manual verify**

Run: `task build` then `hugo server`; visit `/stats/`.
Expected: two line graphs render, no console errors.

### Task 5: Full verification (no commits — keep uncommitted per user preference)

Run in `map/`: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`
Expected: all PASS.

## Self-review checklist

- [ ] No `npm`/`npx` used (only `pnpm`)
- [ ] No commits made
- [ ] Two charts render from live API shape
- [ ] Existing map bundle unaffected
