# Security and privacy

Report sensitive issues privately through the repository's **Security → Report a vulnerability** option when enabled. Otherwise contact the repository owner privately. Avoid posting credentials, session cookies, database dumps or identifying screenshots in public issues. Include the affected revision, expected behavior, impact and a sanitized description of what happened.

## Operator checklist

- Protect `.env.local`, `.pgdata/` and backups. Supply deployment secrets through the hosting platform. Replace any credential that was accidentally published.
- Set `SITE_URL` to the public HTTPS origin. Keep PostgreSQL private and restrict runtime permissions. The development cluster and disposable CI database are for local testing only.
- Preserve cookie and content security headers. Keep HTML, server actions and React Server Component responses out of shared caches.
- Run one tracking worker per database for expiry and alert processing. Check its logs for missed refreshes.
- Search terms can appear in page URLs, provider requests and the response cache. Avoid logging query strings and personal data. Anonymous browser sessions expire after 365 days; deleting the cookie removes browser access before server-side expiry.
