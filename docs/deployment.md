# Deploy GamePrice

[README](../README.md) · [Copy the publishing prompt](publish-prompt.txt) · [Data and operations](operations.md) · [Security](../SECURITY.md)

GamePrice needs a **public Next.js web service**, **persistent PostgreSQL** and **one scheduler**. The web service renders game comparisons and handles private lists. The worker records prices even while nobody is browsing. GitHub hosts the source and runs checks; GitHub Pages cannot execute these services.

## Choose a host

| Option             | What to provision                                                                    | Public address                                        |
| ------------------ | ------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Managed hosting    | A Node 24 or Docker web service, a PostgreSQL database and a worker or scheduled job | The host's public HTTPS subdomain is enough.          |
| Self-hosted server | Docker Compose, persistent storage, backups and a reverse proxy                      | Point an approved domain at the proxy and enable TLS. |

Check the cost of storage, backups, outbound traffic and continuous worker time before provisioning. A sleeping service can delay price checks. Confirm the provider terms and artwork rights for your launch.

## 1. Publish the repository

Choose a GitHub owner, repository name and source visibility. A public website can run from a private repository. For an extracted source archive, initialize the repository with `git init -b main` and stage the reviewed files. For an existing checkout, preserve its history and inspect `git remote -v` before changing any destination.

Run the [local checks](../README.md#verification), then review `git status --short`, `git diff --cached --stat` and `git diff --cached --check`. Confirm that only `.env.example` is staged among environment files. Keep database files, local sessions and deployment credentials private.

For a new, empty GitHub repository with no configured remote, use your authorized Git identity and substitute the confirmed URL:

```sh
git commit -m "Publish GamePrice PC game price comparison"
git remote add origin https://github.com/OWNER/REPOSITORY.git
git push -u origin main
```

For a populated or protected repository, reconcile history and open a pull request. Check [GamePrice checks](../.github/workflows/ci.yml) before deploying. The workflow validates changes; the hosting service needs its own deployment configuration.

## 2. Configure the services

Use the host's environment and secret settings. Follow [`.env.example`](../.env.example) for variable names. Never prefix secrets with `NEXT_PUBLIC_`.

| Variable            | Where                  | Value                                                                                                                            |
| ------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Migration, web, worker | Private PostgreSQL connection string for the same database. Use verified TLS for remote connections.                             |
| `SITE_URL`          | Web                    | Canonical HTTPS origin, without a path or trailing slash. Controls metadata, sitemap links and the session cookie's Secure flag. |
| `CONTACT_EMAIL`     | Web, worker            | Optional operator contact sent in the provider User-Agent.                                                                       |
| `PORT`              | Web                    | Assigned by the host. `next start` defaults to `3000`.                                                                           |
| `POSTGRES_PASSWORD` | Compose only           | Long random alphanumeric secret for the included database. Compose creates `DATABASE_URL` from it.                               |

Use a separate database for each environment. Restrict runtime access to the application tables and views; grant schema changes to the migration role. Each Node process can use up to eight PostgreSQL connections. Reserve connections for migrations and administration.

### Managed hosting

1. Link the GitHub repository and select the release commit. Provision persistent PostgreSQL and reserve the web service's public URL. If the host assigns the URL at first deploy, update `SITE_URL` and restart the web service before sharing it.
2. Build using the [Dockerfile](../Dockerfile), or use Node 24 with `npm ci` followed by `npm run build`. Keep development dependencies through the build. The Docker image includes the runtime scripts and migrations.
3. Back up any existing database. Run `npm run migrate` **once per release**, using the same revision and database as the services. The migration runner locks the transaction and skips applied files. Verify both `001_catalogue.sql` and `002_daily_prices.sql` are recorded in `migrations`.
4. Start the web service with `npm start`. Route public HTTPS traffic to its HTTP port. Allow writes to `.next/cache` for image optimization. Preserve the original host, cookies and content security headers. Disable shared caching of HTML, server actions and React Server Component responses.
5. Start a single private worker with `npm run worker`. Alternatively, run `npm run alerts` on `*/10 * * * *` with overlapping runs disabled. The worker needs no public port. Keep one scheduler per database across redeployments.

### Self-hosted Docker Compose

[Compose](../compose.yaml) starts PostgreSQL 17, a one-time migration, the web service and the worker. Set `POSTGRES_PASSWORD`, `SITE_URL` and optional `CONTACT_EMAIL` in the deployment environment. Compose uses a separate named volume; the local development cluster stays on your machine.

```sh
docker compose config --quiet
docker compose up --build -d
docker compose ps -a
docker compose logs --tail=50 migrate worker app
```

Expect the migration to exit with code `0`, the database to become healthy and the app and worker to stay running. The app binds to `127.0.0.1:3000` on the server. Put an HTTPS reverse proxy on that host in front of it, with request size limits and client throttling. Keep database and worker ports private. Preserve the volume during updates; `docker compose down -v` deletes it.

## 3. Verify the public website

- [ ] Open the HTTPS address signed out, ideally from another device. Check that no host login or preview password is required. Inspect the page content as well as the HTTP status.
- [ ] Check the spotlight, slide controls, a search result and a multi-store comparison at desktop and mobile widths. Confirm the rate date, USD prices, NPR estimate and check time. Inspect the store URLs without automating visits to affiliate redirects.
- [ ] Save one game and create an alert in a fresh browser profile. Reload, verify that another profile has empty lists, and remove the test entries.
- [ ] Open `/robots.txt` and `/sitemap.xml`. Confirm the sitemap and game page canonical links use `SITE_URL`. A successful robots response alone only confirms that the web process answers.
- [ ] Check worker logs for `Tracked games due`, `Featured offers` and `Daily checks`. Confirm a recent `history.checked` timestamp. A new database needs checks on two Nepal dates for a multi-day chart.
- [ ] Add the verified HTTPS URL to the README and repository website field. Record the deployed commit, service names, backup policy, costs and any unverified checks.

## Updates and recovery

Build the candidate release, back up PostgreSQL, run pending migrations and deploy the web and worker from the same revision. Repeat the public checks. If a release fails, stop the affected worker and redeploy the last known working revision when the current schema supports it. For an incompatible schema, prepare a corrective migration or restore a verified backup into a separate database and validate it before switching traffic. Keep the original database until recovery is confirmed.

See [operations](operations.md#troubleshooting) for missing prices, daily history and delayed alerts.
