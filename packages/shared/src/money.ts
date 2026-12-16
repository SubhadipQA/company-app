import { Decimal } from 'decimal.js';

const MoneyDecimal = Decimal.clone({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = string | Money | Decimal;

export class Money {
  private readonly value: Decimal;

  private constructor(value: Decimal) {
    this.value = value;
  }

  static readonly ZERO = new Money(new MoneyDecimal(0));

  static from(input: MoneyInput): Money {
    if (input instanceof Money) return input;
    if (input instanceof Decimal) return new Money(new MoneyDecimal(input.toString()));
    return new Money(new MoneyDecimal(input));
  }

  static fromMinorUnits(minorUnits: string): Money {
    return new Money(new MoneyDecimal(minorUnits).div(100));
  }

  plus(other: MoneyInput): Money {
    return new Money(this.value.plus(this.toDecimal(other)));
  }

  minus(other: MoneyInput): Money {
    return new Money(this.value.minus(this.toDecimal(other)));
  }

  times(other: string | Money | Decimal): Money {
    const factor =
      other instanceof Money ? other.value : new MoneyDecimal(other.toString());
    return new Money(this.value.times(factor));
  }

  dividedBy(other: string | Money | Decimal): Money {
    const divisor =
      other instanceof Money ? other.value : new MoneyDecimal(other.toString());
    return new Money(this.value.dividedBy(divisor));
  }

  negated(): Money {
    return new Money(this.value.negated());
  }

  abs(): Money {
    return new Money(this.value.abs());
  }

  round(decimalPlaces = 2): Money {
    return new Money(this.value.toDecimalPlaces(decimalPlaces, Decimal.ROUND_HALF_UP));
  }

  equals(other: MoneyInput): boolean {
    return this.value.equals(this.toDecimal(other));
  }

  greaterThan(other: MoneyInput): boolean {
    return this.value.greaterThan(this.toDecimal(other));
  }

  greaterThanOrEqualTo(other: MoneyInput): boolean {
    return this.value.greaterThanOrEqualTo(this.toDecimal(other));
  }

  lessThan(other: MoneyInput): boolean {
    return this.value.lessThan(this.toDecimal(other));
  }

  lessThanOrEqualTo(other: MoneyInput): boolean {
    return this.value.lessThanOrEqualTo(this.toDecimal(other));
  }

  isZero(): boolean {
    return this.value.isZero();
  }

  isNegative(): boolean {
    return this.value.isNegative();
  }

  toFixed(decimalPlaces = 2): string {
    return this.value.toFixed(decimalPlaces, Decimal.ROUND_HALF_UP);
  }

  toString(): string {
    return this.toFixed(2);
  }

  toJSON(): string {
    return this.toString();
  }

  private toDecimal(input: MoneyInput): Decimal {
    if (input instanceof Money) return input.value;
    if (input instanceof Decimal) return new MoneyDecimal(input.toString());
    return new MoneyDecimal(input);
  }
}
