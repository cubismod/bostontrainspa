# Desktop/tablet view — Design (2026-10-04)

## Goal

At widths of 768px and above, show the six secondary map actions directly in the bottom dock alongside Follow, Nearby, and Alerts. Preserve the compact More sheet on phone-sized screens.

## Design

Keep the existing bottom dock and button identities. Place the existing More sheet inside the action row so CSS can flatten its wrappers at desktop/tablet widths. Hide the More trigger at those widths and present the six existing labeled actions as peers of the three primary actions. Use a single-line dock with compact fixed-width secondary buttons; retain the tracking/status row above it. At narrower widths, retain the More trigger and expandable sheet, allowing the sheet to wrap beneath the primary controls.

This reuses existing markup, Alpine state, and button event handlers; it adds no new application state or dependencies. The CSS breakpoint is 768px.

## Verification

- Add a layout regression assertion for the wider-screen breakpoint and visible secondary actions.
- Run the focused layout test, full test suite, typecheck, lint, formatting check, and Vite/Hugo build.
- Verify the phone and tablet/desktop arrangements at representative viewport widths.

## Scope

No changes to the map, tracking behavior, action labels, or modal behavior. Leave all work uncommitted unless the user explicitly approves a commit.
