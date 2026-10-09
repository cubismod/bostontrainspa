# Native App Chrome — Design (2026-10-09)

## Problem

The bottom bar (`layouts/index.html` `#bottom-menu`) and its modals are a bespoke
pile of Tailwind utilities, `.app-*` CSS, and Alpine `x-show`/`x-cloak` toggles.
Observed breakage:

- Safe-area / PWA home-indicator is applied inconsistently (competing
  `@media (display-mode: standalone)`, `:root.is-standalone`, and `max-[480px]`
  overrides).
- Modal behavior differs across modals and installed PWA (custom backdrops,
  manual Escape stack, `[&.is-open]` class toggling).
- Active states change geometry: `#toggle-random-tracking` expands to
  `width: 6.5rem !important` and `#follow-location` to `7rem !important`
  (`map/src/styles/map.css:454-482`), animating width/labels badly.
- `.app-bottom-menu.is-expanded` transitions `gap`/`padding` on every tracking
  state change.

## Goal

Replace the bar and all modals with browser-native primitives so layout,
dismissal, focus, and stacking are handled by the platform instead of custom
code. No new dependencies. Keep Tailwind, Alpine, and vanilla TS.

## Non-goals

- No UI framework.
- No component library.
- Top chrome, banner ticker, and Leaflet controls stay as-is.

## Browser support floor

Modern only: Safari 17+, Chrome 114+, Firefox 125+. This permits both the
Popover API and native `<dialog>` with no polyfill.

## Approach

Single DOM copy of the secondary actions, using a popover for the mobile sheet
and one media query to re-inline it on desktop.

- Rejected: runtime `matchMedia`/Alpine breakpoint swapping (keeps the fragile
  JS state).
- Rejected: keeping `display:contents` (the trick this change removes).

## Architecture

Three layers, each on a native primitive:

1. **Bar** → semantic `<nav>`, fixed bottom, fluid sizing via `clamp()`, and
   `padding-bottom: max(<base>, env(safe-area-inset-bottom))`.
2. **More sheet** → Popover API (`popovertarget` + `popover`): top-layer
   stacking, light dismiss, no custom backdrop, no `moreOpen` state.
3. **Modals** → native `<dialog>` + `showModal()`: focus trap, Escape,
   `::backdrop`, top-layer ordering.

Alpine remains the state layer (`$store.ui`) for button appearance and
`aria-pressed`; it no longer owns modal/sheet visibility.

## Bar

```html
<nav id="bottom-menu" aria-label="Map actions">
  <div class="bottom-status">…tracking cluster (Alpine)…</div>
  <div class="bottom-actions">
    <button id="follow-location" aria-pressed="…">…</button>
    <button id="nearby-button">…</button>
    <button id="alerts-button">…badge…</button>
    <button id="more-button" popovertarget="more-sheet">More</button>
  </div>
</nav>
```

- **Layout.** `position: fixed; inset-inline: 0; bottom: 0` with a single
  `padding-bottom: max(0.5rem, env(safe-area-inset-bottom))`. Button sizes come
  from `min-inline-size`/`min-block-size` + `clamp()` instead of the current
  `w-12 / w-11 / w-12` per-breakpoint widths.
- **Active states.** Follow / Random / Beta use color, border, and glow only,
  via `aria-pressed="true"` / `[data-*-active]`. The width expansions, label
  `display` toggles, and `transition: width` are deleted. Pulse animations stay
  (already `prefers-reduced-motion`-guarded) but never change geometry.
- **Safe area.** Delete every `@media (display-mode: standalone)` /
  `:root.is-standalone` block (`map.css:555-585`), the `is-expanded`
  padding/gap transitions (`map.css:218-222`), and the `max-[480px]` padding
  overrides (`map.css:775-786`). `viewport-fit=cover` is already set
  (`layouts/_default/baseof.html:11`).
- **Breakpoints.** One media query: `<768px` shows 4 primaries + More popover;
  `≥768px` hides More and re-displays `#more-sheet` inline.

## More sheet

```html
<button id="more-button" popovertarget="more-sheet">More</button>
<div id="more-sheet" popover>…secondary buttons (IDs unchanged)…</div>
```

- Mobile: bottom panel with `padding-bottom: max(…, env(safe-area-inset-bottom))`.
  Opens into the top layer, so it never fights Leaflet z-index. Outside-click
  and Escape dismissal are free.
- Clicking a secondary action calls `hidePopover()` before opening its dialog so
  the sheet doesn't linger behind the modal.
