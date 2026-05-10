# Frontend Cleanup Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Reduce globals, minimize raw DOM edits, improve browser performance, and improve readability across the vanilla TypeScript SPA.

**Architecture:** Extract a `config.ts` module and a `dom-refs.ts` module to centralize configuration and DOM access. Replace inline `onclick` popup handlers with data-attribute event delegation. Consolidate duplicated icon/popup logic. Delete dead code.

**Tech Stack:** TypeScript, Vite, Leaflet, Vitest, Tailwind CSS

**Verification commands:**
- `task test` -- run unit tests (from repo root)
- `task typecheck` -- TypeScript type checking (from repo root)
- `task lint` -- ESLint (from repo root)
- `task format:check` -- Prettier check (from repo root)
- `task ci` -- all of the above

---

### Task 1: Delete dead code (`modals.ts`)

`map/src/modals.ts` is a 269-line duplicate of `dashboard-modals.ts` with `console.log` debugging. It is never imported by any module. Delete it.

**Files:**
- Delete: `map/src/modals.ts`

**Step 1: Verify `modals.ts` is unused**

Run: `rg "from ['\"].*modals['\"]" map/src/ --glob '!__tests__/*' --glob '!modals.ts'`

Expected: No results (only `dashboard-modals` is imported).

Also run: `rg "import.*modals" map/src/ --glob '!__tests__/*' --glob '!modals.ts'`

Expected: Only `dashboard-modals` imports appear.

**Step 2: Delete the file**

```bash
rm map/src/modals.ts
```

**Step 3: Run CI checks**

Run: `task ci`

Expected: All pass. If any test imports `modals.ts`, fix the import to use `dashboard-modals.ts`.

**Step 4: Commit**

```bash
git add -A && git commit -m "chore: delete dead modals.ts duplicate"
```

---

### Task 2: Extract `config.ts` to centralize `window.__CONFIG__` access

Currently `window.__CONFIG__` is read in `map.ts`, `markers.ts`, `modals.ts` (deleted), and `amtrak.ts`. Each file independently resolves URLs with fallback logic. Extract this into a single typed module.

**Files:**
- Create: `map/src/config.ts`
- Create: `map/src/__tests__/config.test.ts`
- Modify: `map/src/map.ts` -- remove `vehicles_url` and `bos_url` declarations, import from config
- Modify: `map/src/markers.ts` -- remove `vehicles_url` declaration, import from config
- Modify: `map/src/amtrak.ts` -- accept `bos_url` parameter (already does), no changes needed

**Step 1: Write the test**

```typescript
// map/src/__tests__/config.test.ts
import { describe, expect, it, beforeEach, afterEach } from 'vitest'

describe('config', () => {
  const originalConfig = (window as any).__CONFIG__

  afterEach(() => {
    (window as any).__CONFIG__ = originalConfig
  })

  it('exports vehiclesUrl from window.__CONFIG__', async () => {
    (window as any).__CONFIG__ = { vehiclesUrl: 'https://test.example.com' }
    // Re-import to pick up new config
    const { getConfig } = await import('../config')
    const config = getConfig()
    expect(config.vehiclesUrl).toBe('https://test.example.com')
  })

  it('falls back to defaults when __CONFIG__ is missing', async () => {
    (window as any).__CONFIG__ = undefined
    const { getConfig } = await import('../config')
    const config = getConfig()
    expect(config.vehiclesUrl).toContain('ryanwallace.cloud')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/__tests__/config.test.ts` (from `map/`)

Expected: FAIL -- module not found.

**Step 3: Write the implementation**

```typescript
// map/src/config.ts
export interface AppConfig {
  vehiclesUrl: string
  bosUrl: string
  mtKey: string
}

let cached: AppConfig | null = null

export function getConfig(): AppConfig {
  if (cached) return cached
  cached = {
    vehiclesUrl:
      window.__CONFIG__?.vehiclesUrl ||
      import.meta.env.VEHICLES_URL ||
      'https://api.bostontraintracker.com',
    bosUrl:
      window.__CONFIG__?.bosUrl ||
      import.meta.env.BOS_URL ||
      'https://bos.ryanwallace.cloud',
    mtKey: window.__CONFIG__?.mtKey || import.meta.env.MT_KEY || ''
  }
  return cached
}
```

**Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/__tests__/config.test.ts` (from `map/`)

Expected: PASS.

**Step 5: Update `map.ts` to use config**

Replace lines 121-124 and 135-138 in `map.ts`:

```typescript
import { getConfig } from './config'
// ...
const { vehiclesUrl: vehicles_url, bosUrl: bos_url, mtKey } = getConfig()
```

Remove the individual `vehicles_url`, `bos_url`, and `mtKey` declarations (lines 121-124, 135-138, 729).

**Step 6: Update `markers.ts` to use config**

Replace lines 15-16 in `markers.ts`:

```typescript
import { getConfig } from './config'
const vehicles_url = getConfig().vehiclesUrl
```

**Step 7: Run CI**

Run: `task ci`

Expected: All pass.

**Step 8: Commit**

```bash
git add -A && git commit -m "refactor: extract config.ts to centralize window.__CONFIG__ access"
```

---

### Task 3: Extract `dom-refs.ts` to cache DOM element references

`map.ts` calls `document.getElementById` repeatedly in hot paths like `updateTrackingStatusUI()` (called on every SSE update when tracking). These elements are static -- they should be queried once.

**Files:**
- Create: `map/src/dom-refs.ts`
- Modify: `map/src/map.ts` -- import cached refs instead of re-querying

**Step 1: Create `dom-refs.ts`**

```typescript
// map/src/dom-refs.ts

export interface DomRefs {
  trackingLabel: HTMLSpanElement | null
  trackingStatusText: HTMLSpanElement | null
  trackingSpeedText: HTMLSpanElement | null
  trackingStatus: HTMLElement | null
  trackingStopBtn: HTMLButtonElement | null
  modeConflict: HTMLSpanElement | null
  followLocation: HTMLInputElement | null
  sseStatus: HTMLElement | null
  mapEl: HTMLElement | null
  mapLoadingOverlay: HTMLElement | null
  toggleMapStyle: HTMLButtonElement | null
  toggleDarkMode: HTMLButtonElement | null
}

let cached: DomRefs | null = null

export function getDomRefs(): DomRefs {
  if (cached) return cached
  cached = {
    trackingLabel: document.getElementById('tracking-label') as HTMLSpanElement | null,
    trackingStatusText: document.getElementById('tracking-status-text') as HTMLSpanElement | null,
    trackingSpeedText: document.getElementById('tracking-speed-text') as HTMLSpanElement | null,
    trackingStatus: document.getElementById('tracking-status'),
    trackingStopBtn: document.getElementById('tracking-stop-btn') as HTMLButtonElement | null,
    modeConflict: document.getElementById('mode-conflict') as HTMLSpanElement | null,
    followLocation: document.getElementById('follow-location') as HTMLInputElement | null,
    sseStatus: document.getElementById('sse-status'),
    mapEl: document.getElementById('map'),
    mapLoadingOverlay: document.getElementById('map-loading-overlay'),
    toggleMapStyle: document.getElementById('toggle-map-style') as HTMLButtonElement | null,
    toggleDarkMode: document.getElementById('toggle-dark-mode') as HTMLButtonElement | null,
  }
  return cached
}
```

**Step 2: Update `map.ts` to use cached refs**

Replace all `document.getElementById('tracking-label')`, `document.getElementById('sse-status')`, etc. with `getDomRefs().trackingLabel`, `getDomRefs().sseStatus`, etc. This affects:
- `setTrackingDisplay()` (lines 269-301) -- remove the 3 getElementById calls
- `updateTrackingStatusUI()` (lines 303-358) -- remove ~6 getElementById calls
- `updateSSEStatusUI()` (line 619) -- use cached ref
- `hideMapLoading()` (lines 789-793) -- use cached refs
- `window.trackVehicleById` (lines 803-810) -- use cached ref
- Follow location checkbox setup (lines 1039-1084) -- use cached ref
- Button event setup (lines 1088-1133) -- use cached refs

**Step 3: Run CI**

Run: `task ci`

Expected: All pass.

**Step 4: Commit**

```bash
git add -A && git commit -m "refactor: cache DOM element references in dom-refs.ts"
```

---

### Task 4: Extract icon-name resolution to eliminate duplication

`pointToLayer` (markers.ts:141-183) and `createIconForFeature` (markers.ts:228-258) both contain an identical if/else chain mapping `marker-color` to icon file names. Extract to a shared function.

**Files:**
- Modify: `map/src/markers.ts` -- extract `getIconName()`, use it in both functions

**Step 1: Write the test**

Add to `map/src/__tests__/markers.test.ts`:

```typescript
import { getIconName } from '../markers'

