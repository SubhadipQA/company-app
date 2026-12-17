import { Money } from '../money.js';

import {
  LineCalculator,
  type CalculatedLine,
  type TaxContext,
  type TaxLineInput,
} from './lineCalculator.js';

export interface TaxSummaryGroup {
  hsnSac: string;
  gstRate: string;
  taxableAmount: string;
  cgst: string;
  sgst: string;
  igst: string;
}

export interface DocumentTaxInput extends TaxContext {
  lines: TaxLineInput[];
}

export interface CalculatedDocument {
  lines: CalculatedLine[];
  subtotal: string;
  cgstTotal: string;
  sgstTotal: string;
  igstTotal: string;
  beforeRound: string;
  roundOff: string;
  grandTotal: string;
  taxSummary: TaxSummaryGroup[];
}

interface SummaryAccumulator {
  taxableAmount: Money;
  cgst: Money;
  sgst: Money;
  igst: Money;
}

export class DocumentCalculator {
  static calculate(input: DocumentTaxInput): CalculatedDocument {
    const lines = input.lines.map((line) => LineCalculator.calculate(line, input));

    let subtotal = Money.ZERO;
    let cgstTotal = Money.ZERO;
    let sgstTotal = Money.ZERO;
    let igstTotal = Money.ZERO;
    const groups = new Map<string, SummaryAccumulator>();

    for (const line of lines) {
      subtotal = subtotal.plus(line.taxableAmount);
      cgstTotal = cgstTotal.plus(line.cgst);
      sgstTotal = sgstTotal.plus(line.sgst);
      igstTotal = igstTotal.plus(line.igst);

      const key = `${line.hsnSac}|${line.gstRate}`;
      const existing = groups.get(key);
      if (existing) {
        existing.taxableAmount = existing.taxableAmount.plus(line.taxableAmount);
        existing.cgst = existing.cgst.plus(line.cgst);
        existing.sgst = existing.sgst.plus(line.sgst);
        existing.igst = existing.igst.plus(line.igst);
      } else {
        groups.set(key, {
          taxableAmount: Money.from(line.taxableAmount),
          cgst: Money.from(line.cgst),
          sgst: Money.from(line.sgst),
          igst: Money.from(line.igst),
        });
      }
    }

    const beforeRound = subtotal.plus(cgstTotal).plus(sgstTotal).plus(igstTotal);
    const grandTotal = beforeRound.round(0);
    const roundOff = grandTotal.minus(beforeRound);

    const taxSummary: TaxSummaryGroup[] = [];
    for (const [key, group] of groups) {
      const separator = key.lastIndexOf('|');
      taxSummary.push({
        hsnSac: key.slice(0, separator),
        gstRate: key.slice(separator + 1),
        taxableAmount: group.taxableAmount.toString(),
        cgst: group.cgst.toString(),
        sgst: group.sgst.toString(),
        igst: group.igst.toString(),
      });
    }

    return {
      lines,
      subtotal: subtotal.toString(),
      cgstTotal: cgstTotal.toString(),
      sgstTotal: sgstTotal.toString(),
      igstTotal: igstTotal.toString(),
      beforeRound: beforeRound.toString(),
      roundOff: roundOff.toString(),
      grandTotal: grandTotal.toString(),
      taxSummary,
    };
  }
}
