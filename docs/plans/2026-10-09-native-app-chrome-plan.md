# Native App Chrome Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. User constraint: **do NOT commit** at any step; leave everything uncommitted.

**Goal:** Replace the custom bottom bar, More sheet, and all seven modals with the native `<nav>` + Popover API + `<dialog>` primitives described in `docs/plans/2026-10-09-native-app-chrome-design.md`.

**Architecture:** A new `map/src/dialogs.ts` bridges `<dialog>` DOM and the `ui-store` modal booleans. `layouts/index.html` loses all `x-cloak`/`x-show`/`:class="…is-open"` modal wiring in favour of `<dialog data-dialog-key>` and a `popover`-based More sheet. `map/src/styles/map.css` drops the `is-standalone`, `display-mode`, `.is-expanded`, and width-expansion rules in favour of one `env(safe-area-inset-bottom)` rule and a single `≥768px` media query.

**Tech Stack:** Hugo template, Tailwind v4, Alpine.js (state only), vanilla TS, Vitest/jsdom, Playwright.

---

### Task 1: jsdom `<dialog>` shim

**Files:**
- Modify: `map/src/__tests__/setup.ts`

**Step 1:** Add a `beforeAll` that defines `HTMLDialogElement.prototype.showModal`/`close`/`show` (jsdom lacks them), toggling the `open` property and dispatching `close` on `close()`.

**Step 2:** Run `task test`. Expected: existing suite still green (shim is additive).

---

### Task 2: `dialogs.ts` (TDD)

**Files:**
- Create: `map/src/dialogs.ts`
- Test: `map/src/__tests__/dialogs.test.ts`

**Step 1: Write failing test.** Cover: `openDialog` sets store `true` and `.open`; `close()` sets store `false`; idempotent open; backdrop click (`event.target === dialog`) closes; inner click does not.

**Step 2:** `pnpm --dir map test -- run src/__tests__/dialogs.test.ts` → FAIL.

**Step 3: Implement** `dialogs.ts`:
- `DialogKey` union of the 7 `modals.*` keys.
- `initDialogs()`: query `dialog[data-dialog-key]`, register, attach `close` → `setModalState(false)` and click-backdrop guard.
- `openDialog`/`closeDialog` guard on `.open`.
- `bindDialogTrigger(buttonId, key, onOpen?)` toggles.

**Step 4:** Re-run → PASS.

---

### Task 3: Convert modals in `layouts/index.html`

**Files:**
- Modify: `layouts/index.html` (7 modal regions, ~lines 417-1343)

For each of info, display, theme, counts, alerts, resume-tracking, nearby:
- Delete the `<div id="…-modal-backdrop">` node.
- Change `<div id="…-modal" role="dialog" aria-modal …>` to `<dialog id="…-modal" class="app-modal" data-dialog-key="…Open">`.
- Remove `:class="$store.ui.modals.…Open ? 'is-open' : ''"`, `:aria-hidden`, and the `[&.is-open]` arbitrary Tailwind variants.
- Keep all inner content and `id`s (close buttons, form controls, `x-for` templates).

**Verify:** `rg 'modal-backdrop|is-open|x-cloak' layouts/index.html` → only acceptable matches (warning banners keep `x-cloak`).

---

### Task 4: Modal CSS

**Files:**
- Modify: `map/src/styles/map.css` (modal block ~lines 884-960)

Add `.app-modal` sizing + `.app-modal::backdrop`. Remove obsolete modal positioning rules duplicated by the native dialog.

---

### Task 5: Rewrite `dashboard-modals.ts`

**Files:**
- Modify: `map/src/dashboard-modals.ts`
- Test: `map/src/__tests__/dashboard-modals.test.ts` (helpers unchanged)

- Delete `modalStack`, `setModalOpen`, the global Escape listener, and all per-modal `init*Modal` backdrop/`:class` code.
- `initDashboardModals`: `initDialogs()` then `bindDialogTrigger` for info, display, theme, alerts, counts (counts/alerts fetch via `onOpen`).
- Keep `buildCountsRows`, `buildPrideVehicleViews`, `normalizeAlertsResponse`, `getSeverityMeta`, fetch helpers.

---

### Task 6: `nearby-modal.ts`

**Files:**
- Modify: `map/src/nearby-modal.ts`
- Test: `map/src/__tests__/nearby-modal.test.ts`

- Drop `backdrop` lookup/listener.
- Replace `setModalState(..., 'nearbyOpen', true/false)` with `openDialog('nearbyOpen')` / `closeDialog('nearbyOpen')`.
- Keep row-click navigation; use `closeDialog`.
- Update test to reflect native close.

---

### Task 7: `resume-tracking-modal.ts` + `map.ts` wiring

**Files:**
- Modify: `map/src/resume-tracking-modal.ts`, `map/src/map.ts:213-223,928-938`, `map/src/dom-refs.ts`
- Test: `map/src/__tests__/resume-tracking-modal.test.ts`

- Simplify controller: accept `dialog`, `messageEl`, `continueButton`, `cancelButton`; open via `openDialog('resumeTrackingOpen')`; resolve on continue/cancel and native `close`/`cancel` (remove backdrop + manual Escape listener).
- `map.ts`: build controller with the dialog element; replace `setModalState(..., 'countsOpen', false)` at 936 with `closeDialog('countsOpen')`.
- `dom-refs.ts`: remove `*ModalBackdrop` fields.

---

### Task 8: More sheet → popover

**Files:**
- Modify: `layouts/index.html` (`#bottom-menu`)
- Modify: `map/src/styles/map.css`

- Remove `x-data="{ moreOpen }"`; `#more-button` gets `popovertarget="more-sheet"`; `#more-sheet` gets `popover` and stays a child of the actions container.
- Remove `x-show="moreOpen"`/`x-cloak`/`@click="moreOpen=false"`.
- On any secondary button click, close the popover before opening the dialog (`map`/`dashboard` helper).
- Desktop: `@media (min-width:768px)` re-displays `#more-sheet` inline and hides `#more-button`.

---

### Task 9: Bar CSS cleanup

**Files:**
- Modify: `map/src/styles/map.css`

- Single safe-area rule; delete `@media (display-mode: standalone)` (555-570), `:root.is-standalone` (572-585), `.is-expanded` (218-222), `max-[480px]` padding (775-786).
- Delete width-expansion + label-display rules (454-495) and geometry transitions on follow/random.
- Fluid button sizing via `clamp()`.

---

### Task 10: Update markup tests

**Files:**
- Modify: `map/src/__tests__/modal-bindings.test.ts`

Rewrite `-modal-backdrop`, `z-[4000]/z-[4100]`, `is-open`, `min-height: calc(2.4rem`, and standalone assertions to native equivalents: `<dialog … data-dialog-key>`, absence of `modal-backdrop`/`is-open`/`is-standalone`/`display-mode: standalone`, presence of `popover`/`popovertarget` and `env(safe-area-inset-bottom)`.

---

### Task 11: Full verification

- `task typecheck`, `task lint`, `task test`, `task build`.
- Playwright at 390px and ≥768px: More open/dismiss, safe-area padding, active-state color-only, dialog Esc/backdrop/focus-return, popover dismissed when a dialog opens.
- Tear down `task dev`. Leave all changes uncommitted.