describe('getIconName', () => {
  it('returns rail-metro-red for red marker color', () => {
    expect(getIconName({ 'marker-color': '#FA2D27' })).toBe('rail-metro-red')
  })

  it('returns rail-metro-blue for blue marker color', () => {
    expect(getIconName({ 'marker-color': '#2F5DA6' })).toBe('rail-metro-blue')
  })

  it('returns rail-light for green marker color', () => {
    expect(getIconName({ 'marker-color': '#008150' })).toBe('rail-light')
  })

  it('returns rail-metro-orange for orange marker color', () => {
    expect(getIconName({ 'marker-color': '#FD8A03' })).toBe('rail-metro-orange')
  })

  it('returns rail for commuter rail marker color', () => {
    expect(getIconName({ 'marker-color': '#7B388C' })).toBe('rail')
  })

  it('returns rail-amtrak for Amtrak routes', () => {
    expect(getIconName({ route: 'Amtrak' })).toBe('rail-amtrak')
    expect(getIconName({ route: 'Acela Express' })).toBe('rail-amtrak')
    expect(getIconName({ route: 'Northeast Regional' })).toBe('rail-amtrak')
  })

  it('returns bus-silver for Silver Line', () => {
    expect(getIconName({ route: 'SL1' })).toBe('bus-silver')
  })

  it('returns bus-yellow as default', () => {
    expect(getIconName({})).toBe('bus-yellow')
  })
})
```

**Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/__tests__/markers.test.ts` (from `map/`)

Expected: FAIL -- `getIconName` not exported.

**Step 3: Implement `getIconName`**

Add to `markers.ts`:

```typescript
export function getIconName(props: {
  'marker-color'?: string
  'marker-symbol'?: string
  route?: string
}): string {
  if (
    props.route &&
    (props.route === 'Amtrak' ||
      props.route.startsWith('Acela') ||
      props.route.includes('Northeast Regional'))
  ) {
    return 'rail-amtrak'
  }
  if (props.route && props.route.startsWith('SL')) {
    return 'bus-silver'
  }
  switch (props['marker-color']) {
    case '#008150': return 'rail-light'
    case '#2F5DA6': return 'rail-metro-blue'
    case '#FA2D27': return 'rail-metro-red'
    case '#FD8A03': return 'rail-metro-orange'
    case '#7B388C': return 'rail'
    default: return 'bus-yellow'
  }
}
```

Then replace the duplicated if/else chains in both `pointToLayer` and `createIconForFeature` with calls to `getIconName(feature.properties)`.

**Step 4: Run tests**

Run: `task test`

Expected: All pass.

**Step 5: Commit**

```bash
git add -A && git commit -m "refactor: extract getIconName to deduplicate icon resolution"
```

---

### Task 5: Consolidate popup HTML builders

`markers.ts:onEachFeature` (line 421, `buildContent()`) and `marker-manager.ts:buildPopupContent` (line 75) both build vehicle popup HTML with divergent Tailwind classes (gray-500 vs slate-700, blue-100 vs sky-200, etc.). Consolidate into a single canonical builder.

**Files:**
- Modify: `map/src/marker-manager.ts` -- delete `buildPopupContent`, import `getPopupColorClasses` and `getPopupLayoutClasses` from markers, rebuild using the shared popup builder
- Modify: `map/src/markers.ts` -- export the `buildContent` logic as a standalone function

**Step 1: Extract `buildVehiclePopupContent` from `markers.ts`**

Move the `buildContent` closure (markers.ts lines 421-458) into a standalone exported function:

```typescript
export function buildVehiclePopupContent(
  feature: VehicleFeature,
  cachedAlerts: Alert[]
): string {
  // ... the existing buildContent logic from onEachFeature, using popupColorClasses/popupLayoutClasses
}
```

**Step 2: Update `onEachFeature` to call `buildVehiclePopupContent`**

Replace the inline `buildContent` closure with a call to the new function.

**Step 3: Update `marker-manager.ts` to use the shared builder**

Replace the local `buildPopupContent` function body with:

```typescript
import { buildVehiclePopupContent } from './markers'
import { getAlertsWithCache } from './alerts' // or pass alerts in

export function buildPopupContent(feature: VehicleFeature): string {
  return buildVehiclePopupContent(feature, (window as any).cachedAlerts || [])
}
```

