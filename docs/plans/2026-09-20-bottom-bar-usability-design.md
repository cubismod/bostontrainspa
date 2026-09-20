# Bottom Bar Usability — Design (2026-09-20)

## Problem
7 icon-only buttons in `layouts/index.html` `#bottom-menu` are unclear to new users:
`toggle-random-tracking` (shuffle), `follow-location` (my_location), `alerts-button` (caution.svg), `counts-button` (rail_plain.svg), `theme-button` (color dot), `nearby-button` (radar), `info-button` (hardware.svg). No visible labels, custom SVGs lack affordance.

## Goal
Keep 3 primary actions visible, move rest to labeled More sheet. Minimal change, reuse existing modals/stores, no new deps.

## Part 1 — Bottom bar (approved)
Keep in `layouts/index.html`:
- Follow (`my_location` / `gps_fixed`)
- Nearby (`radar`)
- Alerts (`caution.svg`)
- New More (`menu` Material Symbol)

Each gets tiny visible label under icon (`Follow` / `Nearby` / `Alerts` / `More`) via `.app-bottom-label`, plus existing `aria-label` + `title` kept for a11y/tooltips.

Remove from bar: Random, Counts, Theme, Info.

## Part 2 — More sheet + renames (approved)
- New Alpine state `modals.moreOpen` in `map/src/ui-store.ts`, wired via `setModalState` / `modalStack` pattern in `map/src/dashboard-modals.ts`.
- Bottom sheet (reuse modal backdrop pattern) with 4 rows:
  - Vehicle counts — `bar_chart` — "Live totals by line" → opens `countsOpen`
  - Theme — `palette` — "Map accent color" → opens `themeOpen`
  - Random ride — `shuffle` — "Follow a random vehicle" → toggles `randomTrackingActive`
  - Settings & info — `settings` — "Map style, dark mode, credits" → opens `infoOpen`
- Replace `rail_plain.svg` → `bar_chart`, `hardware.svg` → `settings`. Keep `caution.svg`, `radar`, `my_location` since labels fix clarity.
- No onboarding tour (out of scope per YAGNI).

## Verification
- `task typecheck`, `task lint`, `task test` (update `modal-bindings.test.ts`, `dashboard-modals.test.ts` for `moreOpen`).
- Manual: mobile 360px + desktop, check labels truncate correctly, Escape closes More → underlying modal stack intact.

## Out of scope
First-run coachmarks, long-press tooltips, restructuring map-style controls inside Info modal.
