# Alpine Migration Status (2026-03-23)

## Purpose

Document the current state of the Alpine.js migration work on this branch, including what is complete, what changed from the original approach, known issues, and the current verification status.

## Current Outcome

The branch now uses Alpine.js for most bottom-bar and modal UI rendering while keeping Leaflet map mechanics and geolocation/watch behavior imperative.

## Completed Work

### 1) Core Alpine store introduced

- Added centralized UI store in `map/src/ui-store.ts`.
- Store currently drives:
  - SSE badge state/text/classes
  - tracking status labels and badges
  - follow-location visual state and mode-conflict text
  - modal open state (Info / Counts / Alerts)
  - counts/alerts modal data and error states
  - map-loading visibility
  - off-hours and layers-hidden warning visibility
  - map-style/dark-mode button labels

### 2) Dashboard modals moved to declarative rendering

- `map/src/dashboard-modals.ts` now normalizes and publishes state.
- `layouts/index.html` renders counts/alerts via Alpine (`x-for`, `x-show`, `x-text`) instead of repeated `innerHTML` rebuilds.

### 3) Tracking/SSE UI updates migrated

- `map/src/ui-state.ts` now pushes updates into store setters instead of direct text/class/style mutations.
- `map/src/map.ts` wires tracking/SSE/follow interactions through state updates.

### 4) Warning/overlay state integrated

- `map/src/layer-control.ts` now exposes pure visibility helpers and toggles warning visibility without creating/removing nodes each time.
- Loading overlay transitions now update store visibility state from `map/src/loading-overlay.ts`.

### 5) Popup rendering moved to Alpine template payload

- `map/src/markers.ts` popup HTML now contains Alpine bindings and encoded popup state payload.
- Popup action handling remains imperative through existing delegated `data-action` events in `map/src/popup-actions.ts`.

## Important Decision

Follow-location rollback was performed to keep behavior close to baseline after exploratory fixes became too complex. Current follow-location logic is intentionally simple and imperative in `map/src/map.ts`.

## Known Issue

- Reported follow-location failures were traced to macOS CoreLocation (`kCLErrorLocationUnknown`) in Chrome on localhost.
- This is an environment/provider failure, not a remaining Alpine rendering issue.

## Verification Status

The following commands were run successfully during this branch update:

- `pnpm test src/__tests__/markers.test.ts src/__tests__/marker-manager.test.ts src/__tests__/popup-accessibility.test.ts`
- `pnpm test src/__tests__/ui-store.test.ts src/__tests__/layer-control.test.ts src/__tests__/loading-overlay.test.ts src/__tests__/modal-bindings.test.ts src/__tests__/dashboard-modals.test.ts src/__tests__/tracking-layout.test.ts`
- `pnpm typecheck`
- `task build:vite:dev`

## Files Most Impacted

- `layouts/index.html`
- `map/src/ui-store.ts`
- `map/src/ui-state.ts`
- `map/src/dashboard-modals.ts`
- `map/src/map.ts`
- `map/src/markers.ts`
- `map/src/layer-control.ts`
- `map/src/loading-overlay.ts`

## Suggested Next Steps

1. Manual QA pass on localhost for popup actions (`move-to-stop`, `track/untrack`) and modal flows.
2. If geolocation needs resilience, handle provider-specific transient failures as an isolated follow-location task (separate from Alpine scope).
3. Decide branch completion path (merge locally, PR, or hold).
