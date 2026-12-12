# Document numbering

Formats: `QTN/26-27/0001`, `SO/26-27/0001`, `INV/26-27/0001`, `CN/26-27/0001`.
Quotation revisions display as `QTN/26-27/0001 Rev 2` (number is shared, revision increments).

- Financial year runs 1 April to 31 March, calculated in IST, written YY-YY. Sequences restart at 0001 each financial year.
- Invoice numbers must be 16 characters or fewer (GST rule). The formats above are 14 characters at 4 digits and still fit up to 999,999 documents a year; pad to at least 4 digits.
- Table `number_sequences`: `key` (QTN, SO, INV, CN), `financial_year` (e.g. 26-27), `last_value`. Primary key (`key`, `financial_year`).
- Allocate inside the **same transaction** that creates or issues the document, with one atomic statement (the row stays locked until commit, so numbers are sequential and never reused):

```sql
INSERT INTO number_sequences (key, financial_year, last_value)
VALUES ($1, $2, 1)
ON CONFLICT (key, financial_year)
DO UPDATE SET last_value = number_sequences.last_value + 1
RETURNING last_value;
```
- Wrap it as `numberSequence.next(tx, key, financialYear)`. Never call it outside `withTx`.
- Add a unique index on each document number column (`quotations (quotation_number, revision)`, `invoices.invoice_number` where not null, etc.).
- Draft invoices have no number (`invoice_number` is null until issued).
- Required test: N parallel issue requests on separate DB connections (`Promise.all`) never produce a duplicate or a gap.
