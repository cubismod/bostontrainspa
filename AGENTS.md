# Boston Train Tracker
This is a single-page map that displays real time transit vehicle positions of the MBTA (Massachusetts Bay Transit Authority).

## Technical Details

The app uses Hugo and Vite to ship a TypeScript based, real-time mapping application using Leaflet and OpenStreetMap/MapTiler.
ESLint is used for linting and Prettier for formatting.

All app code is in `map/` with packaging commands in `map/package.json`.

## Commands

Note: **Never** use `npm`/`npx`, always use `pnpm`/`pnpx`.
Task is used as a Task runner and command commands are in `Taskfile.yaml`.

- `task dev` - Run a live hugo dev server, **always** clean this up after usage.
- `task build` - Bundle the app with Vite and then rebuild the site with Hugo.
- `task build:vite` - Just create the Vite bundle without rebuilding the site.
- `task build:hugo` - Just rebuild the site with Hugo without bundling.
- `task test` - Run tests.
- `task ci` - Run all tasks that would be performed on GitHub Actions together.

### Linting

- `task typecheck` - Run TypeScript type checking.
- `task lint` - Run ESLint.
- `task lint:fix` - Run ESLint with fix.
- `task format` - Run Prettier.
