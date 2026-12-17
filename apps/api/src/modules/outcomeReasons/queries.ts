import { and, asc, eq, type SQL } from 'drizzle-orm';

import type { OutcomeReasonListQuery } from '@company/shared';

import { db } from '../../db/client.js';
import { outcomeReasons, type OutcomeReason } from '../../db/schema/quotations.js';
import { NotFoundError } from '../../support/errors.js';

export interface OutcomeReasonDto {
  id: number;
  type: 'won' | 'lost';
  label: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function toOutcomeReasonDto(row: OutcomeReason): OutcomeReasonDto {
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function buildWhere(filters: OutcomeReasonListQuery): SQL | undefined {
  const conditions: SQL[] = [];
  if (filters.type) conditions.push(eq(outcomeReasons.type, filters.type));
  if (!filters.includeInactive) conditions.push(eq(outcomeReasons.isActive, true));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

export async function listOutcomeReasons(
  filters: OutcomeReasonListQuery,
): Promise<OutcomeReasonDto[]> {
  const rows = await db
    .select()
    .from(outcomeReasons)
    .where(buildWhere(filters))
    .orderBy(asc(outcomeReasons.type), asc(outcomeReasons.sortOrder), asc(outcomeReasons.label));
  return rows.map(toOutcomeReasonDto);
}

export async function getOutcomeReason(id: number): Promise<OutcomeReasonDto> {
  const [row] = await db.select().from(outcomeReasons).where(eq(outcomeReasons.id, id)).limit(1);
  if (!row) throw new NotFoundError('Outcome reason not found');
  return toOutcomeReasonDto(row);
}
