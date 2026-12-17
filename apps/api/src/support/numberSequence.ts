import { sql } from 'drizzle-orm';

import type { NumberSequenceKey } from '@company/shared';

import type { Tx } from '../db/withTx.js';

export async function next(
  tx: Tx,
  key: NumberSequenceKey,
  financialYear: string,
): Promise<number> {
  const result = await tx.execute<{ last_value: number }>(sql`
    INSERT INTO number_sequences (key, financial_year, last_value)
    VALUES (${key}, ${financialYear}, 1)
    ON CONFLICT (key, financial_year)
    DO UPDATE SET last_value = number_sequences.last_value + 1
    RETURNING last_value
  `);
  const value = result.rows[0]?.last_value;
  if (value === undefined) throw new Error('Failed to allocate document number');
  return value;
}
