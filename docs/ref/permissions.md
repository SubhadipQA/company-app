# Roles and permissions

Four roles: **Admin**, **Sales Manager**, **Salesperson**, **Accountant**.

**Single source of truth:** `packages/shared/src/permissions.ts` exports the action list and `can(role, action)`. The API calls `authorize(user, action)` in every route and applies a per-module `visibleTo(user)` scope (returns a Drizzle `where` condition) in list endpoints, detail endpoints, exports, dashboard queries and PDF routes. The web app uses `can()` only to hide things.

"Own" = records where `owner_id` is the current user. For invoices, "own" = invoices whose sales order belongs to the user's quotation.

| Area | Admin | Sales Manager | Salesperson | Accountant |
|---|---|---|---|---|
| Leads and customers | All | All | Own only | View |
| Products | Create, edit | Create, edit | View | View |
| Quotations | All | All, plus approve/reject | Create and edit own | View |
| Sales orders | All | All | Own | View |
| Invoices and credit notes | All | View | View own | Create, edit, issue |
| Payments | All | View | No access | Record, void |
| Dashboard | All widgets | Sales and team widgets | Own data only | Finance widgets |
| Excel and PDF downloads | All | Sales data | Own data | Finance data |
| Send email | All | Quotations, invoices | Own quotations | Invoices |
| Users, company settings, audit log, outcome reasons | Yes | No | No | No |

## Rules
- The sidebar shows only pages the role may open. Opening a forbidden page route shows a 403 page; calling a forbidden API action returns 403.
- A record outside the user's scope returns 404 (not 403), so existence is not leaked.
- Hidden actions must not appear greyed out without explanation.
- Required test: a permission-matrix test that loops roles x actions against the real API (Supertest) and asserts allowed/forbidden, plus scope tests for every `visibleTo`.
