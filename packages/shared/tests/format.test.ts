import { describe, expect, it, vi } from 'vitest';

import { today } from '../src/dates.js';
import { Format } from '../src/format.js';
import { moneyStr, qtyStr } from '../src/schemas/common.js';

describe('Format', () => {
  it('formats INR with Indian grouping and rupee sign', () => {
    expect(Format.inr('1234567.5')).toBe('₹12,34,567.50');
    expect(Format.inr('100000')).toBe('₹1,00,000.00');
    expect(Format.inr('999')).toBe('₹999.00');
    expect(Format.inr('1000')).toBe('₹1,000.00');
    expect(Format.inr('-1234.5')).toBe('-₹1,234.50');
    expect(Format.inr('0')).toBe('₹0.00');
  });

  it('formats business dates as DD/MM/YYYY', () => {
    expect(Format.date('2026-12-16')).toBe('16/12/2026');
    expect(Format.date(new Date('2026-12-16T00:00:00+05:30'))).toBe('16/12/2026');
    expect(Format.date(new Date('2026-12-16T20:00:00Z'))).toBe('17/12/2026');
  });

  it('formats quantities with up to 3 decimals and Indian grouping', () => {
    expect(Format.qty('2.500')).toBe('2.5');
    expect(Format.qty('2.000')).toBe('2');
    expect(Format.qty('1000.000')).toBe('1,000');
    expect(Format.qty('0.125')).toBe('0.125');
  });
});

describe('today', () => {
  it('returns the IST calendar date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-31T20:00:00Z'));
    expect(today()).toBe('2027-01-01');
    vi.useRealTimers();
  });
});

describe('money and quantity schemas', () => {
  it('accepts decimal strings and canonicalises them', () => {
    expect(moneyStr.parse('1234.5')).toBe('1234.50');
    expect(moneyStr.parse('-0.05')).toBe('-0.05');
    expect(qtyStr.parse('2.5')).toBe('2.500');
    expect(qtyStr.parse('10')).toBe('10.000');
  });

  it('rejects JS numbers and too many decimals', () => {
    expect(moneyStr.safeParse(12.5).success).toBe(false);
    expect(moneyStr.safeParse('12.345').success).toBe(false);
    expect(moneyStr.safeParse('abc').success).toBe(false);
    expect(qtyStr.safeParse('1.2345').success).toBe(false);
    expect(qtyStr.safeParse(3).success).toBe(false);
  });
});
