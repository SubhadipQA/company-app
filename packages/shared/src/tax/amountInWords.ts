import { Money, type MoneyInput } from '../money.js';

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
] as const;

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
] as const;

function smallNumber(value: number): string {
  if (value < 20) return ONES[value] ?? '';
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return `${TENS[tens]}${ones > 0 ? ` ${ONES[ones]}` : ''}`;
}

function threeDigits(value: number): string {
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (remainder > 0) parts.push(smallNumber(remainder));
  return parts.join(' ');
}

function indianNumber(value: bigint): string {
  if (value === 0n) return 'Zero';
  const parts: string[] = [];
  const crore = value / 10_000_000n;
  const lakh = (value % 10_000_000n) / 100_000n;
  const thousand = (value % 100_000n) / 1000n;
  const rest = Number(value % 1000n);

  if (crore > 0n) parts.push(`${indianNumber(crore)} Crore`);
  if (lakh > 0n) parts.push(`${smallNumber(Number(lakh))} Lakh`);
  if (thousand > 0n) parts.push(`${smallNumber(Number(thousand))} Thousand`);
  if (rest > 0) parts.push(threeDigits(rest));
  return parts.join(' ');
}

export function amountInWords(amount: MoneyInput): string {
  const money = Money.from(amount);
  const fixed = money.abs().toFixed(2);
  const negative = money.isNegative();
  const [rupeesPart = '0', paisePart = '00'] = fixed.split('.');
  const rupees = indianNumber(BigInt(rupeesPart));
  const paise = Number(paisePart);
  const body =
    paise > 0 ? `Rupees ${rupees} and ${smallNumber(paise)} Paise Only` : `Rupees ${rupees} Only`;
  return negative ? `Minus ${body}` : body;
}