Note: The `(window as any).cachedAlerts` reference will be cleaned up in Task 7.

**Step 4: Run tests**

Run: `task ci`

Expected: All pass. Existing `marker-manager.test.ts` should still pass since `handleMarkerPopupOpen` behavior is unchanged.

**Step 5: Commit**

```bash
git add -A && git commit -m "refactor: consolidate popup HTML into single buildVehiclePopupContent"
```

---

### Task 6: Eliminate `window` globals via event delegation

The 4 window functions (`moveMapToStop`, `trackVehicleById`, `untrackVehicle`, `isTrackingVehicleId`) exist solely because popup HTML uses inline `onclick` handlers. Replace with `data-action` attributes and a delegated event listener on the map container.

**Files:**
- Create: `map/src/popup-actions.ts` -- event delegation handler
- Modify: `map/src/markers.ts` -- replace `onclick="window.xxx()"` with `data-action` attributes
- Modify: `map/src/marker-manager.ts` -- same replacement
- Modify: `map/src/map.ts` -- remove `window.moveMapToStop`, `window.trackVehicleById`, `window.untrackVehicle`, `window.isTrackingVehicleId` assignments; register the delegated handler instead

**Step 1: Create `popup-actions.ts`**

```typescript
// map/src/popup-actions.ts
import * as L from 'leaflet'

export type PopupActionHandlers = {
  moveToStop: (lat: number, lng: number) => void
  trackVehicle: (id: string) => void
  untrackVehicle: () => void
  isTracking: (id: string) => boolean
}

export function initPopupActions(
  mapEl: HTMLElement,
  handlers: PopupActionHandlers
): void {
  mapEl.addEventListener('click', (e: MouseEvent) => {
    const target = (e.target as HTMLElement).closest('[data-action]') as HTMLElement | null
    if (!target) return

    e.preventDefault()
    const action = target.dataset.action

    if (action === 'move-to-stop') {
      const lat = parseFloat(target.dataset.lat || '')
      const lng = parseFloat(target.dataset.lng || '')
      if (!isNaN(lat) && !isNaN(lng)) {
        handlers.moveToStop(lat, lng)
      }
    } else if (action === 'track-vehicle') {
      const id = target.dataset.vehicleId || ''
      handlers.trackVehicle(id)
    } else if (action === 'untrack-vehicle') {
      handlers.untrackVehicle()
    }
  })
}
```

**Step 2: Update popup HTML in `markers.ts`**

Replace all `onclick="window.moveMapToStop(${lat}, ${lng}); return false;"` with:
```html
data-action="move-to-stop" data-lat="${lat}" data-lng="${lng}"
```

Replace `onclick='${trackAction}; return false;'` with:
```html
data-action="${isTracking ? 'untrack-vehicle' : 'track-vehicle'}" data-vehicle-id="${idStr}"
```

Remove the `(window as any).isTrackingVehicleId` call from popup builders and pass the `isTracking` boolean as a parameter instead.

**Step 3: Update `marker-manager.ts` popup HTML similarly**

Apply the same `data-action` replacement to `buildPopupContent`.

**Step 4: Wire up in `map.ts`**

```typescript
import { initPopupActions } from './popup-actions'

// After map initialization:
initPopupActions(document.getElementById('map')!, {
  moveToStop: (lat, lng) => map.setView([lat, lng], Math.max(map.getZoom(), 16)),
  trackVehicle: (id) => { /* existing trackVehicleById body */ },
  untrackVehicle: () => { untrack(map, () => updateTrackingStatusUI()) },
  isTracking: (id) => isTrackingVehicleId(id)
})
```

Remove the `window.moveMapToStop`, `window.trackVehicleById`, `window.untrackVehicle`, `window.isTrackingVehicleId` assignments and the `declare global` block.

**Step 5: Remove `window.buildingMarkers`**

In `map.ts` line 439, remove `window.buildingMarkers = buildingMarkers`. In `markers.ts`, replace `(window as any).buildingMarkers` with a module-level variable that gets set via a setter function:

```typescript
// markers.ts
let buildingMarkersRef: L.GeoJSON | null = null
export function setBuildingMarkers(markers: L.GeoJSON): void {
  buildingMarkersRef = markers
}
```

Call `setBuildingMarkers(buildingMarkers)` from `map.ts` after creating the GeoJSON layer.

