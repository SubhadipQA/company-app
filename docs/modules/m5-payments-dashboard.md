# M5: Payments, dashboard, Excel everywhere

**Read:** AGENTS.md, 00-core-rules, ref/permissions, ref/pdf-email-excel, ref/api-conventions. Check A9, G5.

## Data
- `payments`: invoice_id, amount, paid_on (date), method (cash, bank_transfer, upi, cheque, card, other), reference, notes, recorded_by_id, voided_at, voided_by_id, void_reason.

## Payment rules
- Recorded by Accountant or Admin on ISSUED or PARTIALLY_PAID invoices only.
- Amount greater than 0 and not more than `balance_due`. `paid_on` not after `today()`.
- Saving a payment locks the invoice row, then updates `amount_paid` and the invoice status in the same transaction (with audit). Two simultaneous payments cannot overpay (tested).
- Payments cannot be edited. **Void** with a reason, then enter a new one. A voided payment stays visible but is excluded from all totals; voiding recomputes `amount_paid` and status.

## Dashboard
A date filter applies to every widget: This month (default), Last month, This quarter, This financial year, Custom (all in IST dates). Every widget respects role scope (`ref/permissions`) and has **Download Excel**. Use SQL aggregates, not loaded rows. One endpoint per widget group, e.g. `GET /api/dashboard/quotations?from=&to=`.

| Group | Widgets |
|---|---|
| Leads | New leads in period, leads by status, conversions in period |
| Quotations | Count by status, total value sent, **win rate** (won / (won + lost)), won value vs lost value, **top loss reasons** (bar chart), top win reasons, win rate per salesperson (Admin and Sales Manager) |
| Sales | Invoiced amount in period (excluding GST, net of credit notes), open orders and value still to invoice |
| Invoices | Total outstanding, overdue amount and count, payments received in period, ageing buckets (0-30, 31-60, 61-90, over 90 days) |
| Activity | Last 10 audit entries (Admin), recent documents (others) |

## Excel
Export on every list page and every dashboard widget (see `ref/pdf-email-excel`). Payments and credit notes lists are Admin/Accountant (Sales Manager views payments).

## Routes
| Method and path | Purpose |
|---|---|
| GET `/api/payments` | List (Admin, Accountant; Sales Manager view) |
| POST `/api/invoices/:id/payments` | Record a payment (Accountant, Admin) |
| GET `/api/payments/:id` | Detail |
| POST `/api/payments/:id/void` | Void with `reason` |
| GET `/api/payments/export.xlsx` | Export |
| GET `/api/dashboard/leads`, `/quotations`, `/sales`, `/invoices`, `/activity` | Widget data; query `preset` (this_month, last_month, this_quarter, this_fy, custom) with `from` and `to` |
| GET `/api/dashboard/<group>/export.xlsx` | Underlying rows for the widgets in that group |

Every dashboard route applies the role's scope and widget list from `ref/permissions`.

## Done when
- Partial and full payments move the invoice through the right statuses; voiding moves it back.
- A voided payment is excluded from totals. Concurrent payments cannot overpay.
- Widget numbers match the underlying lists. Win rate and loss-reason widgets are correct on test data.
- Role scoping holds on every widget and export (tested).
