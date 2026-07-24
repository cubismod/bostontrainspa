---
name: mbta-service-changes
description: Use when the user mentions MBTA service changes, shutdowns, planned work, or asks you to update the news ticker banner. Also use when reviewing MBTA news articles for rapid transit or commuter rail service impacts to add to the tracker.
---

# MBTA Service Change Data

## Overview

The MBTA tracker displays real-time planned service shutdowns via a scrolling marquee banner. Data lives in `static/data/shutdowns.json` and is fetched at runtime. You add or update entries there when the MBTA announces new planned work.

## Source

MBTA publishes planned service changes at https://www.mbta.com/news — look for articles titled "MBTA Announces [Month] Service Changes". The article lists all suspensions across rapid transit (Red, Orange, Green, Blue, Silver) and commuter rail lines.

## Schema

```json
{
  "shutdowns": [
    {
      "id": "hyphenated-machine-id",
      "message": "Line: Description of suspension. Alternatives noted.",
      "start": "2026-07-21T00:00:00-04:00",
      "end": "2026-07-30T03:00:00-04:00",
      "link": "https://www.mbta.com/PlannedWork"
    }
  ]
}
```

- `id` — kebab-case, unique. Convention: `{line}-{descriptor}-{month}` e.g. `orange-line-surge-aug20`
- `message` — Line name first, then what's suspended (stations or segment), dates, and alternatives. Keep concise; it scrolls in a marquee.
- `start` / `end` — ISO 8601 with timezone (`-04:00` for Eastern). Use midnight start of first day, 3:00 AM after last day (end of service).
- `link` — Optional URL for "more info". Use the article URL or `https://www.mbta.com/PlannedWork`.

## What to Include

| Include | Skip |
|---------|------|
| Full line suspensions (e.g. "Orange Line suspended Oak Grove to Back Bay") | Individual stop closures/skips (e.g. "Symphony Station closed", "Summit Ave bypassed") |
| Multi-day shutdowns (weekend or longer) | Single-station accessibility work |
| Rapid transit AND commuter rail | World Cup or event-specific service pattern changes |
| Shuttle bus or alternative service info in the message | Past events (check current date first) |

## Date Handling

Set end times to 3:00 AM the day after the last affected day so the banner clears after the final evening service. Example: "Aug 20-30" → end `2026-08-31T03:00:00-04:00`.

## Link

Link to the MBTA news article the data came from when possible, otherwise `https://www.mbta.com/PlannedWork`.

## After Adding

Run `task ci` from the repo root to verify formatting, typecheck, lint, and tests all pass.
