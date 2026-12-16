import { z } from 'zod';

import { Money } from '../money.js';
import { Decimal } from 'decimal.js';

const QtyDecimal = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

const MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;
const QTY_PATTERN = /^-?\d+(\.\d{1,3})?$/;

export const moneyStr = z
  .string()
  .regex(MONEY_PATTERN, 'Must be a decimal string with up to 2 decimal places')
  .transform((value) => Money.from(value).toString());

export const qtyStr = z
  .string()
  .regex(QTY_PATTERN, 'Must be a decimal string with up to 3 decimal places')
  .transform((value) => new QtyDecimal(value).toFixed(3, Decimal.ROUND_HALF_UP));