- Desktop (`≥768px`): `#more-sheet { display: flex; position: static }` (author
  CSS overrides the UA `[popover]:not(:popover-open){display:none}`) and
  `#more-button { display: none }`. Same DOM, no duplicate IDs.
- Deletes the Alpine `x-data="{ moreOpen }"`, `@click="moreOpen = false"`, and
  `#more-sheet[x-cloak]` logic.

## Modals

Each modal is one element: `<dialog id="theme-modal" class="app-modal">…</dialog>`.

```css
.app-modal {
  width: min(92vw, 480px);
  max-height: min(80vh, 640px);
  margin: auto;
  border-radius: 0.75rem;
  background: rgb(15 23 42 / 0.96);
}
.app-modal::backdrop {
  background: rgb(0 0 0 / 0.6);
  backdrop-filter: blur(4px);
}
```

Removed: seven `-modal-backdrop` divs, all `[&.is-open]` variants, `:aria-hidden`
bindings, and `z-[4000]/z-[4100]`. `showModal()` supplies focus trap, Escape,
`::backdrop`, and nested top-layer ordering (replacing the hand-rolled
`modalStack`). Backdrop-click-to-close is one shared listener:
`if (event.target === dialog) dialog.close()`.

## Data flow

New `map/src/dialogs.ts` bridges native dialog DOM and `ui-store`:

- `DialogKey` union mirrors the seven `modals.*` booleans.
- `initDialogs()` queries every `.app-modal`, keys by `id`, attaches:
  - `close` → `setModalState(store, key, false)`
  - backdrop guard → `if (event.target === dialog) dialog.close()`
- `openDialog(key)` / `closeDialog(key)` guard on `.open`, then call
  `showModal()` / `close()` and sync the store.
- `bindDialogTrigger(buttonId, key)` wires each action button.

`ui-store.modals.*` stays authoritative (tests and `map.ts` read it) and cannot
drift: `openDialog` writes it on open; the native `close` event writes it on
every dismissal path (Esc, backdrop, close button).

External openers switch from `setModalState(...)` to the API:
`map.ts:221` (resume-tracking), `map.ts:936` (counts), and
`nearby-modal.ts:94-118`. `dashboard-modals.ts` keeps counts/alerts fetching but
delegates visibility; its `modalStack` and global Escape listener are deleted.

Alpine continues to drive button appearance, `aria-pressed`, and the alerts
badge from `$store.ui`. The off-hours and layers-hidden banners keep `x-show`.

## Error handling

- `showModal()` throws `InvalidStateError` if already open → guard on `.open`.
- Backdrop handler compares `event.target` so inner clicks never close.
- Fetch error handling unchanged.
- Native focus-return-to-invoker fixes modal focus inconsistency.

## Files

- `layouts/index.html` — bar, More sheet, all 7 modals → native markup.
- `map/src/styles/map.css` — remove `.is-expanded`, standalone/`display-mode`
  blocks, width expansions; add `.app-modal`, `::backdrop`, popover styles.
- `map/src/dialogs.ts` — new shared module.
- `map/src/dashboard-modals.ts`, `map/src/nearby-modal.ts`, `map/src/map.ts` —
  call-site updates.
- `map/src/__tests__/setup.ts` — `showModal`/`close` shim for jsdom.

## Testing

- New `dialogs.test.ts`: open → store `true`; native `close` → store `false`;
  backdrop guard; idempotent open.
- `modal-bindings.test.ts`: rewrite markup assertions — each modal is
  `<dialog id=…>` with no `-modal-backdrop`; `more-button` has `popovertarget`;
  `#more-sheet` has `popover`; CSS has no `is-standalone`,
  `display-mode: standalone`, or `.is-expanded`, and does contain
  `env(safe-area-inset-bottom)`.
- `dashboard-modals.test.ts` / `nearby-modal.test.ts`: use the `dialogs.ts` API.

## Verification

- `task typecheck`, `task lint`, `task test`, `task build`.
- Playwright at 390px: More opens/dismisses; bar sits above the simulated safe
  area; Follow/Random active states change color without width change.
- At ≥768px: all actions inline, More hidden.
- Each dialog: open via button; close via Esc / backdrop / close button; focus
  returns to invoker. Opening a dialog from the popover dismisses the popover.
- `task dev` server torn down after.
- Changes left uncommitted pending approval.

## Risks

- The desktop `display:flex` override of `[popover]` needs checking in Chrome,
  Safari, and Firefox.
- Real iOS-PWA safe-area cannot be fully verified on desktop; manual follow-up.
- Larger diff than prior bar fixes; no new dependencies.

## Out of scope

Top chrome, banner ticker, Leaflet controls, and moving the map-style picker out
of the Display modal.
