# How GamePrice tracks prices

[README](../README.md) · [Deployment](deployment.md) · [Troubleshooting](#troubleshooting) · [Benchmarks](#performance-checks)

## From a search to a daily price

```mermaid
flowchart LR
  Browser[Browser] --> Web[Next.js]
  Web --> Catalogue[Catalogue and comparisons]
  Worker[Tracking worker] --> Catalogue
  Catalogue --> DB[(PostgreSQL)]
  Catalogue --> Feeds[Validated provider requests]
  Feeds --> CheapShark
  Feeds --> Frankfurter
  Feeds --> DB
```

1. **Discovery.** [CheapShark](https://apidocs.cheapshark.com/) supplies stores, deals and game lookups. The catalogue grows through requested searches and featured feeds. There is no full-catalogue crawl or seeded list. The provider's terms and request limits still apply.
2. **Search.** The service groups matching offers for each game within the current page. It rounds a budget up for the provider's whole-dollar filter, then applies the exact limit locally. Another page can contain the same title or additional stores. A narrow budget can leave a page empty.
3. **Comparison.** Opening a game requests a full lookup when its last check expires. A batch contains up to 25 IDs. Offers from active stores are ordered by price. The app stores integer USD cents and retains the original CheapShark deal IDs. Store links use CheapShark's `/redirect?dealID=…` URLs. Only people should follow these links; automated tests inspect their structure.
4. **Observation.** The [catalogue](../lib/catalogue.ts) commits fresh offers and the best available price together. An older response cannot overwrite a newer observation. Cached reads add no points. If an offer disappears, the recorded price can be null. A check time describes when GamePrice retrieved the data.
5. **History.** [The daily view](../migrations/002_daily_prices.sql) uses the last observed best USD price on each `Asia/Kathmandu` calendar date. It also returns the day's range and check count. Changes require adjacent dates with available prices; gaps break the line. The chart appears after two observed dates and shows up to 365 daily records. CheapShark's `cheapestPriceEver` is displayed separately.

## Currency and coverage

[Frankfurter v2](https://api.frankfurter.dev/v2/rate/USD/NPR) supplies the dated USD/NPR rate. Cards round estimates to whole rupees. Store comparisons and alert targets use minor units. The displayed exchange rate is also used to convert the provider's all-time low. Daily observations stay in USD so an exchange-rate change cannot create a price movement.

Listings can include editions, add-ons and preorders. Reviews, release dates and store availability depend on provider coverage. Steam artwork uses the game's app ID or an allowed provider thumbnail. The UI shows a fallback when artwork is unavailable. Game artwork, trademarks and store marks belong to their respective owners. Review usage rights before public distribution.

## Discovery and rotation

The homepage combines highly reviewed and recently updated sales. A featured game's cheapest offer must be discounted and from an active store. The lead rotates among up to five top games ranked by Steam review count multiplied by absolute savings. A feed timestamp keeps the opening choice stable for cached reads. Side banners favor recent discounts and current historical lows. The popular rail prioritizes retail price, then review count. These rankings do not measure sales volume.

With twelve picks, eight games rotate in the spotlight and two side-banner pairs alternate every two slides. With five to eleven, earlier spotlight games can rotate into the side slots. With fewer than five, the spotlight takes the full width. The visible carousel advances every five seconds. Arrows, dots, keyboard controls and swipes restart the interval. Pause holds the selection. Reduced motion removes the fade and countdown effects.

## Refresh schedule

| Data                      | Normal lifetime | During an outage                                                                                                                 |
| ------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Prices and offer listings | 10 minutes      | Previously checked data can appear with a warning for up to 72 hours.                                                            |
| Store directory           | 24 hours        | Inactive stores are excluded using the available directory.                                                                      |
| USD/NPR rate              | 4 hours         | A rate older than three days is marked stale. After seven days, the UI falls back to USD. Stale rates cannot trigger NPR alerts. |

Open pages refresh when due and catch up after returning to the tab or reconnecting. The [worker](../scripts/alerts.ts) checks up to 200 due wishlist and alert games in batches of 25, refreshes featured deals and samples up to 25 previously compared games missing a check today, oldest first. It also removes expired sessions, old API responses and expired rate limits. Provider updates, queues, downtime and rate limits can delay checks. A short sale can be missed.

The [request layer](../lib/source.ts) shares identical in-flight requests within a process. PostgreSQL enforces an application budget of 24 outbound requests per host per minute. Requests time out after seven seconds. HTTP 429 and 503 trigger a cooldown using `Retry-After` when available. Discuss higher traffic with the provider before increasing volume.

## Browser data

A random HttpOnly cookie identifies an anonymous browser session. PostgreSQL stores a digest of its value. Sessions expire after 365 days; clearing the cookie removes access. Wishlists and in-app alerts each support 25 games per session. An alert fires once and keeps the matched price until edited or removed. There is no email delivery, account recovery or cross-device sync.

## Troubleshooting

| Symptom                           | First check                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database connection refused       | Start the local PostgreSQL terminal or confirm the private database connection and TLS settings. Check that the intended environment supplies `DATABASE_URL`. |
| Missing `daily_prices` view       | Run `npm run migrate` against the same database used by the web and worker services.                                                                          |
| Empty chart on a new installation | Expand the daily records. Multiple checks on one Nepal date produce one point. Wait for a second date with genuine observations.                              |
| Old prices or delayed alerts      | Inspect the worker logs, the oldest tracked check and provider cooldowns. Keep exactly one scheduler. Avoid loops that retry during a cooldown.               |
| Missing wishlist                  | Confirm the same browser profile and origin are in use, cookies are allowed and HTTPS matches `SITE_URL`.                                                     |
| Public links point to localhost   | Set the canonical `SITE_URL` on the web service, restart it and inspect `/robots.txt` and `/sitemap.xml`.                                                     |

Use these read-only queries to check the deployment without exposing individual lists or session identifiers:

```sql
SELECT name, applied_at FROM migrations ORDER BY name;
SELECT max(checked) AS latest_observation FROM history;
WITH tracked AS (
  SELECT game FROM wishlist
  UNION SELECT game FROM alerts WHERE fired IS NULL
)
SELECT count(*) AS tracked_games, min(g.checked) AS oldest_check,
       count(*) FILTER (WHERE g.checked IS NULL) AS never_checked
FROM tracked t JOIN games g ON g.id = t.game;
```

## Performance checks

Use an isolated development database. Build once, start a local production server, then benchmark from another terminal:

```sh
npm run build
npm start -- --port 3100 --hostname 127.0.0.1
```

```sh
npm run benchmark
```

The [benchmark](../scripts/benchmark.ts) uses six fresh browser contexts at 1440 × 900. Row zero is the first visit; the summary reports the median of the remaining five. `TEST_URL` overrides the default `http://127.0.0.1:3100`.

| Metric   | Measurement                                                                            |
| -------- | -------------------------------------------------------------------------------------- |
| `ready`  | Milliseconds until the spotlight, two side banners and five cards have decoded images. |
| `load`   | Browser load event end, in milliseconds.                                               |
| `bytes`  | Image response bytes completed by the later of `ready` and `load`.                     |
| `search` | Milliseconds from search submission to the first visible result.                       |

The script also measures complete HTML reads after three warm-ups per route. Use the same machine, browser, viewport and feed, with no concurrent test runs. It requires all eight images and a searchable featured title. First visits can include downloads and image resizing.

Next.js caches optimized images on disk for at least a day. Within a process, up to 96 listing pages, one directory and one rate response can be reused for up to 60 seconds, capped by upstream freshness. Private lists and sessions stay outside this cache.
