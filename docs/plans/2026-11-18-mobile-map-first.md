# Mobile map-first plan and verification

## Goal

Recover map space on phones and installed PWAs while retaining discoverable
controls, readable map credits, accessible touch targets, and service notices.

The original screenshot showed roughly 69% map coverage, full-width chrome at
both edges, and excessive empty space below the bottom actions.

## Implementation plan — completed

1. Give the map a dynamic viewport shell. On mobile, extend it behind controls
   and safe areas; retain the desktop header and standalone document layouts.
2. Replace the mobile wordmark header with floating Search and live status.
   Give installed iOS controls an additional 1rem below the top safe area.
3. Replace the full-width bottom slab with a centered floating dock, approximately
   54px tall, retaining Follow, Nearby, Alerts, More, and their labels.
4. Replace the mobile scrolling ticker with a stationary service-change chip
   opening the existing Alerts sheet. Move show/hide into More and preserve
   dismissal cookies. Retain complete shutdown notices and the desktop ticker.
5. Measure top controls, dock, tracking status, and attribution for map clearance.
   Keep Layers, More, zoom controls, attribution, and vehicle popups clear of each
   other. Long tracking content scrolls in a labeled, focusable region.
6. Render attribution as a compact pill with provider links, omitting the optional
   Leaflet prefix. Balance the MapTiler SDK's manual attribution registration when
   its layer is removed so repeated OSM/MapTiler switches do not duplicate credits.
7. Remove explanatory subtitle copy from Alerts and Nearby, preserving their
   full-page links.

## Crowded layouts

- Expanded mobile Layers starts below Search. The notice chip, Zoom, and tracking
  status are temporarily hidden while choosing layers; the list scrolls above
  attribution and the dock.
- More temporarily hides tracking status and reserves attribution space. It has
  a viewport-based height limit on mobile and desktop.
- Zoom hides when its measured bounds would collide with top controls. Map zoom
  gestures remain available.
- Short windows hide the notice chip while tracking; notices remain in Alerts.
- Vehicle popup positioning measures control positions relative to the map and
  updates when popups open. Content height accounts for top and bottom controls.

## iOS PWA status-bar correction

Removed deprecated `apple-mobile-web-app-status-bar-style=black-translucent` from
shared and 404 templates, following a WebKit engineer's guidance in
[bug 317153, comment 2](https://bugs.webkit.org/show_bug.cgi?id=317153#c2).
Removed the associated clipped status-bar sampling surface. Keep
`viewport-fit=cover`, dynamic viewport sizing, and normal safe-area padding.

The user's iOS 27 report showed a 440×956 CSS-pixel screen with an 894px viewport,
62px top safe area, and 34px bottom safe area. All 17 recorded startup and
interaction samples had identical map bounds and zero scrolling. These dimensions
match [WebKit bug 313800, comment 3](https://bugs.webkit.org/show_bug.cgi?id=313800#c3).
A fixed-body workaround did not resolve the issue and was removed.

The user confirmed the PWA works after removing and re-adding its Home Screen icon.
Existing installations may retain install-time status-bar configuration, so this
reinstallation step matters when validating the updated metadata. Temporary display
measurement code, event listeners, copy controls, and diagnostic-only tests have
all been removed from the final implementation.

## Verification

- `task ci`: formatting, ESLint, TypeScript, and all 517 tests passed.
- `task build`: Vite and Hugo passed. Existing asset URL and large-chunk warnings
  remain. Temporary environment overrides use installed pnpm 11.5.3 without changing
  the project's pnpm 12.20.0 declaration or installing dependencies.
- Browser checks covered 320×568, 402×874, 874×402, and 1280×800, including a local
  stress fixture with larger text, long tracking details, and simulated safe areas.
  Visible control regions remained inside the viewport without intersections.
- Exercised Layers and More, notice dismissal/reopening, Alerts with the complete
  shutdown notice, and Search opening/input/closing. OSM rendered below the dock.
- Regression tests cover notice dismissal, control clearance, and repeated base-map
  attribution switching.
- Installed iPhone PWA validation came from the user's device. Native software-
  keyboard behavior has not been independently verified. The external live feed
  was intermittently unavailable during browser checks.
- Preview servers were stopped and temporary browser viewport overrides reset.

## Follow-up scope

Route-specific notice prioritization and a separate expandable tracking summary
remain follow-up work. This change preserves existing geolocation, vehicle tracking,
marker rendering, and alert filtering behavior.
