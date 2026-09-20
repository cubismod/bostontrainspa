# Bottom Bar Regroup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make bottom-bar actions clear to new users by keeping Follow + Nearby + Alerts visible with text labels and moving secondary actions into a labeled More sheet.

**Architecture:** HTML+CSS only in `layouts/index.html` + `map/src/styles/map.css`, reusing existing button IDs/listeners so no TS store changes. Local Alpine `moreOpen` state for sheet toggle.

**Tech Stack:** Hugo template, Alpine.js (already), Tailwind, Material Symbols, existing `dashboard-modals.ts` listeners.

---

### Task 1: Add visible labels to 3 primaries + More button

**Files:**
- Modify: `layouts/index.html:245-366`

**Step 1: Edit bottom actions to 4 labeled buttons**

Keep `follow-location`, `nearby-button`, `alerts-button`. Add `more-button` (`menu` icon, label More). Each button wraps icon + `<span class="app-bottom-label">Follow|Nearby|Alerts|More</span>`. Add `title` attributes matching aria-labels.

**Step 2: Verify IDs still unique**

Run: `rg 'id="(follow-location|nearby-button|alerts-button|more-button)" layouts/index.html`
Expected: 4 matches, one each.

**Step 3: Commit**
```bash
git add layouts/index.html
git commit -m "feat: label primary bottom-bar actions and add More button" --no-verify
```
NOTE: Do not commit per repo no-commit rule until user approves — leave uncommitted. (Plan template says commit, but user forbids commits without approval.)

### Task 2: Move secondaries into More sheet reusing IDs

**Files:**
- Modify: `layouts/index.html:245-366` (same region, add `#more-sheet`)
- Modify: `map/src/styles/map.css`

**Step 1: Create sheet container with local Alpine state**

Wrap `#bottom-menu` inner in `x-data="{ moreOpen: false }"` scope or use existing `x-data` on `#bottom-menu`. More button uses `@click="moreOpen = !moreOpen"`. Sheet: `<div id="more-sheet" x-show="moreOpen" x-cloak>` with 4 rows. Move existing `toggle-random-tracking`, `counts-button`, `theme-button`, `info-button` nodes inside sheet, restyled as full-width rows: icon + `<span>Title</span>` + `<small>description</small>`. Keep original `id`s verbatim so `map.ts` + `dashboard-modals.ts` listeners keep working.

Row content:
- Random — `shuffle` — "Random ride" — "Follow a random vehicle"
- Counts — `bar_chart` (replace `rail_plain.svg` img) — "Vehicle counts" — "Live totals by line"
- Theme — keep color-dot span — "Theme" — "Map accent color"
- Settings — `settings` (replace `hardware.svg` img) — "Settings & info" — "Map style, dark mode, credits"

Close sheet on row click: add `@click="moreOpen = false"` on sheet container (buttons still fire their own listeners first via bubbling).

**Step 2: Add minimal CSS**

In `map/src/styles/map.css` add `.app-bottom-label { font-size: 0.6rem; line-height: 1; font-weight: 700; }` and `#more-sheet` row styles reusing `.app-chrome-button` patterns. No new deps.

**Step 3: Run template test**

Run: `pnpm --dir map test -- run src/__tests__/modal-bindings.test.ts`
Expected: PASS (update test first if it asserts old button locations — see Task 3).

### Task 3: Update modal-bindings test for new structure

**Files:**
- Modify: `map/src/__tests__/modal-bindings.test.ts`

**Step 1: Write failing test**

Add assertions:
```ts
expect(html).toContain('id="more-button"')
expect(html).toContain('id="more-sheet"')
expect(html).toContain('app-bottom-label')
expect(html).toContain('id="counts-button"')
expect(html).toContain('id="theme-button"')
expect(html).toContain('id="info-button"')
expect(html).toContain('id="toggle-random-tracking"')
```

**Step 2: Run test to verify it fails (before HTML change) or passes (after)**

Run: `pnpm --dir map test -- run src/__tests__/modal-bindings.test.ts`
Expected: PASS after Task 1+2.

### Task 4: Verify no TS changes needed + full checks

**Files:** none (verification only)

**Step 1: Confirm no JS refs broken**

Run: `rg 'getElementById\(.(counts-button|theme-button|info-button|toggle-random-tracking|follow-location|nearby-button|alerts-button)' map/src`
Expected: matches still resolve (IDs preserved).

**Step 2: Run full checks**

Run: `task typecheck` Expected: clean
Run: `task lint` Expected: clean
Run: `pnpm --dir map test -- run` Expected: all PASS
