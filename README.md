<p align="center">
  <img src="docs/images/mark.svg" width="64" height="64" alt="">
</p>

<h1 align="center">GamePrice</h1>

<p align="center">
  <strong>Compare PC game prices in Nepal.</strong><br>
  See US store offers in Nepali rupees, follow daily price changes and set a target for your next game.
</p>

<p align="center">
  <a href="https://gameprice-76ay.onrender.com">Live site</a> ·
  <a href="#local-setup">Run locally</a> ·
  <a href="docs/deployment.md">Deploy</a> ·
  <a href="docs/publish-prompt.txt">AI publishing prompt</a> ·
  <a href="docs/operations.md">How prices work</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

![GamePrice in dark mode with a featured deal, two side banners and a row of popular PC games priced in NPR](docs/images/home.webp)

<p align="center">
  <a href="docs/images/mobile.webp">Mobile view</a> ·
  <a href="docs/images/compare.webp">Store comparison in light mode</a><br>
  <sub>Captured from the running app. Prices and availability change.</sub>
</p>

## Find a game within your budget

|                    | What you can do                                                                                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Discover**       | Browse recent sales and popular deals. The spotlight advances every five seconds. Use the dots, arrows, keyboard or a swipe to choose a game.                   |
| **Search**         | Press `/` to focus search. Filter by store, Steam review score, sale status and a spending limit in NPR or USD.                                                 |
| **Compare**        | Open a game to see active store offers, the lowest available price, the original USD amounts and the last check time.                                           |
| **Follow prices**  | Compare CheapShark's all-time low with daily observations recorded in Nepal time. Expand the records to see check counts and any price changes within each day. |
| **Save and track** | Use the heart to save a game or the bell to set a one-time in-app alert. Each browser can keep up to 25 games in each list.                                     |

> [!IMPORTANT]
> NPR amounts are estimates based on [Frankfurter](https://api.frankfurter.dev/v2/rate/USD/NPR). [CheapShark](https://apidocs.cheapshark.com/) supplies US offers and store links. Check Nepal activation, taxes, fees and the final checkout price before buying.

### What changes automatically?

- **Every 10 minutes:** visible pages request an update. The worker checks due tracked games and refreshes featured offers. New eligible discounts can replace expired promotions when the provider reports the change.
- **Each Nepal calendar day:** the last observed best USD price becomes that day's point. The graph needs two observed dates. Missing dates stay empty, and cached page views add no observations.
- **When a target is reached:** the alert appears in the same browser. Clearing its session cookie removes access to saved games and alerts. There is no email delivery or cross-device sync.

## Local setup

Use **Node.js 24**, npm and an internet connection for prices, exchange rates and artwork. No provider API key or seed import is required. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

**1. Install and start PostgreSQL** in the project directory. Keep this terminal open.

```sh
npm ci
npm run db:local
```

The first run creates `.env.local` with a random password and a persistent development cluster in `.pgdata/` on `127.0.0.1:55438`. Both stay out of Git. To reuse an existing development database, skip `db:local`, copy [`.env.example`](.env.example) to `.env.local` and set `DATABASE_URL`.

**2. Apply migrations and start the website** in a second terminal.

```sh
npm run migrate
npm run verify
npm run dev
```

Open **[localhost:3000](http://localhost:3000)**. `verify` checks real provider data. If a feed is unavailable, see [troubleshooting](docs/operations.md#troubleshooting).

**3. Start background tracking** in a third terminal.

```sh
npm run worker
```

Use one worker per database. An external scheduler can run `npm run alerts` every ten minutes instead.

## Deployment

The [deployment guide](docs/deployment.md) covers GitHub, managed hosting, self-hosted Docker Compose, public HTTPS checks and rollback. To delegate publishing, give an AI with repository and hosting access the project and the [copy-ready prompt](docs/publish-prompt.txt).

| Component  | Production setup                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| Web        | Next.js 16 App Router and TypeScript. Build with `npm ci` and `npm run build`, serve with `npm start`. |
| Storage    | Persistent PostgreSQL. Set `DATABASE_URL` and run `npm run migrate` before starting the release.       |
| Tracking   | One `npm run worker` process using the same database.                                                  |
| Public URL | Set `SITE_URL` to the actual HTTPS origin for canonical links, the sitemap and secure cookies.         |

## Verification

```sh
npm run format:check
npm run lint
npm run check
npm test
npm run build
```

Run the following against a **migrated development database**. The browser tests create and edit saved items.

| Command             | Coverage                                                                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:db`   | Uses a temporary schema for real observations, daily changes, transactions, alert thresholds and outage handling. Requires schema creation privileges. Cooldown warnings are expected.       |
| `npm run verify`    | Checks for fresh provider data, a USD/NPR rate and a multi-store comparison.                                                                                                                 |
| `npm run test:e2e`  | Exercises the running app, including touch controls, preferences, lists, filters, session isolation and an axe homepage scan. Defaults to `http://localhost:3000`; override with `TEST_URL`. |
| `npm run benchmark` | Measures a local production build. See the [benchmark procedure](docs/operations.md#performance-checks).                                                                                     |

Playwright uses Edge on Windows. On Linux and macOS, install Chromium with `npx playwright install chromium`. Live checks need reachable providers or fresh cached responses.

[GitHub Actions](.github/workflows/ci.yml) runs the standard checks and repeats migrations on pull requests and pushes to `main`. For provider and browser coverage, use **Actions → GamePrice checks → Run workflow** and enable the live checks option.

## Project guide

| Path                         | Responsibility                                                            |
| ---------------------------- | ------------------------------------------------------------------------- |
| [`app/`](app/)               | Pages, responsive components, search, preferences and server actions      |
| [`lib/`](lib/)               | Provider validation, catalogue, currency conversion, caching and sessions |
| [`migrations/`](migrations/) | PostgreSQL tables, relationships and daily price view                     |
| [`scripts/`](scripts/)       | Local database, migrations, tracking, live verification and benchmarks    |
| [`tests/`](tests/)           | Unit, PostgreSQL and browser tests                                        |

[Data sources and operations](docs/operations.md) · [Contribution guide](CONTRIBUTING.md) · [Security and privacy](SECURITY.md)

Game artwork and store marks belong to their respective owners. Automated tests inspect CheapShark links without following affiliate redirects.
