# M3: Quotations

**Read:** AGENTS.md, 00-core-rules, ref/gst-calculation, ref/numbering, ref/pdf-email-excel, ref/permissions, ref/api-conventions. Check ref/open-questions A4, A5, A14, G1.

## Data
- `quotations`: quotation_number (shared by revisions), revision (int, starts 1), root_quotation_id, customer_id, owner_id, status, issue_date, valid_until, place_of_supply_state_code, subtotal, cgst_total, sgst_total, igst_total, round_off, grand_total, terms, notes, submitted_at, approved_by_id, approved_at, rejection_comment, sent_at, closed_at, closed_by_id, outcome_reason_id, outcome_note, competitor_name (nullable), outcome_value. **Unique (quotation_number, revision).**
- `quotation_lines`: quotation_id, sort_order, product_id (nullable), description, hsn_sac, quantity, unit, unit_price, gst_rate, taxable_amount, cgst, sgst, igst, line_total.
- `outcome_reasons`: type (won, lost), label, sort_order, is_active. Admin edits; used reasons are deactivated, never deleted.
- Also here: `number_sequences` and `email_logs` (see refs).

## Statuses and transitions
Statuses: DRAFT, PENDING_APPROVAL, APPROVED, SENT, WON, LOST, EXPIRED, SUPERSEDED. Invalid transitions throw `BusinessRuleError`.

| From | To | Who | Conditions |
|---|---|---|---|
| (new) | DRAFT | Salesperson, Sales Manager, Admin | Customer chosen |
| DRAFT | PENDING_APPROVAL | Owner, Sales Manager, Admin | At least one line, customer, valid_until on or after issue_date, place of supply set |
| PENDING_APPROVAL | APPROVED | Sales Manager, Admin | None |
| PENDING_APPROVAL | DRAFT (rejected) | Sales Manager, Admin | Rejection comment required |
| APPROVED | SENT | Owner, Sales Manager, Admin | Email sent, or **Mark as sent** pressed |
| APPROVED or SENT | WON | Owner, Sales Manager, Admin | Outcome reason required |
| APPROVED or SENT | LOST | Owner, Sales Manager, Admin | Outcome reason required |
| APPROVED or SENT | EXPIRED | System | valid_until is before today (G1 default) |
| LOST | SENT (reopen) | Sales Manager, Admin | Outcome fields cleared, old values kept in audit log |
| APPROVED, SENT or EXPIRED | New revision | Owner, Sales Manager, Admin | Creates new DRAFT; old row becomes SUPERSEDED |

## Rules
- Only a DRAFT can be edited (`PATCH` returns 422 otherwise). A rejection comment shows at the top of the returned draft.
- Approval locks content. Final PDF and email are available only from APPROVED onward. A draft may be previewed as PDF with a diagonal DRAFT watermark.
- **Revision** copies the lines into a new row with revision + 1; the quotation_number stays the same. Only brand-new quotations advance the number sequence.
- **Win/loss:** closing requires an outcome reason of the matching type. Note optional. `competitor_name` optional and for LOST only. `outcome_value` defaults to grand total and is editable.
- A WON quotation shows **Create sales order** (exactly one order per won quotation; built in M4).
- Server recalculates all line and document totals on every save using the shared calculators; client totals are never trusted.
- Expiry job: `pnpm job:expire-quotations` (`apps/api/src/jobs/expireQuotations.ts`), run by system cron daily at 00:30 IST (`CRON_TZ=Asia/Kolkata`, `30 0 * * *`). It uses `today()` and audits each expiry.

**Default outcome reasons (seed, editable by Admin)**
- Lost: Price too high, Chose a competitor, No budget, No response, Requirements changed, Timing not right, Other
- Won: Best price, Product or service fit, Existing relationship, Fast response, Referral, Other

## API and UI
Routes (all apply `visibleTo(user)` and `authorize()`):

| Method and path | Purpose |
|---|---|
| GET, POST `/api/quotations` | List, create DRAFT |
| GET, PATCH `/api/quotations/:id` | Detail with lines, edit (DRAFT only) |
| POST `/api/quotations/:id/submit` | DRAFT to PENDING_APPROVAL |
| POST `/api/quotations/:id/approve`, `/reject` | Approve; reject with `comment` |
| POST `/api/quotations/:id/mark-sent` | APPROVED to SENT without email |
| POST `/api/quotations/:id/send-email` | Send PDF, log, move to SENT |
| POST `/api/quotations/:id/win`, `/lose` | Close with `reasonId`, note, competitor, `outcomeValue` |
| POST `/api/quotations/:id/reopen` | LOST to SENT |
| POST `/api/quotations/:id/revise` | New revision as DRAFT |
| GET `/api/quotations/:id/pdf?draft=1` | Final PDF, or watermarked draft preview |
| GET `/api/quotations/:id/email-logs`, `/history` | Send history, status timeline |
| GET `/api/quotations/export.xlsx` | Export with the same filters |
| POST `/api/quotations/calculate` | Optional: server-side totals for a set of lines (same shared calculator) |
- Editor: customer picker, place of supply, validity date, line grid (React Hook Form field array). Each line from the product picker or free text, with quantity, unit, price, GST rate. **Totals update live** via the shared calculator. Warn before leaving with unsaved changes (React Router `useBlocker`).
- Action bar: buttons depend on both status and role (`can()` + status).
- Status timeline from the audit log.
- Outcome dialog: reason dropdown filtered by type, note, competitor (Lost only).
- Send-email dialog and PDF preview (new tab).
- Outcome reasons admin page.

## Done when
- Every transition in the table works; invalid ones are rejected (tested).
- A rejected draft shows its comment. A revision creates Rev 2 with the same number. Closing without a reason is blocked.
- Required calculation test cases pass. The PDF matches on-screen totals. An email appears in `email_logs`.
- The expiry job expires APPROVED and SENT quotations past `valid_until` and nothing else (tested with a fixed `today()`).
