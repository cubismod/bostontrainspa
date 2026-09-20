# Stats Mobile Charts Design — 2026-09-20

Goal: make `/stats/` charts usable on mobile for wide time ranges via synced pinch + buttons.

## 1. Touch interaction + layout

- `map/src/stats/zoom.ts`: touch-aware builder. Keep desktop drag-zoom + ctrl-drag/wheel pan. Add `pinch: { enabled: true }`, touch pan `mode: 'x'` with no `modifierKey` (detect via `navigator.maxTouchPoints > 0`), `limits.x = { min: 'original', max: 'original' }`.
- `layouts/_default/stats.html`: single sticky control bar (`sticky top-0 z-10 backdrop-blur`) with range buttons `24h | 7d | 30d | All` (`data-range`) + `- / + / Reset`. Responsive hint text (desktop: drag/ctrl/reset; mobile: pinch/drag/reset). Containers `h-72 sm:h-80`, canvas CSS `touch-action: pan-y`.
- `map/src/stats.ts`: single `Chart[]` registry; `onZoomComplete` on any chart syncs scale min/max to other 4 via `zoomScale()`.

## 2. Data, sync, verification

- Keep raw snapshots in memory. New pure `map/src/stats/range.ts`: `filterByRange(snapshots, range, now)` slices by timestamp. No downsampling (YAGNI; `pointRadius: 0` handles ~2k points; range slicing is the perf fix).
- Range click: re-run `toLineChartData` / `toSpeedChartData` on filtered slice, assign `chart.data`, `chart.update()`, `resetZoom()`. `- / +` call `chart.zoom(1.25 / 0.8)` on first chart; sync propagates.
- Empty range: `setStatus('No snapshots in selected range.')`, no throw. `isSyncing` guard prevents `onZoomComplete` loops. Default pinch-enabled if touch detection unavailable.
- Tests: `range.test.ts` (boundaries, empty, unsorted), extend `zoom.test.ts` (pinch, no-modifier touch pan, limits). Verify with `task build:vite` + mobile viewport pinch/range cycle + `pnpm typecheck/lint/test`. No new deps.
