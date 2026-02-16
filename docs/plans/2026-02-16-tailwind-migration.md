# Tailwind Migration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace template-driven custom CSS with Tailwind utilities, retaining only necessary third-party and global hooks.

**Architecture:** Move UI styling into Hugo template classes, keep Leaflet and dynamic DOM styling in `map/src/styles/map.css`. Remove custom class selectors from CSS when their styles are expressed via Tailwind utilities in templates. Preserve keyframes and third-party overrides.

**Tech Stack:** Hugo templates, Tailwind CSS (via Vite), Leaflet, TypeScript

---

### Task 1: Inventory custom class usage and dependencies

**Files:**
- Modify: `layouts/index.html`
- Modify: `map/src/styles/map.css`
- Review: `map/src/**/*.ts`

**Step 1: Write the failing test**

Create a short manual checklist to act as the “test” for this refactor:

```
- Map fills viewport with no scrollbars
- Controls bar sticks to bottom, readable at desktop/mobile
- Toggle switches animate and respond to focus
- Tracking stop button styling + hover/active states
- Live status badges visible with correct colors
- Loading overlay centers and spinner animates
- Leaflet clusters, controls, tooltips still styled
```

**Step 2: Run test to verify it fails**

Run: `task dev` (or `task dev:vite` + `task serve`)
Expected: current UI uses custom classes (baseline reference only)

**Step 3: Write minimal implementation**

Use `rg` to find custom class hooks in templates and CSS (e.g., `.controls-section`, `.control-group`, `.toggle-switch`, `.slider`, `.live-badge`, `.tracking-stop-btn`, `.map-loading-*`, `.noselect`, `.mode-note`). Note any classnames referenced from JS so they are not removed without replacement.

**Step 4: Run test to verify it passes**

No code change yet; checklist remains the baseline reference.

**Step 5: Commit**

No commit in this task.

### Task 2: Convert template UI to Tailwind utilities

**Files:**
- Modify: `layouts/index.html`

**Step 1: Write the failing test**

Capture current markup snapshot as a baseline (manual; no command required).

**Step 2: Run test to verify it fails**

Not applicable; manual baseline only.

**Step 3: Write minimal implementation**

Replace custom class usage with Tailwind utilities:
- Convert `.controls-section` to Tailwind classes for fixed positioning, backdrop blur, padding, gap, and typography.
- Replace `.control-group` with flex/spacing utilities.
- Replace `.live-badge` with inline-block, rounded-full, border, text sizing, font weight, and padding utilities (keep per-instance color utilities already present).
- Replace `.toggle-switch` + `.slider` with `peer`-based Tailwind toggle (checkbox + span), including focus ring and checked colors.
- Replace `.tracking-stop-btn` with Tailwind classes for hidden state, borders, hover/active, and sizing.
- Replace `.mode-note` inline styles with Tailwind utilities; keep `id` and `hidden` so JS can reveal it.
- Replace `.noselect` with `select-none` (and any other needed utilities).
- Remove unused custom wrapper class (e.g., `info-modal-content`) if it has no CSS.

**Step 4: Run test to verify it passes**

Run: `task dev:vite`
Expected: Vite dev server starts without Tailwind errors; UI visually matches baseline.

**Step 5: Commit**

No commit in this task.

### Task 3: Remove redundant custom CSS and keep required hooks

**Files:**
- Modify: `map/src/styles/map.css`

**Step 1: Write the failing test**

List CSS sections that must remain: imports, global html/body sizing, `#map` container rules (if not fully moved to Tailwind), Leaflet overrides (`.leaflet-*`), marker clusters, tracked overlays, and keyframes.

**Step 2: Run test to verify it fails**

Not applicable; this is a refactor task.

**Step 3: Write minimal implementation**

Delete custom class selectors that are now expressed in `layouts/index.html` with Tailwind utilities:
- `.controls-section`, `.control-group`, `.toggle-switch`, `.slider`, `.live-badge`, `.tracking-stop-btn`, `.mode-note`, `.map-loading-*`, `.noselect`, and any related media-query blocks.
Keep only selectors that target Leaflet/third-party DOM or IDs (e.g., `#map`, `.leaflet-*`, `.marker-cluster-*`, `.tracked-*`, `@keyframes`).

**Step 4: Run test to verify it passes**

Run: `task build`
Expected: build completes; `app.css` generated; no missing selector errors.

**Step 5: Commit**

No commit in this task.

### Task 4: Verify JS dependencies on classnames

**Files:**
- Review/Modify: `map/src/**/*.ts`

**Step 1: Write the failing test**

Create a short list of DOM IDs/classes referenced in JS (e.g., `#tracking-stop-btn`, `#mode-conflict`).

DOM hooks referenced in `map/src/**/*.ts`:
- `#map`
- `#sse-status`
- `#tracking-status`
- `#tracking-stop-btn`
- `#follow-location`
- `#mode-conflict`
- `label[for='follow-location']`
- `#info-button`
- `#info-modal`
- `#info-modal-backdrop`
- `#info-modal-close`
- `.control-group` (via `closest()`)
- `.map-loading-overlay`

**Step 2: Run test to verify it fails**

Not applicable.

**Step 3: Write minimal implementation**

If any removed classnames are referenced, either update JS to target IDs/data-attrs or keep necessary classes in templates. Prefer IDs/data-attrs over new custom classes.

**Step 4: Run test to verify it passes**

Run: `task dev:vite`
Expected: map UI functions; no JS errors in console for missing selectors.

**Step 5: Commit**

No commit in this task.

### Task 5: Format, typecheck, and manual visual QA

**Files:**
- Modify: `layouts/index.html`
- Modify: `map/src/styles/map.css`

**Step 1: Write the failing test**

Use the checklist from Task 1.

**Step 2: Run test to verify it fails**

Run: `task format:check`
Expected: PASS (or identify formatting needed).

**Step 3: Write minimal implementation**

If format check fails, run: `task format`.

**Step 4: Run test to verify it passes**

Run: `task typecheck`
Expected: PASS
Run: `task dev` and visually check the checklist on desktop + mobile widths.
Expected: All checklist items pass.

**Step 5: Commit**

If requested, create a commit with a concise “why”-focused message.
