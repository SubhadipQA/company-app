# M0: Project setup and tooling

**Read:** AGENTS.md, 00-core-rules, 01-stack-setup, ref/design-system, ref/api-conventions.

## Build
- pnpm monorepo: `apps/api`, `apps/web`, `packages/shared`. Strict TypeScript base config, ESLint, Prettier, Vitest in every package.
- `docker-compose.yml` for local PostgreSQL 16 (optional). `.env.example` with all variables; `env.ts` validates them with Zod.
- API: Express 5 app with `helmet`, `pino-http` (with redaction), JSON body limit, `originCheck`, `validate()`, central `errorHandler` (maps `ZodError`, `BusinessRuleError`, auth errors to the shapes in `ref/api-conventions`), `GET /healthz` (checks the DB).
- Test database: Vitest global setup reads `TEST_DATABASE_URL`, runs migrations, and truncates tables between test files. It refuses to run if `TEST_DATABASE_URL` equals `DATABASE_URL`. Concurrency tests need real commits, so do not wrap every test in a rolled-back transaction.
- DB: Drizzle client, `withTx()` helper, `drizzle-kit` migrations, empty seed runner.
- Shared package: `Money` (decimal.js, half up), `Format.inr/date/qty`, `today()` in Asia/Kolkata, `BusinessRuleError`, `moneyStr` and `qtyStr` Zod schemas, with unit tests.
- Web: Vite + React + Tailwind + shadcn/ui, `tokens.css`, Inter bundled locally, app shell (sidebar, top bar), router, TanStack Query client, `api.ts` wrapper, a blank themed page.
- App name in one constant ("Company Admin").
- Pin exact dependency versions; record them in `DECISIONS.md`.
- Git: `.gitignore` covers `.env`; first commit on `main`; tag `baseline-v0`.

## Done when
- `pnpm dev` shows the themed blank shell and the API answers.
- `/healthz` returns OK and fails when the DB is down.
- `pnpm check` runs clean, using the separate test database. `.env.example` is complete and `.env` is not committed.
- `Money` tests cover half-up rounding and string round trips.
