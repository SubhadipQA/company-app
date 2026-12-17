import { eq } from 'drizzle-orm';

import {
  type CreateOutcomeReasonInput,
  type UpdateOutcomeReasonInput,
} from '@company/shared';

import { outcomeReasons, type OutcomeReason } from '../../db/schema/quotations.js';
import { withTx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import { NotFoundError } from '../../support/errors.js';
import { toOutcomeReasonDto, type OutcomeReasonDto } from './queries.js';

function snapshot(row: OutcomeReason) {
  return {
    type: row.type,
    label: row.label,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

export async function createOutcomeReason(
  actorId: number,
  input: CreateOutcomeReasonInput,
  ipAddress: string,
): Promise<OutcomeReasonDto> {
  return withTx(async (tx) => {
    const [created] = await tx
      .insert(outcomeReasons)
      .values({
        type: input.type,
        label: input.label,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      })
      .returning();
    if (!created) throw new Error('Failed to create outcome reason');

    await record(tx, {
      userId: actorId,
      action: 'OUTCOME_REASON_CREATED',
      entityType: 'outcome_reason',
      entityId: created.id,
      after: snapshot(created),
      ipAddress,
    });
    return toOutcomeReasonDto(created);
  });
}

export async function updateOutcomeReason(
  actorId: number,
  id: number,
  input: UpdateOutcomeReasonInput,
  ipAddress: string,
): Promise<OutcomeReasonDto> {
  return withTx(async (tx) => {
    const [current] = await tx
      .select()
      .from(outcomeReasons)
      .where(eq(outcomeReasons.id, id))
      .for('update')
      .limit(1);
    if (!current) throw new NotFoundError('Outcome reason not found');

    const updates: Partial<typeof outcomeReasons.$inferInsert> = { updatedAt: new Date() };
    if (input.label !== undefined) updates.label = input.label;
    if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const [updated] = await tx
      .update(outcomeReasons)
      .set(updates)
      .where(eq(outcomeReasons.id, id))
      .returning();
    if (!updated) throw new Error('Failed to update outcome reason');

    await record(tx, {
      userId: actorId,
      action: 'OUTCOME_REASON_UPDATED',
      entityType: 'outcome_reason',
      entityId: id,
      before: snapshot(current),
      after: snapshot(updated),
      ipAddress,
    });
    return toOutcomeReasonDto(updated);
  });
}
