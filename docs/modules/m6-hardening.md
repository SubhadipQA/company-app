# M6: Hardening and handover

**Read:** AGENTS.md, 00-core-rules, ref/permissions, ref/open-questions (A12).

## Build
- Permission review against `ref/permissions`, with an **automated role x action matrix test** over the real API.
- Audit log viewer with filters and Excel export (finish if not complete).
- One end-to-end scenario test (Supertest against a test database): quotation -> approval -> win -> sales order -> advance invoice -> final invoice -> payment -> credit note. Optional single Playwright smoke test of login and creating a quotation.
- Security pass: dependency audit (`pnpm audit`), helmet headers, cookie flags, origin check, rate limits, log redaction, no secrets in the repo.
- Backups: daily `pg_dump` cron plus a documented, tested restore.
- README: setup, scripts, how to run tests, cron lines (expiry job, backup), deployment.
- Seeder: Admin user from env, states, outcome reasons, sample products.
- Deployment notes: Node 22 + PostgreSQL 16 + nginx (serves `apps/web/dist`, proxies `/api`) + systemd or pm2; migrations run on deploy; any VPS.
- Final `DECISIONS.md`.

## Done when
- All checks pass (`pnpm check`).
- The permission matrix is verified by automated tests.
- A restore from a backup into a fresh database works and the app boots against it.
- A new developer can run the app from the README alone.
