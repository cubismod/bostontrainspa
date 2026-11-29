# Boston Train Tracker

Real-time MBTA transit map as a single-page Hugo site. Shows live vehicle positions for subway, commuter rail, bus, ferry, and Amtrak on a Leaflet map with SSE streaming updates.

## Prerequisites

- [Go](https://go.dev/dl/) (for Hugo)
- [Hugo](https://gohugo.io/installation/) (extended edition)
- [Node.js](https://nodejs.org/) 20+
- [pnpm](https://pnpm.io/installation) 10+
- [Task](https://taskfile.dev/installation/) (task runner)


## Quick Start

```sh
# Install JS dependencies
task install

# Build everything (Vite + Hugo)
task build

# Start dev server at http://localhost:1313
task dev
```

## Available Tasks

| Task | Description |
|------|-------------|
| `task install` | Install pnpm dependencies |
| `task dev` | Build Vite app, then start Hugo dev server with live reload |
| `task dev:vite` | Start Vite dev server only (port 3000, no Hugo templates) |
| `task dev:watch` | Run Vite in watch mode (rebuilds `static/` on file changes) |
| `task build` | Full production build (Vite + Hugo) |
| `task build:vite` | Build TypeScript/CSS into `static/` |
| `task build:hugo` | Build Hugo site into `public/` |
| `task typecheck` | Run TypeScript type checking |
| `task format` | Format code with Prettier |
| `task format:check` | Check formatting without writing |
| `task clean` | Remove all build artifacts |
| `task serve` | Serve an already-built site |

## Development Workflow

The build has two stages:

1. **Vite** compiles TypeScript + Tailwind CSS from `map/src/` into `static/` (produces `app.js`, `app.css`, and lazy-loaded chunks)
2. **Hugo** assembles the final site in `public/`, combining `static/` assets with HTML templates from `layouts/`

For iterative development, two approaches:

**Option A** - Full stack with Hugo live reload:
```sh
# Terminal 1: watch for TS/CSS changes and rebuild static/
task dev:watch

# Terminal 2: Hugo dev server with live reload
task serve
```

**Option B** - Vite dev server only (faster HMR, but no Hugo templates):
```sh
task dev:vite
```
This serves the Vite app directly at `http://localhost:3000`. The map works but you won't see Hugo's `baseof.html` template wrapping.

## Configuration

API endpoints are configured in `hugo.toml` and injected into the page as `window.__CONFIG__`:

```toml
[params]
  vehicles_url = "https://api.bostontraintracker.com"
  bos_url = "https://bos.ryanwallace.cloud"
  mt_key = ""  # MapTiler API key (optional, falls back to OSM tiles)
```

The main menu's Timelapse button is controlled at build time by
`params.timelapse_enabled`. It defaults to `false` in `hugo.toml` and
`hugo_docker.toml`; set it to `true` in the config used for your build to show
the button. This setting only controls the menu link; `/timelapse/` remains
directly accessible.

For Vite dev server, set environment variables instead:

```sh
VEHICLES_URL=https://api.bostontraintracker.com BOS_URL=https://bos.ryanwallace.cloud task dev:vite
```

## Project Structure

```
bostontraintrackerspa/
├── hugo.toml              # Hugo config + API params
├── Taskfile.yaml          # Task runner commands
├── content/_index.md      # Homepage content
├── layouts/
│   ├── _default/baseof.html  # Base HTML template (config injection)
│   └── index.html             # Homepage (map + controls)
├── map/                   # Vite + TypeScript project
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── src/
│       ├── main.ts            # Entry point
│       ├── map.ts             # Map orchestrator
│       ├── markers.ts         # Marker creation & popups
│       ├── marker-manager.ts  # Marker lifecycle management
│       ├── layer-groups.ts    # Overlay layer definitions
│       ├── geometry-utils.ts  # Vehicle snapping with Turf.js
│       ├── tracking.ts        # Vehicle tracking overlays
│       ├── amtrak.ts          # Amtrak data fetching
│       ├── utils.ts           # Cookie/color utilities
│       ├── types.ts           # TypeScript interfaces
│       └── styles/map.css     # Consolidated CSS
├── static/
│   └── images/icons/      # SVG transit icons
└── public/                # Built site (gitignored)
```

## Timelapse playback

Cinematic tracking normally keeps zoom between 13 and 14.5. Nearby rail vehicles
in central Boston can earn a closer view, capped at 15.5. Proximity and distance
from downtown taper the adjustment; automatic close-ins require two seconds of
cluster presence, with an eight-second cooldown between animated zoom changes.
Neighborhood checks run at most once every 750ms and use the displayed markers, without extra
network requests. Reduced-motion mode keeps its fixed-zoom behavior.

When the tracked vehicle becomes inactive, playback keeps running and follows
another active vehicle as soon as one appears. If none is available, it waits
through empty recordings and resumes when vehicles return. The playback bar's
Jump toggle is off by default; when enabled, it also switches to a random vehicle
after 30 seconds of actual playback time. Paused and buffering time do not count
toward that interval. At the live edge it checks for newer recordings and
continues automatically. Seeking while paused or closing a vehicle popup
manually does not trigger a jump.

Playback and seeking skip missing recording windows while keeping the last good
map visible. Forward searches reuse cached chunks, remember empty chunks, and use
the same paced, cancellable loader with a four-chunk payload cache. They stop at
the next real observation; recorded snapshots with zero vehicles still render
normally so inactive-vehicle tracking can pause playback. If there is no later
recording, playback pauses on the last good map with an explanatory notice.

## App notifications

Use `map/src/notifications.ts` for app feedback. `showNotification({ id, message,
kind })` shows a dismissible toast that fades after five visible seconds; reuse
an event's `id` to update it without stacking duplicate notices, and call
`dismissNotification(id)` when the condition resolves. Kinds are `info`, `success`,
`warning`, and `error`. Hover, keyboard focus, dialogs, and background tabs pause
dismissal; updated messages receive a fresh reading interval. Reduced-motion
preferences remove the fade animation. Set `durationMs: 0` for a notice that must
remain until dismissed, or supply a custom reading interval in milliseconds.
Toasts do not take keyboard focus, and inline alerts never auto-dismiss.

For loading states or errors that need action in a specific view or dialog, use
`setInlineNotice(container, message, kind)` instead. Give existing message and
icon elements `data-notice-message` and `data-notice-icon` attributes to preserve
other controls such as Retry. Static inline alerts use the same `app-notice`
class and `data-kind` attribute. Transit service alerts remain page content.

## Deployment

Run `task build` and deploy the `public/` directory to any static hosting.

For SEO, build with the production URL so Hugo emits absolute canonical URLs,
Open Graph URLs, and sitemap entries:

```sh
SITE_URL=https://your-production-domain.example ./build.sh
```

On Cloudflare Pages, set `SITE_URL` to the public custom domain. The build script
falls back to `CF_PAGES_URL` when `SITE_URL` is not set.
