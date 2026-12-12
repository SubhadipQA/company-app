# M2: Customers, leads and products

**Read:** AGENTS.md, 00-core-rules, ref/permissions, ref/api-conventions, ref/open-questions (A3, A13).

## Data
- `customers`: kind (lead, customer), lead_status (new, contacted, lost; used while kind is lead), name, company_name, email, phone, gstin (nullable), pan (nullable), billing_address_line1, billing_address_line2, billing_city, billing_state_code, billing_pincode, source, notes, owner_id, converted_at, deleted_at, created_by_id.
- `products`: name, type (goods, service), sku (nullable, unique where not null), hsn_sac, unit, unit_price numeric(14,2), gst_rate (0, 5, 12, 18 or 28), description, is_active, deleted_at.
- Units: nos, hrs, days, months, kg, litre, box, set, service.

## Rules
**Leads and customers**
- Created manually. `owner_id` defaults to the creator. Admin and Sales Manager can reassign.
- Lead statuses NEW, CONTACTED, LOST. **Convert to customer** sets kind = customer and `converted_at`. A lost lead can be reopened.
- Duplicate check: **warn, do not block**, when another record has the same email, phone or GSTIN (the API returns the matches so the UI can warn).
- A customer linked to any quotation cannot be deleted. Soft-deleted customers vanish from pickers but existing documents still show them.
- GSTIN validated as in M1.
- List: search (name, company, email, phone), filters (kind, lead status, owner, source), sorting, server pagination, Excel export.
- Detail page shows the customer's quotations, orders, invoices, payments and total outstanding balance.

**Products**
- Admin and Sales Manager manage the catalog; others view.
- `hsn_sac` required when `gst_registered` is true. `gst_rate` must be one of 0, 5, 12, 18, 28 (Zod enum in shared).
- Editing a product never changes existing documents (lines store their own copy).
- A product used in any document is deactivated, never deleted.

## Routes
| Method and path | Purpose |
|---|---|
| GET, POST `/api/customers` | List (search, filters, pagination), create |
| GET, PATCH, DELETE `/api/customers/:id` | Detail, edit, soft delete (blocked if linked to a quotation) |
| POST `/api/customers/:id/convert`, `/reopen`, `/reassign` | Lead to customer, reopen lost lead, change owner (Admin, Sales Manager) |
| GET `/api/customers/duplicates?email=&phone=&gstin=` | Duplicate warning matches |
| GET `/api/customers/export.xlsx` | Export with the same filters |
| GET, POST `/api/products`; GET, PATCH `/api/products/:id` | Catalog |
| POST `/api/products/:id/activate`, `/deactivate`; DELETE `/api/products/:id` | Deactivate; delete only if never used |
| GET `/api/products/export.xlsx` | Export |

All customer routes apply `visibleTo(user)`.

## Done when
- A Salesperson cannot see another salesperson's leads or customers, by list, by id (404) or by export (tested).
- Exports respect filters and role scope.
- Converting a lead works and is audited. Duplicate warning appears without blocking save.
- Product validation depends correctly on `gst_registered`.
