# Vehicle Marker Render Loop — Bug & Performance Audit

Scope: the main render loop `updateMarkers` in `map/src/marker-manager.ts` and its
direct callees — `getVehicleRenderState`, `createIconForFeature`, `pointToLayer`,
`onEachFeature` in `map/src/markers.ts`, and the turf snap/bearing helpers in
`map/src/geometry-utils.ts`. The loop runs on every SSE payload, throttled to
~250 ms (see `map/src/sse.ts`), so per-tick costs are multiplied by ~4×/sec.

Items are grouped **Correctness bugs** → **Performance issues** → **Minor/robustness**.
Each item lists location, problem, and a concrete fix. Check a box when done and verified.

---

## Correctness bugs

### [ ] B1. Unstable fallback marker id when `feature.id` is missing
- **Location:** `marker-manager.ts:97-99` (also `getVehicleIdForMarker` at `:80-82`)
- **Problem:** The marker key is `feature.id || `${coordinates[0]}-${coordinates[1]}``.
  When a vehicle has no id, the key is derived from *raw* coordinates. The marker is
  then snapped to a different position, and the vehicle moves each tick, so the next
  frame produces a different coordinate-based key. Result: the existing marker is
  removed and a brand-new one created **every tick**. This causes marker flicker,
  destroys popup/Alpine state, breaks `detachMarkerFromCluster` / tracking lookups,
  and makes two stopped vehicles at the same spot collide.
- **Fix:** Never key by moving coordinates. Use `feature.id != null ? feature.id :
  <stable fallback>` where the fallback is derived from non-moving fields (e.g.
  `route + direction + carriages[0]` or `route + headsign + vehicleId`). If a
  coordinate fallback is truly unavoidable, compute it once at first sighting and
  persist it in a side table so the key does not change as the vehicle moves. Fix
  `getVehicleIdForMarker` the same way.
- **Verify:** Add a test that feeds the same vehicle (no id) at two different
  coordinates across two `updateMarkers` calls and asserts the same `L.Marker`
  instance is reused (no delete+recreate).

### [ ] B2. LineString features crash / corrupt the loop
- **Location:** `marker-manager.ts:92-106`
- **Problem:** The pre-filter only excludes `marker-symbol === 'building'`.
  `VehicleFeature.geometry.type` can be `'LineString'` (`types.ts:4`; `onEachFeature`
  handles LineString at `markers.ts:799`). If a LineString feature is in the array,
  `coordinates[0]` / `[1]` are arrays/undefined → `L.latLng(undefined, [...])` → NaN
  marker, and the fallback id `${[lng,lat]}-...` is garbage.
- **Fix:** Filter to Point geometries and validate coordinates before use:
  ```ts
  const vehicleFeatures = features.filter(
    (f) =>
      f.geometry?.type === 'Point' &&
      f.properties['marker-symbol'] !== 'building' &&
      Array.isArray(f.geometry.coordinates) &&
      f.geometry.coordinates.length >= 2
  )
  ```
- **Verify:** Unit test passing a LineString feature through `updateMarkers` asserts
  it is ignored without throwing.

### [ ] B3. `reattachMarkerToCluster` orphans markers without a route
- **Location:** `marker-manager.ts:55-67`
- **Problem:** If `feature?.properties?.route` is falsy, the marker is removed from
  `mapRef` but never added back to any layer group. The marker vanishes permanently
  while still leaking in `currentMarkers` / `markerFeatureCache` with no layer parent.
- **Fix:** Only `mapRef.removeLayer(marker)` when you can re-add to a group. If no
  route group resolves, add the marker directly to `mapRef` (or a default group) so
  it stays visible. Always leave the marker parented somewhere.

### [ ] B4. `feature.id === 0` treated as missing
- **Location:** `marker-manager.ts:98`
- **Problem:** `feature.id || fallback` treats the valid numeric id `0` as falsy and
  falls back to coordinates (re-introducing B1).
- **Fix:** `feature.id != null ? feature.id : fallback`.

### [ ] B5. Detached marker's layer-group mapping goes stale
- **Location:** `marker-manager.ts:40-49` + the removal path in `updateMarkers`
- **Problem:** `detachMarkerFromCluster` removes the marker from its cluster group
  but leaves `markerToLayerGroup` pointing at the old group. While detached the marker
  lives on `mapRef`, yet `markerToLayerGroup` still says "in the old group". If
  `syncMarkerLayerGroups` runs while detached, or the vehicle's route changes, the
  mapping is wrong. The removal path then calls `group.removeLayer(marker)` on a group
  the marker is no longer in (harmless no-op) but the inconsistency is a latent bug.
- **Fix:** In `detachMarkerFromCluster`, clear/mark `markerToLayerGroup` (e.g. delete
  the entry or store a sentinel) so `syncMarkerLayerGroups` and the removal path know
  the marker is detached. In `reattachMarkerToCluster`, recompute the group from the
  *current* feature route (read from `markerFeatureCache`), not a cached mapping.

### [ ] B6. Route change for an existing marker is not reconciled
- **Location:** `marker-manager.ts:110-121`
- **Problem:** For existing markers the code updates position/icon/opacity but never
  checks whether `feature.properties.route` changed since last tick. If it did, the
  marker stays in the old layer group (`markerToLayerGroup` not updated) and renders
  on the wrong overlay toggle.
