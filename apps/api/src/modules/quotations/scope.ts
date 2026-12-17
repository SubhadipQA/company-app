import { eq, type SQL } from 'drizzle-orm';

import { quotations } from '../../db/schema/quotations.js';
import type { CurrentUser } from '../../support/authContext.js';

export function visibleTo(user: CurrentUser): SQL | undefined {
  if (user.role === 'salesperson') {
    return eq(quotations.ownerId, user.id);
  }
  return undefined;
}
