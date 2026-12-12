# PDF, email and Excel

## PDF (pdfmake, server side, A4)
- Documents: quotation, sales order, invoice, credit note. One builder per document in `apps/api/src/support/pdf/`, all reading stored values (never recalculating differently).
- Content: company logo and details, GSTIN when registered, customer and place of supply, line table, tax summary (by HSN/SAC and rate), grand total with Indian grouping, **amount in words**, bank details, terms, footer "This is a computer-generated document."
- Fonts: embed the Inter static TTF files from `assets/fonts` (the same family as the web app) and confirm the rupee glyph renders; fall back to Noto Sans if it does not.
- pdfmake takes data objects, not HTML, so there is no HTML injection; still never pass user text as raw markup.
- Draft preview carries a diagonal **DRAFT** watermark (pdfmake `watermark`).
- The PDF total must match the on-screen total.
- If pdfmake quality is not enough, ask before switching to a headless-browser renderer.

## Excel (exceljs)
- Every list has **Export to Excel**, respecting current search, filters and the user's role scope (`visibleTo`).
- Bold header row. Amount cells numeric (convert from string with Decimal, write as number) with format `#,##0.00`. Dates are real Excel dates.
- File name pattern: `customers-2026-12-10.xlsx`.
- Dashboard widgets export their underlying rows. Use streaming writers for large exports.

## Email (nodemailer)
- Emailable: quotation (from APPROVED), invoice (from ISSUED), credit note.
- Send dialog: editable To, CC, subject, body prefilled from a template. PDF attached automatically. Sender's email as Reply-To.
- SMTP from env so the provider can change without code changes (Mailtrap for dev, Brevo or Resend SMTP for production).
- Table `email_logs`: entity_type, entity_id, to_emails, cc_emails, subject, status (SENT, FAILED), error, sent_by_id, sent_at.
- Every attempt is logged. Failures show a clear message and a **Retry** button. Each document page shows its send history.
- Sending a quotation moves it to SENT. Sending is synchronous in Phase 1 (no queue); rate limit the endpoint.
