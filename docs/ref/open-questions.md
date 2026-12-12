# Assumptions and open questions

Confirm with the product owner at the start of the matching module. Until answered, use the proposed default and record it in `DECISIONS.md`.

| # | Item | Proposed default | Confirm by |
|---|---|---|---|
| A1 | Stack | Node + Express + React + PostgreSQL (decided, see D1, D2) | done |
| A2 | GST registration still in progress | Build all GST behind `gst_registered`. While false, issue Bills of Supply with no tax | M1 |
| A3 | Salesperson sees only own leads and customers | Own only | M2 |
| A4 | Sales Manager approves a quotation they created | Yes (small team) | M3 |
| A5 | Email provider | SMTP via env, provider decided later | M3 |
| A6 | Quotation validity and invoice due days | 15 days each, editable in settings | M1 |
| A7 | Tax treatment of advance invoices and the final invoice that settles them | As in m4. **Accountant must confirm before M4** | M4 |
| A8 | E-invoicing (IRN/QR) | Out of scope, nullable columns. Ask accountant if turnover requires it | M4 |
| A9 | TDS deducted by customers | Out of scope. Ask owner how to record | M5 |
| A10 | Refund after credit note on a paid invoice | Show **Refund due**; recording the refund is outside Phase 1 | M4 |
| A11 | App name, logo, invoice look | Placeholder "Company Admin" in one constant; logo uploaded in settings | M0 |
| A12 | Hosting | Undecided; keep 12-factor | M6 |
| A13 | Product units | nos, hrs, days, months, kg, litre, box, set, service | M2 |
| A14 | Tax rounding | Per line (see gst-calculation). Accountant to confirm vs per-rate-on-total | M3 |

## Gaps found in the original spec (decide before the module)
| # | Gap | Proposed default | Module |
|---|---|---|---|
| G1 | Only SENT quotations expire; an APPROVED but never-sent one stays open forever | Expire APPROVED and SENT when `valid_until` passes (m3 table already uses this) | M3 |
| G2 | A WON quotation cannot be reopened, even if its sales order is cancelled | Allow Admin to reopen a WON quotation only when its sales order is CANCELLED | M3/M4 |
| G3 | Sales Manager cannot create invoices (only Accountant and Admin) | Keep as specified; confirm it is intended | M4 |
| G4 | Original spec had a REST API for integrations | Internal API for our SPA only (D3) | M0 |
| G5 | "Salesperson: Payments no access" but invoice pages show amount paid | Show invoice totals and status; hide payment rows | M5 |
| G6 | Invoice status `cancelled` existed but no transition produced it | A credit note that credits the full invoice sets it CANCELLED automatically; only then is its taxable value released back to the sales order. Partial credit notes release nothing. No manual cancel of issued invoices. Drafts are soft-deleted | M4 |
| G7 | Soft-deleting a draft invoice must free the quantity it reserved | Invoiced totals are computed by SQL over non-deleted, non-cancelled invoices (D11) | M4 |
