# M1: Auth, users, roles, company settings, audit

**Read:** AGENTS.md, 00-core-rules, ref/permissions, ref/api-conventions.

## Data
- `users`: name, email (unique, lowercase), password_hash, role (admin, sales_manager, salesperson, accountant), is_active, must_change_password, last_login_at.
- `company_settings` (exactly one row): legal_name, trade_name, gst_registered (bool, default false), gstin (nullable), pan, address_line1, address_line2, city, state_code, pincode, email, phone, website, logo_path, bank_name, account_name, account_number, ifsc, upi_id, default_quotation_validity_days (15), default_invoice_due_days (15), quotation_terms, invoice_terms.
- `states` (seed): gst_state_code (2 digits), name. Seed the official GST state and union territory codes.
- `audit_logs` (append only): user_id, action, entity_type, entity_id, before (jsonb), after (jsonb), ip_address, created_at.
- `login_attempts`: email, ip_address, succeeded, created_at (for rate limiting and audit).
- `session` table created by connect-pg-simple.

## Rules
**Auth and users**
- Email + password login. No public sign-up. Only an Admin creates users.
- Password at least 10 characters, hashed with argon2id. New or reset user has `must_change_password = true` and must set a new password at first login (every other API route returns 403 `PASSWORD_CHANGE_REQUIRED` until then).
- Session 8 hours absolute, httpOnly, SameSite=Lax, Secure in production, stored in PostgreSQL. Regenerate the session id on login. Logout destroys it.
- Rate limit: 5 failed logins per 15 minutes per IP and email, counted from `login_attempts`. Use identical error text for unknown email and wrong password.
- First Admin is created by the seeder from env.
- Admins deactivate users, never delete; deactivating destroys that user's sessions. Deactivated users cannot log in; their records stay. The last active Admin cannot be deactivated or demoted.
- Forgot-password by email is NOT in Phase 1. An Admin resets passwords.

**Company settings**
- Only Admin edits. Exactly one row.
- When `gst_registered` is false: no GST fields on documents, invoices titled **Bill of Supply**, every tax rate treated as 0, GST columns hidden. When true, all new documents use GST. Issued documents never change (snapshot rule).
- GSTIN regex: `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$`, and its first two digits must equal the record's state code. Same rule for customers. Put the validator in `packages/shared`.

**Audit log**
- Written by `audit.record(tx, ...)` inside the same transaction as the change.
- Record: create, update, delete, every status change, approvals and rejections, outcome closing and reopening, document issue, payments and voids, credit notes, email sends, exports, logins and failed logins.
- Append only: no update or delete code path, no edit screens, and a PostgreSQL trigger that raises on UPDATE or DELETE of `audit_logs`.
- Admin viewer with filters (user, entity, action, date range) and Excel export. Each document page shows its own history. Dashboard "last 10 entries" is Admin only.

## API and UI
Routes:

| Method and path | Purpose | Who |
|---|---|---|
| POST `/api/auth/login`, `/api/auth/logout`, `/api/auth/change-password` | Session handling | Anyone / logged in |
| GET `/api/auth/me` | Current user and role | Logged in |
| GET, POST `/api/users`; GET, PATCH `/api/users/:id` | List, create, edit | Admin |
| POST `/api/users/:id/deactivate`, `/activate`, `/reset-password` | Account control (reset sets `must_change_password`) | Admin |
| GET, PATCH `/api/settings` | Company settings | GET: all roles (read-only fields); PATCH: Admin |
| POST `/api/settings/logo` | Logo upload (multipart, image only, size limit) | Admin |
| GET `/api/states` | GST state list | All roles |
| GET, POST `/api/outcome-reasons`; PATCH `/api/outcome-reasons/:id` | Reasons (shell now, used in M3) | Admin (GET: all) |
| GET `/api/audit-logs` (filters: user, entityType, entityId, action, from, to) | Viewer and per-document history | Admin; document history also visible with the document |
| GET `/api/audit-logs/export.xlsx` | Export | Admin |
Pages: login, forced change-password, users, company settings, outcome-reasons (shell only, filled in M3), audit log (Admin only). The sidebar shows only allowed pages.

## Done when
- Each of the four roles can log in and sees only its allowed menu items.
- Forbidden API actions return 403 (tested); the permission matrix test exists for what M1 covers.
- Settings save correctly, including the `gst_registered` toggle and GSTIN validation.
- Every change above appears in the audit log, and the trigger blocks tampering (tested). A deactivated user cannot log in and loses active sessions.
- Rate limiting blocks the sixth failed attempt (tested).
