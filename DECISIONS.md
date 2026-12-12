# DECISIONS

Format: `ID | date | decision | reason`. Add every answered question and assumption here.

| ID | Date | Decision | Reason |
|---|---|---|---|
| D1 | 2026-12-12 | Stack is TypeScript end to end: Node 22 LTS, Express 5, React + Vite, PostgreSQL 16, Drizzle ORM, Zod, pnpm workspaces. Supersedes the earlier Laravel/Filament pack | One language for API and UI; Zod schemas and tax calculators shared by both |
| D2 | 2026-12-12 | PostgreSQL, not MySQL. We do not support both | Exact `numeric` money, atomic `INSERT ... ON CONFLICT ... RETURNING` for number sequences, partial unique indexes, triggers for append-only tables |
| D3 | 2026-12-12 | Internal JSON REST API under `/api`, consumed only by our SPA, same origin. No public or third-party API, no API keys | Needed to separate React from Express; still no integrations in Phase 1 |
| D4 | 2026-12-12 | `packages/shared` holds Zod schemas, money, tax calculators, formatters and the permission matrix. Web and API both import it | Screen totals and server totals can never drift apart |
| D5 | 2026-12-12 | Roles are a `users.role` enum. Matrix lives in `packages/shared/permissions.ts`; server enforces with `authorize()` and `visibleTo()` scopes. No RBAC library | Four fixed roles; one source of truth |
| D6 | 2026-12-12 | Server-side sessions stored in PostgreSQL (express-session + connect-pg-simple), httpOnly cookie. No JWT | Easy revocation, simpler and safer for a same-origin internal app |
| D7 | 2026-12-12 | PDF with pdfmake (pure JS, no headless browser). Excel with exceljs. Email with nodemailer | Runs on a cheap VPS; no Chromium to maintain |
| D8 | 2026-12-12 | UI built from shadcn/ui (Radix + Tailwind), TanStack Query/Table, React Hook Form + Zod. No admin framework | Full control over money-heavy forms |
| D9 | 2026-12-12 | Money is `decimal.js` behind `Money`, sent over the API as strings. Never JS `number` | Avoids float errors in tax maths |
| D10 | 2026-12-12 | Business rules and numbers are unchanged from the original Phase 1 spec, except gaps resolved in `docs/ref/open-questions.md` (marked proposed until confirmed) | Only technology changed |
| D11 | 2026-12-12 | Invoiced and creditable quantities/values are computed with SQL sums inside the locked transaction, not stored as counters | Counters drift when drafts are deleted or invoices cancelled |