**Step 6: Run CI**

Run: `task ci`

Expected: All pass.

**Step 7: Commit**

```bash
git add -A && git commit -m "refactor: replace window globals with event delegation for popup actions"
```

---

### Task 7: Eliminate `(window as any).cachedAlerts` global

`markers.ts` writes alerts to `(window as any).cachedAlerts` (line 84) and `marker-manager.ts` reads them back (line 101). This should be a proper module export.

**Files:**
- Modify: `map/src/markers.ts` -- export `getCachedAlerts()` instead of writing to window
- Modify: `map/src/marker-manager.ts` -- import `getCachedAlerts()` instead of reading from window

**Step 1: Add export to `markers.ts`**

Replace line 84 `(window as any).cachedAlerts = alerts` with:

```typescript
export function getCachedAlerts(): Alert[] {
  return cachedAlerts
}
```

The `ensureAlertsLoaded` function should still populate the module-level `cachedAlerts` variable but not touch `window`.

**Step 2: Update `marker-manager.ts`**

Replace line 101 `(window as any).cachedAlerts || []` with:

```typescript
import { getCachedAlerts } from './markers'
// ...
const routeAlerts = getAlertsForRoute(getCachedAlerts(), feature.properties.route || '')
```

**Step 3: Run CI**

Run: `task ci`

Expected: All pass.

**Step 4: Commit**

```bash
git add -A && git commit -m "refactor: replace window.cachedAlerts with module export"
```

---

### Task 8: Performance -- stop rebuilding popup HTML on every SSE tick

`updateVehicleFeatures` (markers.ts:279-318) iterates all building markers on every SSE update (4x/second) to regenerate popup HTML, even when no popup is open. This is O(stops * vehicles) redundant work.

**Files:**
- Modify: `map/src/markers.ts` -- remove the building marker popup update from `updateVehicleFeatures`
- The popup content is already refreshed on-demand via `handleMarkerPopupOpen` in `marker-manager.ts`

**Step 1: Simplify `updateVehicleFeatures`**

Replace the function body (markers.ts:279-318) with:

```typescript
export function updateVehicleFeatures(features: VehicleFeature[]): void {
  allVehicleFeatures = features
}
```

The popup content for building markers will be rebuilt on demand when the popup opens, which already happens via the `popupopen` event handler in `map.ts` (line 106-112) calling `handleMarkerPopupOpen`.

**Step 2: Ensure building marker popups still refresh on open**

Verify that the `popupopen` handler in `map.ts` (line 106) calls `handleMarkerPopupOpen`, which calls `buildPopupContent`. For building markers specifically, verify the popup content is rebuilt with fresh incoming vehicle data. If `handleMarkerPopupOpen` only handles vehicle markers (via `markerFeatureCache`), add building marker popup refresh there too.

Check if building markers go through `markerFeatureCache` -- they currently don't (building markers are created via `L.geoJSON` in `processVehicleData`, not via `updateMarkers`). The building markers already have their popup bound via `onEachFeature`, and the popup content uses `getIncomingVehicles()` which reads from the `allVehicleFeatures` module variable. So when the popup opens, Leaflet shows the last-set content. Since we want fresh data on open, bind the popup with a function:

In `onEachFeature` for building markers, change from:
```typescript
layer.bindPopup(`<div>...</div>`)
```
to:
```typescript
layer.bindPopup(() => buildStopPopupContent(stopName))
```

where `buildStopPopupContent` is a new helper that generates the HTML using current `allVehicleFeatures`.

**Step 3: Run tests**

Run: `task ci`

Expected: All pass.

**Step 4: Commit**

```bash
git add -A && git commit -m "perf: stop rebuilding building marker popups on every SSE update"
```

---

### Task 9: Performance -- consolidate keydown listeners

`dashboard-modals.ts` registers 3 separate `document.addEventListener('keydown', ...)` handlers (one per modal). Consolidate to one.

**Files:**
- Modify: `map/src/dashboard-modals.ts`

**Step 1: Refactor modal initialization**

Replace the 3 separate keydown listeners with a single consolidated one:

```typescript
const modals: Array<{ modal: HTMLElement; backdrop: HTMLElement }> = []

// After initializing each modal, push to array:
modals.push({ modal: infoModal, backdrop: infoBackdrop })

// Single keydown handler:
document.addEventListener('keydown', (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    for (const { modal, backdrop } of modals) {
      if (modal.classList.contains('is-open')) {
        setModalOpen(modal, backdrop, false)
        break
      }
    }
  }
})
```

