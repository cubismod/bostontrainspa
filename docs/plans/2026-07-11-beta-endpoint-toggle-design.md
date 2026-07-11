# Beta Endpoint Toggle Design

A "Beta features" option in the Settings (info) modal that switches the user to
the `dev.bostontraintracker.com` API endpoint and enables SSE compression.
The preference is persisted in a cookie and applied on the next page load.

## Motivation

Allow users to opt into the development endpoint and compressed SSE stream for
testing without changing deployment configuration. The existing
`compressionEnabled` flag and `vehiclesUrl` are read once at startup, so the
toggle takes effect after a reload.

## Config & Cookie Layer

`map/src/config.ts`:

- `getConfig()` checks the `beta` cookie and, when `'true'`, forces
  `vehiclesUrl` to `https://dev.bostontraintracker.com` and
  `compressionEnabled` to `true`.
- This override takes priority over `window.__CONFIG__` and `import.meta.env`
  for `vehiclesUrl` and `compressionEnabled` only — `bosUrl`, `mtKey`, and
  `prideVehicleIds` keep the normal precedence. The override is required
  because Hugo always injects `window.__CONFIG__` from `hugo.toml` params, so
  a fallback chain would never reach the cookie.

`map/src/map-preferences.ts`:

- New `getSavedBeta()` / `saveBeta()` helpers using the existing
  `getCookie` / `setCookie` utilities, cookie name `beta`, storing `'true'` or
  `'false'`.

## UI

`layouts/index.html` (inside the existing "Display settings" section, after the
Clustering row):

- A new toggle row titled "Beta features" with a description noting the dev
  endpoint, compression, and reload requirement.
- A button with `id="toggle-beta"`, styled like the other setting toggles, with
  a `science` Material icon and an `aria-label`/`title` bound to
  `$store.ui.betaToggleLabel`.
- An active visual state when `$store.ui.betaActive` is true.

`map/src/ui-store.ts`:

- Add `betaActive: boolean` and `betaToggleLabel: string` to `UiStoreState` and
  `createUiStoreState()`.
- Add `setBetaActive` and `setBetaToggleLabel` setters following the established
  pattern.

`map/src/dom-refs.ts`:

- Add `toggleBeta: HTMLButtonElement | null` wired to `getElementById('toggle-beta')`.

`map/src/map.ts`:

- On startup, read the saved beta cookie to initialize `betaActive`/label.
- Click handler: toggles the cookie, updates the label/active state, then calls
  `window.confirm` prompting a reload; on accept, `location.reload()`.

## Reload UX

A native `window.confirm("Reload to switch endpoints?")` dialog after toggling.
Accepting reloads immediately; declining leaves the cookie set for the next
manual reload.

## Data Flow

1. User clicks the beta toggle in the Settings modal.
2. `saveBeta('true'|'false')` writes the cookie.
3. UI state (`betaActive`, `betaToggleLabel`) updates instantly for feedback.
4. `window.confirm` prompts reload; on accept `location.reload()`.
5. On next load, `getConfig()` reads the cookie and resolves the dev endpoint
   with `compressionEnabled = true`, so the SSE stream URL becomes
   `${vehiclesUrl}/vehicles/stream?compress=true`.

## Testing

- `map/src/__tests__/config.test.ts`: beta cookie `'true'` → dev endpoint +
  compression on (even when `window.__CONFIG__` sets a different url/false
  compression); cookie absent/`'false'` → injected config/defaults respected;
  non-vehicles fields (`bosUrl`, `mtKey`) still come from `window.__CONFIG__`
  when beta is on.
- `map/src/__tests__/map-preferences.test.ts`: `getSavedBeta`/`saveBeta`
  round-trip and invalid-value handling.

## Verification

`task typecheck`, `task lint`, `task test`.