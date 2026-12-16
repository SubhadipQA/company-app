import { describe, expect, it } from 'vitest';

import { Money } from '../src/money.js';

describe('Money', () => {
  it('rounds half up at two decimal places', () => {
    expect(Money.from('1.005').toString()).toBe('1.01');
    expect(Money.from('2.675').toString()).toBe('2.68');
    expect(Money.from('1.004').toString()).toBe('1.00');
    expect(Money.from('-1.005').toString()).toBe('-1.01');
    expect(Money.from('1.015').round().toString()).toBe('1.02');
  });

  it('round-trips decimal strings without using JS numbers', () => {
    const values = ['0.00', '1234.50', '-99.99', '9999999999.99', '0.10'];
    for (const value of values) {
      const money = Money.from(value);
      expect(money.toString()).toBe(value === '0.10' ? '0.10' : value);
      expect(money.toJSON()).toBe(money.toString());
      expect(Money.from(money).toString()).toBe(money.toString());
    }
  });

  it('adds and subtracts without floating point drift', () => {
    expect(Money.from('0.10').plus('0.20').toString()).toBe('0.30');
    expect(Money.from('1000.00').minus('0.01').toString()).toBe('999.99');
    expect(Money.from('10.00').plus(Money.from('5.55')).toString()).toBe('15.55');
  });

  it('multiplies and divides with half-up rounding at output', () => {
    expect(Money.from('1000.00').times('0.18').toString()).toBe('180.00');
    expect(Money.from('100.00').dividedBy('3').toString()).toBe('33.33');
    expect(Money.from('2.00').times('1.005').toString()).toBe('2.01');
  });

  it('compares and negates values', () => {
    expect(Money.from('10.00').equals('10')).toBe(true);
    expect(Money.from('10.00').greaterThan('9.99')).toBe(true);
    expect(Money.from('10.00').lessThanOrEqualTo('10.00')).toBe(true);
    expect(Money.from('10.00').lessThan('10.00')).toBe(false);
    expect(Money.from('10.00').negated().toString()).toBe('-10.00');
    expect(Money.ZERO.isZero()).toBe(true);
    expect(Money.from('1.00').isNegative()).toBe(false);
  });
});