**Step 2: Run tests**

Run: `task ci`

Expected: All pass.

**Step 3: Commit**

```bash
git add -A && git commit -m "perf: consolidate modal keydown listeners into single handler"
```

---

### Task 10: Cleanup -- remove dead variables and fix `var`

**Files:**
- Modify: `map/src/map.ts`
- Modify: `map/src/markers.ts`

**Step 1: Fix `var map` to `const map`**

`map.ts` line 88: change `var map = L.map(...)` to `const map = L.map(...)`.

**Step 2: Remove unused `userLocationMarker`**

`map.ts` line 846: `let userLocationMarker: L.Marker | null = null` is declared but never assigned. Delete the declaration.

**Step 3: Remove unused `stopOrGo` variable**

`markers.ts` line 139: `let stopOrGo = ''` is never modified. Remove it and change line 194 from `/images/icons/${icon}${stopOrGo}.svg` to `/images/icons/${icon}.svg`.

**Step 4: Remove empty `catch {}` blocks**

`map.ts` line 415: `} catch {}` -- add at minimum an error parameter to be consistent. Or handle the error.

**Step 5: Remove no-op `map.eachLayer(() => {})`**

`map.ts` line 462: `map.eachLayer(() => {})` does nothing. Delete it.

**Step 6: Remove empty block**

`markers.ts` lines 162-164: empty if/else block for Mattapan route. Delete it:
```typescript
if (feature.properties['marker-color'] === '#FA2D27') {
  icon = 'rail-metro-red'
}
```

**Step 7: Run CI**

Run: `task ci`

Expected: All pass.

**Step 8: Commit**

```bash
git add -A && git commit -m "chore: remove dead variables, fix var to const, clean up empty blocks"
```

---

### Task 11: Reduce `any` types

**Files:**
- Modify: `map/src/map.ts`
- Modify: `map/src/markers.ts`
- Modify: `map/src/marker-manager.ts`
- Modify: `map/src/tracking.ts`

**Step 1: Type `getFeaturesArray`**

`map.ts` line 127: Change `(features: any): any[]` to `(features: VehicleFeature[] | Record<string, VehicleFeature> | null | undefined): VehicleFeature[]`.

**Step 2: Type `trackedFeature`**

`map.ts` line 410: Change `let trackedFeature: any = null` to `let trackedFeature: VehicleFeature | null = null`.

**Step 3: Type `mapTilerLayer`**

`map.ts` line 753: Change `let mapTilerLayer: any = null` to a more specific type. Since MapTiler is dynamically imported, use:
```typescript
let mapTilerLayer: L.Layer & { setStyle: (style: string) => void } | null = null
```

**Step 4: Type feature parameter in `tracking.ts`**

`tracking.ts` lines 63, 94, 186: Change `feature: any | null` to `feature: VehicleFeature | null` (import VehicleFeature from types).

**Step 5: Replace `(navigator as any).maxTouchPoints`**

`map.ts` line 6: Use `navigator.maxTouchPoints` directly -- it's typed in modern TS lib.

**Step 6: Replace `(navigator as any).connection`**

`map.ts` line 727: Use a proper type guard:
```typescript
const connection = 'connection' in navigator ? (navigator as Navigator & { connection?: { effectiveType?: string } }).connection : undefined
const effectiveType = connection?.effectiveType || ''
```

**Step 7: Run CI**

Run: `task ci`

Expected: All pass. Fix any new type errors introduced.

**Step 8: Commit**

```bash
git add -A && git commit -m "refactor: reduce any types with proper TypeScript types"
```

---

### Task 12: Extract SSE logic from `map.ts` into `sse.ts`

`map.ts` contains ~170 lines of SSE management (connection, throttling, reconnection, visibility change handling). Extract it.

**Files:**
- Create: `map/src/sse.ts`
- Modify: `map/src/map.ts` -- import SSE functions from new module

**Step 1: Create `sse.ts`**

