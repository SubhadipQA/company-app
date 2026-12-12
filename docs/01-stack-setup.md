# Stack and setup

| Area | Choice |
|---|---|
| Language | TypeScript, `strict: true`, ESM |
| Runtime | Node 22 LTS |
| Monorepo | pnpm workspaces: `apps/api`, `apps/web`, `packages/shared` |
| API | Express 5, `helmet`, `pino` + `pino-http`, `express-rate-limit` |
| Validation | Zod (schemas in `packages/shared`, used by API and web) |
| Database | PostgreSQL 16, UTF-8 |
| ORM / migrations | Drizzle ORM (`drizzle-orm/node-postgres`, `pg`) + `drizzle-kit` |
| Auth | `express-session` + `connect-pg-simple`, `argon2` (argon2id) |
| Frontend | React, Vite, React Router, TanStack Query, TanStack Table, React Hook Form + `@hookform/resolvers/zod` |
| UI | Tailwind CSS + shadcn/ui (Radix), `lucide-react`, `sonner` toasts, Recharts |
| Money maths | `decimal.js` |
| Dates | `date-fns` + `@date-fns/tz` (Asia/Kolkata) |
| PDF | `pdfmake` (server side) |
| Excel | `exceljs` |
| File upload | `multer`, for the company logo endpoint only (no other uploads in Phase 1) |
| Email | `nodemailer` over SMTP, provider chosen by env |
| Jobs | CLI scripts run by system cron (no queue in Phase 1) |
| Tests / quality | Vitest, Supertest, ESLint, Prettier, `tsc --noEmit`; Playwright optional for one smoke test |

Do not add other major dependencies without asking. Pin exact versions in M0 and record them in `DECISIONS.md`.

## Folder layout
```
package.json  pnpm-workspace.yaml  tsconfig.base.json  docker-compose.yml  .env.example
packages/shared/src/
  money.ts  format.ts  dates.ts  enums.ts  permissions.ts
  tax/ lineCalculator.ts documentCalculator.ts amountInWords.ts financialYear.ts
  schemas/<module>.ts            Zod schemas = API contract
apps/api/src/
  server.ts  app.ts  env.ts      env parsed with Zod at boot
  db/ client.ts withTx.ts schema/<module>.ts migrations/ seed/
  middleware/ auth.ts authorize.ts validate.ts originCheck.ts errorHandler.ts rateLimit.ts
  modules/<module>/ routes.ts service.ts queries.ts scope.ts
  support/ audit.ts numberSequence.ts errors.ts pdf/ excel/ mail/
  jobs/ expireQuotations.ts
  assets/fonts/                  Inter static TTF files
apps/web/src/
  main.tsx  routes.tsx  lib/ api.ts queryClient.ts
  components/ ui/ (shadcn)  DataTable  MoneyInput  StatusBadge  ConfirmDialog
  features/<module>/ pages, components, hooks
  styles/tokens.css
apps/api/tests  packages/shared/tests
```

## Environment (`.env.example`, never commit `.env`)
`NODE_ENV`, `APP_NAME` (placeholder "Company Admin", one constant in shared), `APP_URL`, `PORT`, `DATABASE_URL`, `TEST_DATABASE_URL` (a separate database used only by tests), `SESSION_SECRET`, `DISPLAY_TIMEZONE=Asia/Kolkata`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM_NAME`, `MAIL_FROM_ADDRESS`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`. `env.ts` validates all of them with Zod and the app refuses to start if one is missing.

## Security
HTTPS in production (nginx). Same-origin SPA and API, so no CORS. `helmet` headers. Session cookie httpOnly, SameSite=Lax, Secure in production. CSRF protection: SameSite=Lax, reject non-GET requests whose `Origin` does not match `APP_URL`, JSON bodies only, no state change on GET. Rate limit login (5 failed attempts per 15 minutes per IP and email, stored in the DB) and the PDF and email endpoints. Drizzle/parameterized queries only (no string-built SQL). Least-privilege DB user. Escape or never interpolate user text into PDFs (pdfmake takes data, not HTML). Never log passwords, tokens, session ids or SMTP credentials (configure `pino` redaction).

## Performance and operations
Paginate every list on the server. Index foreign keys, status, owner_id, dates, document numbers and customer search fields. Compute dashboard numbers with SQL aggregates. Health check `GET /healthz` (also checks DB). Daily `pg_dump` backup and a tested restore.

## Scripts (root `package.json`)
`dev` (api + web), `build`, `start`, `db:generate`, `db:migrate`, `db:seed`, `job:expire-quotations`, `lint`, `typecheck`, `test`, `check` (lint + typecheck + test).

## Hosting
Any VPS with Node 22, PostgreSQL 16, nginx and cron. nginx serves the built `apps/web/dist` and proxies `/api` to Node (systemd or pm2). Keep config in env (12-factor). Optional `docker-compose.yml` for local Postgres.
