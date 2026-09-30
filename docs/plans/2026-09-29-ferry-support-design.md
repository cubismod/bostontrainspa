# Ferry Rendering & Route Names

Add first-class rendering for MBTA ferry vehicles (`Boat-*` routes) on the map,
with the proper MBTA route names and a dedicated layer toggle.

## Context

Ferry vehicles are already present in the `/vehicles` payload (e.g. `route:
"Boat-F2H"`), but they carry an empty `marker-color` and `marker-symbol: "rail"`.
The frontend has no ferry-specific handling, so today they render as a default
yellow bus icon with a dark fallback color, and the popup badge shows the short
code `F2H`. Ferries are also grouped under the Commuter Rail layer toggle.

Official MBTA ferry metadata (api-v3 routes, type=ferry):

| Route id | Long name | Color |
|----------|-----------|-------|
| `Boat-F1` | Hingham Ferry | `008EAA` |
| `Boat-F2H` | Hingham/Hull Ferry | `008EAA` |
| `Boat-F4` | Charlestown Ferry | `008EAA` |
| `Boat-F6` | Winthrop Ferry | `008EAA` |
| `Boat-F7` | Quincy Ferry | `008EAA` |
| `Boat-F10` | Harbor Loop Ferry | `008EAA` |
| `Boat-EastBoston` | East Boston Ferry | `008EAA` |
| `Boat-Lynn` | Lynn Ferry | `008EAA` |

The app uses its own palette, so ferries use `#0066FF` to match the existing
`ferry.svg` icon and the `boat` app-theme preset.

## Design

### Rendering

- `getIconName` (`markers.ts`) returns `'ferry'` for routes starting with
  `Boat`, using the existing `static/images/icons/ferry.svg`.
- `return_colors` (`utils.ts`) returns `#0066FF` for `Boat` routes so the empty
  `marker-color` fallback resolves to the ferry color. Badge text stays white.

### Route names

- Add a `Boat-*` → long-name map in `utils.ts` with a generic suffix fallback.
- `getRouteLabel` returns the full ferry name, which flows into the popup badge
  through `getRouteBadgeHtml`.
- Add exported `getRouteDisplayName(route)`: full ferry name for `Boat-*`,
  otherwise the raw route unchanged. Used by:
  - the stop popup "Incoming Vehicles" list (`markers.ts`),
  - the nearby-vehicles modal (`nearby-modal.ts`),
  - the tracked-vehicle label (`tracking.ts`).

### Layer toggle

- Add a `boat` layer group and an (empty) `boat` shapes group in
  `layer-groups.ts`; route `Boat-*` vehicles there instead of Commuter Rail.
- `layer-control.ts`: add the `vehicles-boat` key and a `⛴️ Ferry` overlay entry.
- The Ferry layer is visible by default, like every layer except Amtrak.

## Files

- `map/src/utils.ts` — ferry color, name map, `getRouteDisplayName`, label.
- `map/src/markers.ts` — ferry icon, incoming-list name.
- `map/src/nearby-modal.ts` — nearby-list name.
- `map/src/tracking.ts` — tracked label name.
- `map/src/layer-groups.ts` — `boat` vehicle/shape groups.
- `map/src/layer-control.ts` — Ferry overlay entry and key mapping.
- `map/src/__tests__/*` — ferry cases.

## Testing

Unit tests for icon selection, color, route names, display name, and layer
mapping. Verify with `task typecheck && task lint && task test` and a Hugo
build.

## Out of scope

- Backend changes: the payload already includes ferry vehicles.
- Ferry route shape lines (the `/shapes` feed contains no `Boat-*` geometry).
