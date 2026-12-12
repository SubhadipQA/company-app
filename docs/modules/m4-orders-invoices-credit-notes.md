# M4: Sales orders, invoices, credit notes

**Read:** AGENTS.md, 00-core-rules, ref/gst-calculation, ref/numbering, ref/pdf-email-excel, ref/api-conventions. **A7 must be confirmed by the accountant first.** Also A8, A10, G2, G3, G6, G7.

## Data
- `sales_orders`: order_number, quotation_id (unique), customer_id, owner_id, status (open, partially_invoiced, fully_invoiced, cancelled), place_of_supply_state_code, subtotal, tax totals, grand_total.
- `sales_order_lines`: same fields as quotation lines. No stored invoiced counters (D11).
- `invoices`: invoice_number (null while DRAFT), sales_order_id, customer_id, type (advance, regular, final), status (draft, issued, partially_paid, paid, cancelled), issue_date, due_date, place_of_supply_state_code, subtotal, cgst_total, sgst_total, igst_total, round_off, grand_total, amount_paid, credited_amount, balance_due, seller_snapshot (jsonb), buyer_snapshot (jsonb), document_title (tax_invoice, bill_of_supply), notes, terms, deleted_at, nullable e-invoicing placeholders: irn, ack_number, ack_date, qr_code.
- `invoice_lines`: invoice_id, sales_order_line_id, sort_order, description, hsn_sac, quantity, unit, unit_price, gst_rate, taxable_amount, cgst, sgst, igst, line_total.
- `credit_notes`: credit_note_number, invoice_id, reason, issue_date, subtotal, tax totals, round_off, grand_total, plus `credit_note_lines` (invoice line reference, same shape as invoice lines).
- Overdue is **computed, not stored**: status is issued or partially_paid and due_date is before `today()`.

## Sales orders
- Created only from a WON quotation. Lines copied as a snapshot; starts OPEN.
- Per line, "invoiced taxable value" = SQL sum of `invoice_lines.taxable_amount` over invoices that are not soft-deleted and not CANCELLED (drafts count, so two drafts cannot double-book). Status auto-updates in the same transaction: PARTIALLY_INVOICED once any such invoice exists, FULLY_INVOICED when nothing remains, back to OPEN if all are removed.
- Can be cancelled only when it has no non-cancelled, non-deleted invoices.
- Page shows total, invoiced so far, remaining, and its invoices.

## Invoices (created by Accountant or Admin from a sales order)
- **ADVANCE:** user enters a percentage or fixed taxable amount of the order. Spread across order lines in proportion to taxable value, keeping each line's HSN/SAC and GST rate. Description: "Advance against <order number>".
- **REGULAR:** user picks order lines and quantities to bill now.
- **FINAL:** pre-fills everything still unbilled. A line only partly billed through advances appears as "<description> (balance)", quantity 1, remaining taxable value as unit price. Issuing it can complete the order. (Confirm per A7.)
- **Over-invoicing is blocked on the server:** invoiced taxable value of a line can never exceed ordered taxable value. Lock the sales order row (`select ... for update`, Drizzle `.for('update')`) inside the transaction before summing.
- A DRAFT invoice is editable, has no number, and can be soft-deleted (this releases its reservation automatically, G7).
- **Issue** (one `withTx`): lock order, re-check over-invoicing, allocate invoice number (`numberSequence.next`), set issue_date to `today()`, set due_date (default issue_date + default_invoice_due_days, editable on the draft), write seller and buyer snapshots, status ISSUED, write audit.
- Issued invoices can never be edited or deleted: no service path, and a PostgreSQL trigger rejects UPDATE of money, line, snapshot and number columns on non-draft invoices (payment and credit fields are updated only through their own services). Corrections go through credit notes.
- `balance_due = grand_total - amount_paid - credited_amount`. Status moves automatically between ISSUED, PARTIALLY_PAID, PAID.
- `document_title` = TAX_INVOICE when `gst_registered`, otherwise BILL_OF_SUPPLY.

## Credit notes (Accountant or Admin, against an issued invoice)
- No draft stage: creating it issues it (one transaction, number from the `CN` sequence). Immutable.
- User picks invoice lines and quantity or taxable amount to credit; cannot exceed what is still creditable on that line (SQL sum over existing credit note lines, inside a lock on the invoice row). Tax split follows the invoice.
- Raises the invoice's `credited_amount` and recalculates status.
- If a credit note brings the credited taxable value to the full invoice, the invoice becomes CANCELLED automatically and its taxable value is released to the sales order (G6). Partial credit notes release nothing.
- If credit exceeds balance (e.g. already paid), `balance_due` goes negative and the invoice shows a **Refund due** badge. Recording the refund is outside Phase 1.

## API and UI
Routes per `ref/api-conventions`: `/api/sales-orders`, `/api/invoices` (+ `issue`, `pdf`, `send-email`), `/api/credit-notes`. Pages: order list/detail, invoice builder per type with live totals, credit note dialog, Refund due and Overdue badges.

## Routes
| Method and path | Purpose |
|---|---|
| POST `/api/sales-orders` (body `quotationId`) | Create from a WON quotation |
| GET `/api/sales-orders`, `/api/sales-orders/:id` | List, detail with invoiced and remaining per line |
| POST `/api/sales-orders/:id/cancel` | Only if no live invoices |
| GET `/api/sales-orders/:id/invoice-prefill?type=final` | Pre-filled lines for regular or final invoices |
| GET `/api/sales-orders/:id/pdf`, `/api/sales-orders/export.xlsx` | PDF, export |
| GET, POST `/api/invoices` | List, create DRAFT (`type`, lines or advance percentage/amount) |
| GET, PATCH, DELETE `/api/invoices/:id` | Detail, edit and soft delete (DRAFT only) |
| POST `/api/invoices/:id/issue` | Issue (one transaction) |
| GET `/api/invoices/:id/pdf`; POST `/api/invoices/:id/send-email`; GET `/api/invoices/:id/email-logs` | PDF and email |
| GET `/api/invoices/:id/creditable` | Remaining creditable amount per line |
| GET, POST `/api/credit-notes` | List, create and issue in one step |
| GET `/api/credit-notes/:id`, `/pdf`; POST `/api/credit-notes/:id/send-email` | Detail, PDF, email |
| GET `/api/invoices/export.xlsx`, `/api/credit-notes/export.xlsx` | Exports |

Roles follow `ref/permissions` (Accountant and Admin create and issue; others view in scope).

## Done when
- N simultaneous issue requests never produce duplicate or skipped invoice numbers (tested on separate connections).
- An issued invoice cannot be edited (service and DB trigger tested). Over-invoicing is rejected, including two concurrent drafts.
- Deleting a draft frees its quantity. A credit note correctly reduces `balance_due`; a full credit cancels the invoice and releases the order.
- Bill of Supply vs Tax Invoice title follows `gst_registered`. PDF works for order, invoice and credit note; email works for invoice and credit note (orders are not emailed).
