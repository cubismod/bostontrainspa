# Fullscreen SSE Map Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Restore missing map logic from the original source, switch to SSE-only updates, and keep the map full-screen with a compact bottom control bar.

**Architecture:** Reintroduce the core rendering pipeline (`processVehicleData`, shape loading, layer controls) from the original map.ts while removing polling and refresh-rate logic. SSE will be the sole update source, with auto-reconnect backoff. UI remains full-viewport map with bottom bar controls only.

**Tech Stack:** Hugo, Vite, TypeScript, Leaflet, SSE (EventSource), Tailwind CSS.

---

### Task 1: Remove refresh-rate UI and polling artifacts

**Files:**
- Modify: `layouts/index.html:8-33`
- Modify: `map/src/map.ts`

**Step 1: Write the failing test**

No automated tests exist for UI controls. Skip test creation.

**Step 2: Remove refresh-rate UI**

- Delete the refresh-rate `<select>` control from `layouts/index.html`.
- Ensure the SSE status badge defaults to “Connecting…” and uses `live-connecting`.

**Step 3: Remove refresh-rate logic from map.ts**

- Remove `refreshRateElement` setup and change handler.
- Remove `isImmediateModeSelected`, `getAdaptiveRefreshRate`, `startUpdateInterval`, `stopUpdateInterval`, `intervalID`, `isTabVisible`.
- Remove any polling-related cache/interval logic and `annotate_map` usage.

**Step 4: Run typecheck to verify it fails**

Run: `pnpm -C map typecheck`
Expected: FAIL due to missing restored functions (until Task 2).

**Step 5: Commit**

```bash
git add layouts/index.html map/src/map.ts
git commit -m "chore: remove refresh rate controls"
```

---

### Task 2: Restore core render pipeline from original source (SSE-only)

**Files:**
- Modify: `map/src/map.ts`

**Step 1: Write the failing test**

No test harness available for map rendering. Skip test creation.

**Step 2: Restore core functions from original map.ts**

From `ryanwallace.cloud/map/src/map.ts`:
- Reintroduce `processVehicleData` (with marker updates, clustering, tracking overlays, building markers, and `scheduleShapesLoad`).
- Reintroduce `loadShapesOnce` and `scheduleShapesLoad` (shape layer loading).
- Reintroduce overlay control setup and layer visibility persistence (if not already present).
- Reintroduce `hookZoom(map, ...)` call for tracked overlays.
- Rewire SSE payload handling to call `processVehicleData` directly (no polling fallback).

Adjustments for SSE-only:
- SSE `onopen` should set status to Streaming and start heartbeat monitor.
- SSE `onmessage`/named events should parse and call `processVehicleData` immediately.
- SSE `onerror` should close the stream, set status to Offline (or Polling label replaced), and schedule reconnect with backoff (no polling fallback).
- Remove any references to `annotate_map` or polling caches.

**Step 3: Run typecheck to verify it passes**

Run: `pnpm -C map typecheck`
Expected: PASS.

**Step 4: Commit**

```bash
git add map/src/map.ts
git commit -m "feat: restore core map render pipeline"
```

---

### Task 3: Remove fullscreen dependency and leftover types

**Files:**
- Modify: `map/package.json`
- Modify: `map/src/types/vendor.d.ts`

**Step 1: Write the failing test**

No tests. Skip.

**Step 2: Remove fullscreen dependency and typings**

- Delete `leaflet.fullscreen` from `dependencies` in `map/package.json`.
- Remove the `declare module 'leaflet.fullscreen'` block from `map/src/types/vendor.d.ts`.

**Step 3: Run typecheck**

Run: `pnpm -C map typecheck`
Expected: PASS.

**Step 4: Commit**

```bash
git add map/package.json map/src/types/vendor.d.ts
git commit -m "chore: remove fullscreen dependency"
```

---

### Task 4: Clean up EasyButton and SSE status UI

**Files:**
- Modify: `map/src/map.ts`
- Modify: `map/src/styles/map.css` (if needed)

**Step 1: Write the failing test**

No tests. Skip.

**Step 2: Remove Refresh easyButton**

- Keep only Locate in the easyButton block.
- Ensure `updateSSEStatusUI` uses “Offline” or “Disconnected” instead of “Polling”.

**Step 3: Run typecheck**

Run: `pnpm -C map typecheck`
Expected: PASS.

**Step 4: Commit**

```bash
git add map/src/map.ts map/src/styles/map.css
git commit -m "chore: drop refresh button for SSE-only"
```

---

### Task 5: Build verification

**Files:**
- None (build only)

**Step 1: Run typecheck**

Run: `pnpm -C map typecheck`
Expected: PASS.

**Step 2: Run Vite build**

Run: `pnpm -C map build`
Expected: PASS.

**Step 3: Run Hugo build**

Run: `hugo`
Expected: PASS.

---
