# API conventions (internal JSON API for our SPA)

Base path `/api`. Same origin as the web app. JSON only. Not a public API: no keys, no versioning.

## Contract
- Every route declares Zod schemas for `params`, `query` and `body` in `packages/shared/src/schemas/<module>.ts`. The `validate()` middleware parses them; the web app imports the same schemas for forms and typed API calls.
- Money and quantities are **strings** (`"1234.50"`, `"2.500"`). Dates are `"YYYY-MM-DD"` (business dates) or ISO 8601 UTC (timestamps).
- Resources are plural nouns: `GET /api/quotations`, `GET /api/quotations/:id`, `POST /api/quotations`, `PATCH /api/quotations/:id` (drafts only).
- State changes are action routes, one per service function: `POST /api/quotations/:id/submit`, `/approve`, `/reject`, `/mark-sent`, `/win`, `/lose`, `/reopen`, `/revise`. Never `PATCH status`.
- Downloads: `GET /api/quotations/:id/pdf`, `GET /api/customers/export.xlsx?<same filters as list>`.

## Lists
Query: `page` (default 1), `pageSize` (default 25, max 100), `sort` (`field` or `-field`), `q` (search), plus module filters.
Response: `{ "data": [...], "meta": { "page": 1, "pageSize": 25, "total": 130 } }`.
Every list applies `visibleTo(user)` before filters. Exports reuse the same query builder without pagination.

## Errors
Shape: `{ "error": { "code": "BUSINESS_RULE", "message": "Human readable", "details": {} } }`

| Status | Code | When |
|---|---|---|
| 400 | VALIDATION | Zod failure; `details` holds field errors |
| 401 | UNAUTHENTICATED | No or expired session |
| 403 | FORBIDDEN | Role may not perform the action |
| 404 | NOT_FOUND | Missing or out of the user's scope |
| 422 | BUSINESS_RULE | `BusinessRuleError` (invalid transition, over-invoicing, ...) |
| 429 | RATE_LIMITED | Login, PDF or email limit |
| 500 | INTERNAL | Unexpected; log with request id, never leak stack traces |

## Frontend calls
One `api.ts` wrapper (fetch, credentials same-origin, parses errors into the shape above). Data via TanStack Query; invalidate related queries after every action. Forms use React Hook Form with `zodResolver` and show server `details` against fields. Web hides menu items and buttons with `can(role, action)` from the shared package, as a convenience only.
