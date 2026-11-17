# Stop rendering benchmark

Run `pnpm --dir map benchmark:map`, open http://127.0.0.1:4178 in Firefox or Chromium, and press **Run benchmark**. Keep the whole 1000 × 600 map visible, in a foreground tab, with a viewport at least 1040 × 850. Stop the server with Ctrl+C. It listens only on loopback. The page shows raw samples and median/p95 summaries; results are also saved to `/tmp/btt-browser-benchmark.json`. Build first with `task build:vite` when changing application CSS.

For paired comparisons, capture the old implementation **before editing**:

```sh
pnpm --dir map exec esbuild src/stops.ts --bundle --platform=node --format=cjs --outfile=/tmp/stops-baseline.cjs
# Make changes, then compare with the frozen baseline:
pnpm --dir map benchmark:map /tmp/stops-baseline.cjs
```

The server builds current source at startup; restart after edits. It uses existing dependencies and adds nothing to the production bundle. Baseline artifacts stay outside the repository to avoid maintaining a duplicate implementation. The original baseline remains at `/tmp/btt-stops-before.cjs` on this machine; its SHA-256 is recorded in the results. Temporary files are not durable: capture a new baseline before future changes.

## Workload

Fixtures are public API snapshots captured November 14, 2026 from `https://api.bostontraintracker.com/shapes` and `/stops/{route}` for Green B/C/D/E, Red, Orange and Blue: 118 unique stations and 5,404 track segments. Only geometry, route IDs, stop IDs, names and coordinates are retained. Requests use in-memory responses, eliminating network variation. Routes use Leaflet's Canvas renderer. Tiles are omitted to isolate stop-layer work.

Each implementation gets two warmups and twelve measured runs, alternating order each pair. Each run uses a fresh map centered on the dense Green Line area, zoom 15, and measures:

- `setup`: initialization through three animation frames, including fixture delivery and mounting. This is frame-paced elapsed time, not pure JavaScript CPU time.
- `mounted`: attached stop marker elements after setup; offscreen elements still count in the baseline.
- `sync`: total CPU time for 100 explicit visibility refreshes.
- `panCpu`: synchronous time for 60 12-pixel pan steps, returning to the starting view. Deferred rendering is included in frame gaps, not this CPU metric.
- `panP95`: p95 animation-frame gap during those pans; `panOver25` counts gaps over 25 ms. These measure pacing, not profiler paint timings.
- `popupRefresh`: CPU time for 100 unchanged updates of the same Babcock Street popup with one synthetic approaching Green B vehicle. `popupMutations` counts child-list mutations. The harness checks that a subsequent changed destination actually renders.

Raw samples are preserved; p95 across twelve runs uses nearest rank (therefore the maximum sample). Sub-millisecond timings are noisy. CI uses deterministic regression tests for bounded mounted markers, icon reuse and skipped unchanged DOM/position updates, rather than timing thresholds.

## Recorded comparison

See [results-chromium.json](results-chromium.json), measured in Chromium 157, viewport 1200 × 900, DPR 1. Median results:

| Measurement | Before | Current |
| --- | ---: | ---: |
| Mounted stop elements | 118 | 42 |
| 100 unchanged popup updates | 3.5 ms | 0.2 ms |
| Popup child-list mutations | 100 | 0 |
| Setup, including frame waits | 25.0 ms | 25.0 ms |
| 100 visibility refreshes | 1.6 ms | 2.7 ms |
| Pan synchronous CPU, 60 steps | 13.8 ms | 13.8 ms |
| Pan frame-gap p95 | 9.2 ms | 9.2 ms |
| Pan frames over 25 ms | 0 | 0 |

Viewport culling reduces mounted markers by 64%; unchanged popup updates use about 94% less CPU. Explicit visibility checks add about 0.011 ms per call. **This run does not demonstrate a setup or panning frame-rate improvement.** Both versions meet this machine's frame budget. This is not a Firefox measurement and excludes live vehicle movement, network tiles, map-provider costs, GC attribution and full application profiling. Repeat in Firefox on affected hardware before claiming that slowdown is resolved.

A separate Node/jsdom diagnostic with the same fixtures measured cold projection/index construction plus alignment of all 118 stops at median 1.20 ms, p95 2.42 ms over 100 warmed samples. That does not justify a more complex spatial index. The browser comparison above is the primary evidence; the earlier synthetic 500-stop jsdom setup timing is not a browser rendering measurement.