Move these functions and state from `map.ts` to `sse.ts`:
- `vehicleEventSource`, `sseReconnectTimer`, `sseBackoffMs`, `vehicleStateMap` (lines 537-541)
- `pendingSSEQueue`, `sseThrottleTimer`, `SSE_THROTTLE_MS`, `tabHidden` (lines 544-547)
- `throttleSSEProcess` (lines 549-566)
- `handleVisibilityChange` (lines 568-579)
- `processSSEData` (lines 581-614)
- `stopVehicleSSE` (lines 633-649)
- `scheduleSSEReconnect` (lines 651-666)
- `startVehicleSSE` (lines 668-721)

The new module should accept callbacks for:
- `onData: (data: any) => void` -- called with parsed vehicle data
- `onStatusChange: (state: 'streaming' | 'connecting' | 'offline') => void`

```typescript
// map/src/sse.ts
export interface SSEConfig {
  url: string
  onData: (data: { type?: string; features?: VehicleFeature[] }) => void
  onStatusChange: (state: 'streaming' | 'connecting' | 'offline') => void
}

export function createVehicleSSE(config: SSEConfig): {
  start: () => boolean
  stop: () => void
  handleVisibilityChange: () => void
} {
  // ... move all SSE state and functions here, using config callbacks
}
```

**Step 2: Update `map.ts`**

Replace SSE state and functions with:

```typescript
import { createVehicleSSE } from './sse'

const sse = createVehicleSSE({
  url: `${vehicles_url}/vehicles/stream?delta=true`,
  onData: processVehicleData,
  onStatusChange: updateSSEStatusUI
})

if (!sse.start()) {
  updateSSEStatusUI('offline')
}

document.addEventListener('visibilitychange', sse.handleVisibilityChange)
```

**Step 3: Run CI**

Run: `task ci`

Expected: All pass.

**Step 4: Commit**

```bash
git add -A && git commit -m "refactor: extract SSE connection management into sse.ts"
```

---

### Task 13: Extract UI state management from `map.ts`

The Tailwind class arrays and UI state functions (tracking display, speed badges, SSE status, follow-location state) account for ~200 lines of `map.ts`. Extract them.

**Files:**
- Create: `map/src/ui-state.ts`
- Modify: `map/src/map.ts` -- import from `ui-state.ts`

**Step 1: Create `ui-state.ts`**

Move from `map.ts`:
- All Tailwind class constant arrays (lines 145-236): `liveStreamingClasses`, `liveConnectingClasses`, `liveOffClasses`, `speedBadgeClasses`, `speedSlowClasses`, etc.
- `setLiveStatusClasses` (lines 176-183)
- `setSpeedBadgeClasses` (lines 238-261)
- `setTrackingDisplay` (lines 263-301)
- `setFollowActiveState` (lines 185-200)
- `updateTrackingStatusUI` (lines 303-358)
- `updateSSEStatusUI` (lines 616-631)

Export all functions. `updateTrackingStatusUI` and `updateSSEStatusUI` should accept the cached DOM refs as parameters (from Task 3's `getDomRefs()`).

**Step 2: Update `map.ts`**

Import the extracted functions and wire them up with the DOM refs.

**Step 3: Run CI**

Run: `task ci`

Expected: All pass.

**Step 4: Commit**

```bash
git add -A && git commit -m "refactor: extract UI state management into ui-state.ts"
```

---

### Task 14: Final verification

**Step 1: Run full CI**

Run: `task ci`

Expected: All checks pass (format, lint, typecheck, test).

**Step 2: Run the dev server and verify manually**

Run: `task dev`

Verify:
- Map loads with tiles
- Vehicle markers appear and update in real-time
- Clicking a vehicle shows popup with route, status, ETA
- "Track vehicle" link in popup works
- "Stop tracking" button works
- Follow location toggle works
- Layer control toggles work
- Info/Counts/Alerts modals open and close
- Escape key closes modals
- Dark mode toggle works
- Map style toggle works

**Step 3: Final commit if any format/lint fixes needed**

```bash
task format && git add -A && git commit -m "style: format cleanup"
```

---

## Summary of improvements

| Goal | Changes |
|------|---------|
| **Reduce globals** | Remove 5 `window` properties, extract `config.ts`, replace `(window as any)` with module exports |
| **Minimize DOM edits** | Cache DOM refs, stop rebuilding popup HTML on every SSE tick, use popup functions for lazy content |
| **Browser performance** | Eliminate O(stops*vehicles) work per SSE update, consolidate keydown listeners, remove no-op iterations |
| **Readability** | Split 1133-line `map.ts` into 4 focused modules, deduplicate icon/popup builders, delete dead code, reduce `any` types |
