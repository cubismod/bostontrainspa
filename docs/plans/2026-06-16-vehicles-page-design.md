# Vehicles Page Design

A standalone `/vehicles` page displaying all active vehicles in a dynamic, filterable, sortable table with real-time SSE updates.

## Architecture

### Routing & Templates

- New Hugo layout: `layouts/vehicles.html` — standalone page, no map
- Mirrors `baseof.html` structure (meta, config injection, fonts, `app.css`) but omits Leaflet CSS/JS
- Contains: page header with "Back to map" link, filter bar, table, loading/empty states

### Entry Point

- New TypeScript module: `map/src/vehicles.ts`
- Vite builds it as a separate entry point alongside `main.ts`
- Wires up SSE connection + Alpine.js table state

### Reused Modules

| Module | What's reused |
|--------|---------------|
| `sse.ts` | `createVehicleSSE` — delta-aware, throttled, reconnecting SSE client |
| `types.ts` | `VehicleFeature` interface |
| `config.ts` | `AppConfig` and `resolveConfig()` |
| `vehicle-delta.ts` | `applyDelta`, `isDeltaResponse` |
| `layer-groups.ts` | `getLayerGroupForRoute()` for line classification |
| `markers.ts` | `getRouteBadgeHtml()`, `niceStatus()`, popup color classes |
| `app-theme.ts` | Theme presets for line colors |

### New Modules

| Module | Purpose |
|--------|---------|
| `vehicles.ts` | Alpine.js data component for the page (SSE wiring, sort, filter state) |
| `carriages.ts` | Helper to render inline carriage pill row |

## Data Flow

1. `vehicles.ts` calls `createVehicleSSE()` with `{vehicles_url}/vehicles/stream?delta=true`
2. SSE client handles snapshots, deltas, throttling, reconnect — all reused as-is
3. The `onData` callback writes to an Alpine.js store or local `x-data` scope
4. Store holds: `vehicles: VehicleFeature[]`, `filter: string`, `sortColumn: string`, `sortDirection: 'asc' | 'desc'`
5. Derived filtered+sorted list computed via Alpine.js reactive state
6. No Leaflet map, markers, or popups created — only consumes the vehicle features array

## Table Structure

### Filter Bar

Row of pill-shaped buttons at top: All, Red, Blue, Green, Orange, Silver, Commuter Rail, Amtrak. Clicking sets the `filter` state. Active pill highlighted with line color. Uses dark pill styling from the map's chrome buttons.

### Columns

| Column | Content | Sortable |
|--------|---------|----------|
| Route | Colored route badge (`getRouteBadgeHtml`) | Yes |
| Vehicle ID | Feature `id` | Yes |
| Status | `niceStatus()` with status badge styling | Yes |
| Stop | Current/next stop name | Yes |
| Destination | `headsign` or fallback to stop | Yes |
| Occupancy | `occupancy_status` text | Yes |
| ETA | `stop_eta` value | Yes |
| Carriages | Inline pill row (see below) | No |

### Sorting

Column headers are clickable. Click toggles asc/desc; second click flips direction. Arrow indicator shows current sort state. Default sort: by Route, then Vehicle ID.

### Responsive

Table wrapper gets `overflow-x-auto` for horizontal scroll on narrow screens. Filter bar wraps on mobile via Tailwind responsive prefixes.

## Carriage Visualization

Each train's `carriages` array renders as a horizontal row of small rounded rectangles:

- Fixed width (~18px), height (~10px), `rounded-sm`
- Background color matching the line (e.g. Red = `#DA291C`, Green-B = `#00843D`)
- Thin lighter border for separation
- Layout: `flex items-center gap-0.5` inside the table cell
- Empty cell if no carriages data
- `aria-label="N carriages"` for screen readers

Color mapping via `getLineColor(route)` pulling from existing theme presets in `app-theme.ts`.

## Styling

### Theme Consistency

Uses CSS custom properties from `map.css`:
- `--app-font-sans` (Inter), `--app-font-heading` (IBM Plex Sans)
- Dark background: `bg-slate-950` / `bg-slate-900`
- Glass borders: `border-white/15`
- Text: `text-slate-200` body, `text-slate-300` labels

### Reused Directly

- All Tailwind utility classes (compiled into `app.css`)
- Route badge HTML from `markers.ts`
- Status badge styling (`popupColorClasses.statusBadge`)
- Filter pill styling modeled on `.app-chrome-button` pattern

### Page States

- **Loading:** Spinner + "Loading vehicles…" while SSE connects
- **Empty:** "No vehicles currently in service" (off-hours)
- **Active:** Full table with filter bar

## Files to Create/Modify

### Create

- `layouts/vehicles.html` — Hugo page template
- `map/src/vehicles.ts` — Alpine.js table + SSE wiring
- `map/src/carriages.ts` — Carriage pill row helper

### Modify

- `map/vite.config.ts` — Add `vehicles` entry point
- `map/src/styles/map.css` — Add any vehicles-page-specific styles (minimal, mostly Tailwind)

## Testing

- Unit tests for `carriages.ts` (pill row rendering)
- Unit test for vehicle filtering/sorting logic
- Manual: verify SSE connection, real-time updates, filter toggles, sort behavior
- Manual: verify responsive layout on mobile widths
- Verify "Back to map" link works
