import { eq, type SQL } from 'drizzle-orm';

import { customers } from '../../db/schema/customers.js';
import type { CurrentUser } from '../../support/authContext.js';

export function visibleTo(user: CurrentUser): SQL | undefined {
  if (user.role === 'salesperson') {
    return eq(customers.ownerId, user.id);
  }
  return undefined;
}
