import { Decimal } from 'decimal.js';
import { format as formatDateFns } from 'date-fns';
import { TZDate } from '@date-fns/tz';

import { Money, type MoneyInput } from './money.js';

export const DISPLAY_TIMEZONE = 'Asia/Kolkata';

const QtyDecimal = Decimal.clone({
  precision: 40,
  rounding: Decimal.ROUND_HALF_UP,
});

function groupIndian(integerPart: string): string {
  const negative = integerPart.startsWith('-');
  const digits = negative ? integerPart.slice(1) : integerPart;
  if (digits.length <= 3) return `${negative ? '-' : ''}${digits}`;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const groups: string[] = [];
  for (let i = rest.length; i > 0; i -= 2) {
    groups.unshift(rest.slice(Math.max(0, i - 2), i));
  }
  const grouped = `${groups.join(',')},${lastThree}`;
  return negative ? `-${grouped}` : grouped;
}

export const Format = {
  inr(value: MoneyInput): string {
    const fixed = Money.from(value).toFixed(2);
    const negative = fixed.startsWith('-');
    const unsigned = negative ? fixed.slice(1) : fixed;
    const [integerPart = '0', fraction = '00'] = unsigned.split('.');
    const grouped = groupIndian(integerPart);
    return `${negative ? '-' : ''}₹${grouped}.${fraction}`;
  },

  date(value: string | Date): string {
    if (typeof value === 'string') {
      const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
      if (match) {
        return `${match[3]}/${match[2]}/${match[1]}`;
      }
      return formatDateFns(new TZDate(value, DISPLAY_TIMEZONE), 'dd/MM/yyyy');
    }
    return formatDateFns(new TZDate(value, DISPLAY_TIMEZONE), 'dd/MM/yyyy');
  },

  qty(value: string): string {
    const fixed = new QtyDecimal(value).toFixed(3, Decimal.ROUND_HALF_UP);
    const [integerPart = '0', fraction = '000'] = fixed.split('.');
    const trimmed = fraction.replace(/0+$/, '');
    const grouped = groupIndian(integerPart);
    return trimmed.length > 0 ? `${grouped}.${trimmed}` : grouped;
  },
};
