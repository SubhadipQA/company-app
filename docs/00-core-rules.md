# Core rules (every task reads this)

## Product
Internal app for one small private limited company in India. Phase 1: login/users/roles, company settings, leads and customers (manual leads, no pipeline), products and services, quotations (approval, revisions, win/loss with reasons), sales orders, invoices (advance/regular/final) and credit notes with Indian GST, payments (partial allowed), dashboard, PDF and Excel downloads, email sending, audit log.

## Out of scope: do not build
Sales pipeline/Kanban, discounts (but do not block them in the data model), multi-currency (rupees only), e-invoicing IRN/QR (nullable columns only), TDS, full accounting ledger, customer portal, POS, marketing, recruitment, appraisals, file attachments, public/third-party API or API keys, forgot-password by email.
**Phase 2 (later, not now):** HR in this order: employees, leave, attendance. Keep code modular (`apps/api/src/modules/<module>`) so HR can be added without touching Phase 1 modules.

## Money, numbers, dates
- Database: money `numeric(14,2)`, GST rate `numeric(5,2)`, quantity `numeric(12,3)`.
- **Never use JS `number` for money or quantity.** Use `Money` (wraps `decimal.js`, round half up) from `packages/shared`. Drizzle returns `numeric` as string: keep it a string until it enters `Money`. API JSON carries money and quantities as strings (`"1234.50"`), validated by `moneyStr` / `qtyStr` Zod schemas.
- Timestamps (`created_at`, `sent_at`, ...) are `timestamptz`, stored in UTC.
- **Business dates** (`issue_date`, `due_date`, `valid_until`, `paid_on`) are `date` columns holding IST calendar dates. "Today" always comes from `today()` in `packages/shared/dates.ts`, computed in Asia/Kolkata. Never use `new Date()` for business logic.
- Display: dates DD/MM/YYYY, money with rupee sign and Indian grouping (12,34,567.50). Use `Format.inr()`, `Format.date()`, `Format.qty()`.
- Every table has `id` (integer identity), `created_at`, `updated_at`, and `created_by_id` where relevant. Columns are snake_case in the DB, camelCase in TypeScript.
- Soft delete (`deleted_at`) on customers, products and draft documents. Never hard delete issued documents.

## Architecture rules
- **Layers:** route (parse with Zod, authorize, call service, shape response) -> service (business rules, transactions) -> Drizzle queries. React components render and call the API; they hold no business rules except the shared calculators for live totals.
- Any write touching more than one row runs in one `withTx()` transaction, **including the audit log write** (`audit.record(tx, ...)` requires the tx argument).
- Status changes are explicit service functions (`submit()`, `approve()`, ...), never a raw field update. An invalid transition throws `BusinessRuleError` with a clear message (HTTP 422).
- Authorize on the server with `authorize()` and `visibleTo()` scopes (`ref/permissions.md`). Hiding a button is not enough. Out-of-scope records behave as "not found" (404).
- **Snapshot rule:** when an invoice is issued, copy seller details (company settings) and buyer details (customer) into JSON columns. Issued documents never change when settings or customers are edited. Document lines store their own copy of product values.
- Invoiced and creditable totals are computed with SQL sums inside the locked transaction, never stored as counters (D11).

## Definition of done (every feature)
- Works for allowed roles and is blocked for others, verified by a test.
- Inputs validated on the server with Zod.
- Multi-row writes in a transaction that includes the audit entry.
- Loading, empty and error states exist in the UI and follow `ref/design-system.md`.
- No JS number money.
- Vitest tests added and passing; `pnpm check` (eslint, prettier, `tsc --noEmit`, tests) clean.
- Assumptions recorded in `DECISIONS.md`.
