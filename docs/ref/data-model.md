# Data model overview

One-page map of every table and how they connect. Column details live in each module file; this page is for orientation and review. Conventions (types, soft delete, timestamps) are in `00-core-rules`.

```mermaid
erDiagram
  users ||--o{ customers : owns
  users ||--o{ quotations : owns
  customers ||--o{ quotations : receives
  quotations ||--o{ quotation_lines : has
  quotations ||--o| quotations : "root of revisions"
  outcome_reasons ||--o{ quotations : explains
  products |o--o{ quotation_lines : "copied from"
  quotations ||--o| sales_orders : "won becomes"
  sales_orders ||--o{ sales_order_lines : has
  sales_orders ||--o{ invoices : billed_by
  customers ||--o{ invoices : billed_to
  invoices ||--o{ invoice_lines : has
  sales_order_lines ||--o{ invoice_lines : "billed in"
  invoices ||--o{ payments : receives
  invoices ||--o{ credit_notes : corrected_by
  credit_notes ||--o{ credit_note_lines : has
  invoice_lines ||--o{ credit_note_lines : "credited in"
```

## Tables by module
| Module | Tables |
|---|---|
| M1 | `users`, `company_settings` (one row), `states` (seed), `audit_logs` (append only), `login_attempts`, `session` |
| M2 | `customers` (leads and customers), `products` |
| M3 | `quotations`, `quotation_lines`, `outcome_reasons`, `number_sequences`, `email_logs` |
| M4 | `sales_orders`, `sales_order_lines`, `invoices`, `invoice_lines`, `credit_notes`, `credit_note_lines` |
| M5 | `payments` |

## Key relationships and rules
- **Quotation to order:** exactly one sales order per WON quotation (`sales_orders.quotation_id` unique). Revisions share `quotation_number`; `root_quotation_id` links them; unique on (`quotation_number`, `revision`).
- **Order to invoices:** many invoices per order. Invoiced value per order line is a SQL sum over live invoice lines (not deleted, not CANCELLED); nothing is stored as a counter.
- **Invoice to credit notes:** many credit notes per invoice. Creditable value per invoice line is a SQL sum over credit note lines.
- **Invoice to payments:** many payments; voided payments stay but are excluded from sums.
- **Lines copy values.** Each line stores its own description, HSN/SAC, unit, price and GST rate. `product_id` and `sales_order_line_id` are references for traceability only.
- **Snapshots:** issued invoices carry `seller_snapshot` and `buyer_snapshot` (jsonb), so later edits to settings or customers never change them.
- **State codes** (`company_settings.state_code`, `customers.billing_state_code`, `place_of_supply_state_code`) refer to `states.gst_state_code`.
- **Polymorphic references** (no foreign key): `audit_logs.entity_type/entity_id` and `email_logs.entity_type/entity_id`.
- **Standalone:** `number_sequences` (primary key `key` + `financial_year`), `company_settings`.
- **Foreign keys:** every `*_id` column above has a real foreign key and an index, except the polymorphic pairs. Use `ON DELETE RESTRICT`; nothing cascades, because issued documents are never deleted.
- **Immutability:** `audit_logs` rejects UPDATE/DELETE via trigger; non-draft invoice money, line, snapshot and number columns reject UPDATE via trigger (M4).

## Document status flows
- Quotation: DRAFT, PENDING_APPROVAL, APPROVED, SENT, WON, LOST, EXPIRED, SUPERSEDED (table in M3).
- Sales order: OPEN, PARTIALLY_INVOICED, FULLY_INVOICED, CANCELLED.
- Invoice: DRAFT, ISSUED, PARTIALLY_PAID, PAID, CANCELLED (automatic on a full credit note). Overdue is computed, never stored.
