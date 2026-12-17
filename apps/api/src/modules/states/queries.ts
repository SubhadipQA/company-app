import { eq } from 'drizzle-orm';

import { db } from '../../db/client.js';
import { states } from '../../db/schema/states.js';

export async function listStates() {
  return db
    .select({ gstStateCode: states.gstStateCode, name: states.name })
    .from(states)
    .orderBy(states.gstStateCode);
}

export async function stateExists(code: string): Promise<boolean> {
  const [row] = await db
    .select({ code: states.gstStateCode })
    .from(states)
    .where(eq(states.gstStateCode, code))
    .limit(1);
  return Boolean(row);
}
