# Contributing to GamePrice

Start with the [local setup](README.md#local-setup). Use Node 24 and the committed npm lockfile. Always use a development database. Keep your branch focused on a single change.

## Reporting a problem

For an incorrect price, include the public game page, store, currency and the **Checked** time shown on the page. Distinguish the original USD amount from the converted NPR estimate. For an interface problem, include steps to reproduce, the browser, approximate screen width and theme. Remove personal information from screenshots. Send sensitive reports through the [private reporting process](SECURITY.md).

## Before opening a pull request

1. Run `npm run format:check`, `npm run lint`, `npm run check`, `npm test` and `npm run build`.
2. For data changes, add a numbered SQL file to `migrations/`. Leave applied migrations intact. Run `npm run migrate` twice and `npm run test:db` against a disposable database with schema creation privileges.
3. For UI changes, run `npm run test:e2e` against a local server. Check keyboard navigation and small screens in both themes. Include before/after screenshots for visual changes.
4. Describe which checks you ran and any deployment steps. Review staged files with `git diff --cached --stat` and `git diff --cached --check`.

## Data rules

- Validate provider responses and preserve their timestamps. Keep currency amounts in integer minor units.
- Keep recorded observations separate from provider-reported historical lows. Avoid seeded offers or invented history.
- Respect the outbound request budget. Never automate clicks on CheapShark redirects. Never perform a full catalogue crawl.
- Keep private sessions, browser data and personal lists out of shared caches, logs and screenshots.

See [SECURITY.md](SECURITY.md) for handling sensitive reports.
