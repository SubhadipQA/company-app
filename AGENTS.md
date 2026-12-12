# AGENTS.md (read this first)

Internal business-management web app for a small Indian private limited company.
Phase 1 = sales-to-cash: leads -> quotations -> sales orders -> GST invoices -> payments, plus dashboard, PDF/Excel, email, audit log.

**Stack:** TypeScript (strict), Node 22 LTS, Express 5, React + Vite, PostgreSQL 16, Drizzle ORM, Zod, Vitest, pnpm workspaces (`apps/api`, `apps/web`, `packages/shared`). Internal JSON API for our own SPA only; no public API.

## Rules for any agent or developer
1. **Do NOT read all docs.** Read this file, `docs/00-core-rules.md`, and only the files your task needs (table below).
2. Build **one module at a time**, in order M0 -> M6. Finish the module's "Done when" checks before starting the next.
3. If anything is unclear, missing or contradictory, **stop and ask**. Never guess on money, tax, permissions or status changes. Use this format:
   - **QUESTION:** what you need to know
   - **WHY IT MATTERS:** what depends on it
   - **PROPOSED DEFAULT:** what you will do if no answer comes
4. Record every answered question or assumption in `DECISIONS.md` with the date.
5. Do not build anything listed as out of scope (see `docs/00-core-rules.md`).
6. Do not add major packages beyond `docs/01-stack-setup.md` without asking. Pin exact versions.
7. Never use JS `number` for money or quantities. Never put business rules in route handlers or React components.
8. Every request body, query and param is parsed with a Zod schema from `packages/shared`.
9. Conventional Commits. One git branch per module (e.g. `m3-quotations`); merge when its checks pass.
10. When a module is done: run `pnpm check` (lint, typecheck, tests), update `DECISIONS.md`, and summarize what was built and what is left.

## Which docs to read
Always: `AGENTS.md` + `docs/00-core-rules.md`. Then add:

| Task | Also read |
|---|---|
| M0 Project setup | 01-stack-setup, modules/m0-project-setup, ref/design-system, ref/api-conventions, ref/data-model |
| M1 Login, users, roles, settings, audit | modules/m1-auth-settings-audit, ref/permissions, ref/api-conventions, ref/data-model |
| M2 Customers, leads, products | modules/m2-customers-products, ref/permissions, ref/api-conventions, ref/data-model |
| M3 Quotations | modules/m3-quotations, ref/gst-calculation, ref/numbering, ref/pdf-email-excel, ref/permissions, ref/api-conventions, ref/data-model |
| M4 Sales orders, invoices, credit notes | modules/m4-orders-invoices-credit-notes, ref/gst-calculation, ref/numbering, ref/pdf-email-excel, ref/api-conventions, ref/data-model |
| M5 Payments, dashboard, exports | modules/m5-payments-dashboard, ref/permissions, ref/pdf-email-excel, ref/api-conventions, ref/data-model |
| M6 Hardening and handover | modules/m6-hardening, ref/permissions, ref/data-model |
| Anything visual | ref/design-system |
| Assumptions / open questions | ref/open-questions |
