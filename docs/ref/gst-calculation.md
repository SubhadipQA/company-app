# GST and totals calculation

Implement as pure TypeScript in `packages/shared/src/tax` with Vitest unit tests: `LineCalculator`, `DocumentCalculator`, `amountInWords`, `financialYear`. All maths uses `Money` / `decimal.js`. The web editor calls the same classes for live totals, and the API recalculates on save; **the server result is the authority** and the PDF uses the stored values.

## Per line
1. `taxable = quantity x unit_price`, rounded to 2 decimals (half up).
2. If `gst_registered` is false, all tax amounts are 0.
3. If seller state code == place-of-supply state code (intra-state): `cgst = taxable x rate / 200`, `sgst = taxable x rate / 200`, each rounded to 2 decimals; `igst = 0`.
4. Otherwise (inter-state): `igst = taxable x rate / 100` rounded to 2 decimals; `cgst = sgst = 0`.
5. `line_total = taxable + cgst + sgst + igst`.

## Per document
1. `subtotal`, `cgst_total`, `sgst_total`, `igst_total` = sums of the line values.
2. `before_round = subtotal + cgst_total + sgst_total + igst_total`.
3. `grand_total` = `before_round` rounded to the nearest whole rupee (half up).
4. `round_off = grand_total - before_round`.
5. Place of supply defaults to the customer's billing state and can be changed on drafts.
6. PDFs show a tax summary grouped by HSN/SAC and rate.

Per-line rounding is the default. Whether tax should instead be computed per rate on the invoice total is open question A14: confirm with the accountant before M3.

## Required test cases
| Case | Result |
|---|---|
| 2 x 10,000.00 at 18%, intra-state | taxable 20,000.00, CGST 1,800.00, SGST 1,800.00, total 23,600.00, round-off 0.00 |
| 2 x 10,000.00 at 18%, inter-state | taxable 20,000.00, IGST 3,600.00, total 23,600.00 |
| 3 x 333.33 at 18%, intra-state | taxable 999.99, CGST 90.00, SGST 90.00, sum 1,179.99, grand total 1,180.00, round-off +0.01 |
| gst_registered false | no tax fields, grand total = taxable sum rounded |
| Financial year of 31 Mar 2027 and 1 Apr 2027 | 26-27 and 27-28 |
| Rounding edge: x.5 paise and x.5 rupee boundaries | half up, never banker's rounding |

`amountInWords`: Indian system, e.g. "Rupees Twelve Thousand Three Hundred Forty Only".
