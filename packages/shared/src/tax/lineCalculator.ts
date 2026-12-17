import { Money } from '../money.js';

export interface TaxContext {
  gstRegistered: boolean;
  sellerStateCode: string | null;
  placeOfSupplyStateCode: string | null;
}

export interface TaxLineInput {
  quantity: string;
  unitPrice: string;
  gstRate: string | number;
  hsnSac?: string;
}

export interface CalculatedLine {
  hsnSac: string;
  gstRate: string;
  taxableAmount: string;
  cgst: string;
  sgst: string;
  igst: string;
  lineTotal: string;
}

function isIntraState(context: TaxContext): boolean {
  return (
    context.sellerStateCode !== null &&
    context.placeOfSupplyStateCode !== null &&
    context.sellerStateCode === context.placeOfSupplyStateCode
  );
}

export class LineCalculator {
  static calculate(line: TaxLineInput, context: TaxContext): CalculatedLine {
    const taxable = Money.from(line.quantity).times(line.unitPrice).round(2);
    const rate = Money.from(String(line.gstRate));
    let cgst = Money.ZERO;
    let sgst = Money.ZERO;
    let igst = Money.ZERO;

    if (context.gstRegistered) {
      if (isIntraState(context)) {
        cgst = taxable.times(rate).dividedBy('200').round(2);
        sgst = taxable.times(rate).dividedBy('200').round(2);
      } else {
        igst = taxable.times(rate).dividedBy('100').round(2);
      }
    }

    const lineTotal = taxable.plus(cgst).plus(sgst).plus(igst);

    return {
      hsnSac: line.hsnSac ?? '',
      gstRate: rate.toString(),
      taxableAmount: taxable.toString(),
      cgst: cgst.toString(),
      sgst: sgst.toString(),
      igst: igst.toString(),
      lineTotal: lineTotal.toString(),
    };
  }
}
