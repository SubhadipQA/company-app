import { sql } from 'drizzle-orm';

import type { Tx } from '../db/withTx.js';
import { session } from '../db/schema/session.js';

export async function deleteUserSessions(tx: Tx, userId: number): Promise<void> {
  await tx.delete(session).where(sql`(${session.sess}->>'userId')::int = ${userId}`);
}