- **Fix:** Compare the new route to the cached feature's route; on change, remove the
  marker from the old group, add it to `getLayerGroupForRoute(newRoute)`, and update
  `markerToLayerGroup`. (Skip this while detached — see B5.)

---

## Performance issues

### [x] P1. `setIcon` called every tick for every marker (DOM thrash) — biggest win
- **Location:** `marker-manager.ts:117-120`
- **Fix:** Added `markerLastIcon` WeakMap tracking last icon per marker. Only calls
  `setIcon` when the icon reference changes (cache hit → same object → skip).

### [x] P2. Icon cache thrash in triangle mode (continuous bearing key)
- **Location:** `markers.ts:83-84` (key), `markers.ts:442-446` (eviction)
- **Fix:** Bearing quantized to nearest 5° in both the cache key and the rendered CSS
  (`--vehicle-icon-bearing`). Added `quantizeBearing` helper. Reduced from 360 buckets
  to 72.

### [x] P3. Double `getVehicleRenderState` for new markers
- **Location:** `marker-manager.ts:108` and `:123` → `markers.ts:367`
- **Fix:** `pointToLayer` now accepts an optional third `precomputedRenderState`
  parameter. `updateMarkers` passes the already-computed `renderState` through,
  eliminating the redundant turf pass for new markers.

### [x] P4. Shapes array re-allocated per vehicle per tick (×2)
- **Location:** `markers.ts:266-267` and `:228-229`; `geometry-utils.ts:540-552`
- **Fix:** `getVehicleRenderState` now passes the already-fetched `routeShapes` array
  into `withRouteAlignedBearing` as a third parameter, eliminating the second shape
  array build and iteration.

### [x] P5. Shapes fetched even for stopped vehicles
- **Location:** `markers.ts:265-276` (and `withRouteAlignedBearing` →
  `geometry-utils.ts:252`)
- **Fix:** Added `feature.properties.status !== 'STOPPED_AT'` guard to the
  `getVehicleRenderState` if-condition. Stopped vehicles skip all shape work
  entirely.

### [x] P6. Triple turf `nearestPointOnLine` for commuter-rail inbound
- **Location:** `geometry-utils.ts`
- **Fix:** Refactored `snapVehicleToRouteInternal` to track the best shape's optimized
  coordinates (`bestFinalCoords`) during the main shape loop. Replaced
  `offsetPositionAlongRoute` (which re-iterated all shapes with `nearestPointOnLine`)
  with a new `computeTrainOffset` that computes the offset on the already-known best
  shape coordinates in a single pass.

### [x] P7. Unconditional `setOpacity(1.0)` every tick
- **Location:** `marker-manager.ts:121`
- **Fix:** Removed the redundant `existingMarker.setOpacity(1.0)` call. Marker opacity
  is already 1.0 and never changed elsewhere.

### [x] P8. Popup HTML rebuilt every tick while open (Alpine state reset)
- **Location:** `map.ts:587-588` → `marker-manager.ts:175-179` → `markers.ts:605-796`
- **Fix:** Added `markerPopupHash` WeakMap and `getPopupContentHash` function.
  `handleMarkerPopupOpen` computes a hash from the feature's popup-relevant fields
  and skips `setPopupContent` when the hash matches. Alpine component state (including
  `alertsVisible`) is preserved across ticks with no data change.

### [x] P9. Per-popup `setInterval` lifecycle not idempotent
- **Location:** `markers.ts:500-535`
- **Fix:** Added `if (s._updateTimer) clearInterval(s._updateTimer)` guard in `init()`
  before creating the 30 s interval. Prevents timer stacking if Alpine re-initializes
  before `destroy()` is called.

### [x] P10. `isPrideVehicle` recomputed several times per vehicle per tick
- **Location:** `markers.ts:429, 456, 659` (and inside the icon-cache key path)
- **Fix:** Computed once in `createIconForFeature` and the boolean is passed through
  to `createTriangleIcon` and `createVehicleIcon` as a parameter.

### [x] P11. Snap cache always misses for fast vehicles
- **Location:** `geometry-utils.ts`
- **Fix:** When `vehicleId` is available, the snap cache key is now based on
  `vehicleId + route + direction` (stable per vehicle) instead of rounded lat/lng.
  Added a 50 m movement-distance guard so the cache entry expires if the vehicle has
  actually moved. TTL reduced from 5000 ms to 2000 ms.

### [x] P12. Per-tick array/Set allocations
- **Location:** `marker-manager.ts:90-94`
- **Fix:** Moved the marker ID `Set` outside the function scope (reused via
  `.clear()`), replaced `.filter()` with a `continue` guard in the loop.

---

## Minor / robustness

### [x] M1. `pointToLayer` title contains "undefined"
- **Fix:** `[feature.id, feature.properties.route, status, station].filter(Boolean).join(' ')`.

### [ ] M2. `mapRef` null guard leaks detached markers
- **Fix:** Assert or log if null at teardown.

### [ ] M3. Redundant `String()` in removal loop
- **Note:** Cannot remove — `currentMarkers` is `Map<string | number, L.Marker>`,
  so `markerKey` may be a number.

### [x] M4. Stray empty statement `;`` in caller
- **Location:** `map.ts:578`
- **Fix:** Deleted the line.

---

## Verification

After any changes, run:
```
task typecheck && task lint && task test
```
