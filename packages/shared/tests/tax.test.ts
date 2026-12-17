import { describe, expect, it } from 'vitest';

import {
  DocumentCalculator,
  LineCalculator,
  amountInWords,
  financialYear,
  formatDocumentNumber,
} from '../src/index.js';

describe('LineCalculator', () => {
  const intra = { gstRegistered: true, sellerStateCode: '27', placeOfSupplyStateCode: '27' };
  const inter = { gstRegistered: true, sellerStateCode: '27', placeOfSupplyStateCode: '29' };

  it('2 x 10,000.00 at 18%, intra-state', () => {
    const line = LineCalculator.calculate(
      { quantity: '2', unitPrice: '10000.00', gstRate: 18, hsnSac: '998314' },
      intra,
    );
    expect(line).toMatchObject({
      taxableAmount: '20000.00',
      cgst: '1800.00',
      sgst: '1800.00',
      igst: '0.00',
      lineTotal: '23600.00',
    });
  });

  it('2 x 10,000.00 at 18%, inter-state', () => {
    const line = LineCalculator.calculate(
      { quantity: '2', unitPrice: '10000.00', gstRate: 18 },
      inter,
    );
    expect(line).toMatchObject({
      taxableAmount: '20000.00',
      cgst: '0.00',
      sgst: '0.00',
      igst: '3600.00',
      lineTotal: '23600.00',
    });
  });

  it('3 x 333.33 at 18%, intra-state rounds each tax component half up', () => {
    const line = LineCalculator.calculate(
      { quantity: '3', unitPrice: '333.33', gstRate: 18 },
      intra,
    );
    expect(line).toMatchObject({
      taxableAmount: '999.99',
      cgst: '90.00',
      sgst: '90.00',
      igst: '0.00',
      lineTotal: '1179.99',
    });
  });

  it('has no tax when gst_registered is false', () => {
    const line = LineCalculator.calculate(
      { quantity: '2', unitPrice: '10000.00', gstRate: 18 },
      { gstRegistered: false, sellerStateCode: '27', placeOfSupplyStateCode: '27' },
    );
    expect(line).toMatchObject({
      taxableAmount: '20000.00',
      cgst: '0.00',
      sgst: '0.00',
      igst: '0.00',
      lineTotal: '20000.00',
    });
  });

  it('rounds x.5 paise boundaries half up, never banker rounding', () => {
    expect(
      LineCalculator.calculate(
        { quantity: '3', unitPrice: '3.335', gstRate: 0 },
        { gstRegistered: false, sellerStateCode: null, placeOfSupplyStateCode: null },
      ).taxableAmount,
    ).toBe('10.01');
  });
});

describe('DocumentCalculator', () => {
  const intra = { gstRegistered: true, sellerStateCode: '27', placeOfSupplyStateCode: '27' };

  it('computes the 3 x 333.33 case grand total and round off', () => {
    const doc = DocumentCalculator.calculate({
      ...intra,
      lines: [{ quantity: '3', unitPrice: '333.33', gstRate: 18, hsnSac: '998314' }],
    });
    expect(doc).toMatchObject({
      subtotal: '999.99',
      cgstTotal: '90.00',
      sgstTotal: '90.00',
      igstTotal: '0.00',
      beforeRound: '1179.99',
      roundOff: '0.01',
      grandTotal: '1180.00',
    });
  });

  it('rounds grand total half up at x.5 rupee boundaries', () => {
    const half = DocumentCalculator.calculate({
      gstRegistered: false,
      sellerStateCode: null,
      placeOfSupplyStateCode: null,
      lines: [{ quantity: '1', unitPrice: '100.50', gstRate: 0 }],
    });
    expect(half.grandTotal).toBe('101.00');
    expect(half.roundOff).toBe('0.50');

    const even = DocumentCalculator.calculate({
      gstRegistered: false,
      sellerStateCode: null,
      placeOfSupplyStateCode: null,
      lines: [{ quantity: '1', unitPrice: '101.50', gstRate: 0 }],
    });
    expect(even.grandTotal).toBe('102.00');
    expect(even.roundOff).toBe('0.50');
  });

  it('does not add tax when gst_registered is false', () => {
    const doc = DocumentCalculator.calculate({
      gstRegistered: false,
      sellerStateCode: '27',
      placeOfSupplyStateCode: '27',
      lines: [
        { quantity: '1', unitPrice: '100.10', gstRate: 18 },
        { quantity: '1', unitPrice: '200.20', gstRate: 18 },
      ],
    });
    expect(doc.subtotal).toBe('300.30');
    expect(doc.cgstTotal).toBe('0.00');
    expect(doc.sgstTotal).toBe('0.00');
    expect(doc.igstTotal).toBe('0.00');
    expect(doc.grandTotal).toBe('300.00');
    expect(doc.roundOff).toBe('-0.30');
  });

  it('groups the tax summary by HSN/SAC and rate', () => {
    const doc = DocumentCalculator.calculate({
      ...intra,
      lines: [
        { quantity: '1', unitPrice: '100.00', gstRate: 18, hsnSac: '998314' },
        { quantity: '2', unitPrice: '50.00', gstRate: 18, hsnSac: '998314' },
        { quantity: '1', unitPrice: '100.00', gstRate: 12, hsnSac: '8471' },
      ],
    });
    expect(doc.taxSummary).toEqual([
      {
        hsnSac: '998314',
        gstRate: '18.00',
        taxableAmount: '200.00',
        cgst: '18.00',
        sgst: '18.00',
        igst: '0.00',
      },
      {
        hsnSac: '8471',
        gstRate: '12.00',
        taxableAmount: '100.00',
        cgst: '6.00',
        sgst: '6.00',
        igst: '0.00',
      },
    ]);
  });
});

describe('amountInWords and financialYear', () => {
  it('writes amounts in the Indian system', () => {
    expect(amountInWords('12340')).toBe('Rupees Twelve Thousand Three Hundred Forty Only');
    expect(amountInWords('125000')).toBe('Rupees One Lakh Twenty Five Thousand Only');
    expect(amountInWords('12345678.50')).toBe(
      'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Fifty Paise Only',
    );
    expect(amountInWords('0')).toBe('Rupees Zero Only');
  });

  it('calculates the financial year on both sides of 1 April', () => {
    expect(financialYear('2027-03-31')).toBe('26-27');
    expect(financialYear('2027-04-01')).toBe('27-28');
    expect(financialYear('2026-04-01')).toBe('26-27');
  });

  it('formats document numbers with at least four digits', () => {
    expect(formatDocumentNumber('QTN', '26-27', 1)).toBe('QTN/26-27/0001');
    expect(formatDocumentNumber('INV', '26-27', 12345)).toBe('INV/26-27/12345');
  });
});
