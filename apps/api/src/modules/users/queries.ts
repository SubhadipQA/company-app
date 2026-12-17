import { and, asc, count, desc, eq, ilike, or, type SQL } from 'drizzle-orm';

import type { UserRole } from '@company/shared';

import { db } from '../../db/client.js';
import { users } from '../../db/schema/users.js';
import { publicUserColumns, type PublicUser } from '../../support/publicUser.js';
import { NotFoundError } from '../../support/errors.js';

export interface UserListFilters {
  page: number;
  pageSize: number;
  sort?: string | undefined;
  q?: string | undefined;
  role?: UserRole | undefined;
  isActive?: boolean | undefined;
}

function orderBy(sort: string | undefined) {
  const descending = sort?.startsWith('-') ?? false;
  const field = sort?.replace(/^-/, '') ?? 'name';
  const column =
    field === 'email'
      ? users.email
      : field === 'role'
        ? users.role
        : field === 'createdAt'
          ? users.createdAt
          : users.name;
  return descending ? desc(column) : asc(column);
}

export async function listUsers(filters: UserListFilters): Promise<{
  data: PublicUser[];
  total: number;
}> {
  const conditions: SQL[] = [];
  if (filters.q) {
    const term = `%${filters.q}%`;
    const search = or(ilike(users.name, term), ilike(users.email, term));
    if (search) conditions.push(search);
  }
  if (filters.role) conditions.push(eq(users.role, filters.role));
  if (filters.isActive !== undefined) conditions.push(eq(users.isActive, filters.isActive));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [data, totalRow] = await Promise.all([
    db
      .select(publicUserColumns)
      .from(users)
      .where(where)
      .orderBy(orderBy(filters.sort))
      .limit(filters.pageSize)
      .offset((filters.page - 1) * filters.pageSize),
    db.select({ value: count() }).from(users).where(where),
  ]);

  return { data, total: Number(totalRow[0]?.value ?? 0) };
}

export async function getPublicUser(id: number): Promise<PublicUser> {
  const [user] = await db
    .select(publicUserColumns)
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!user) throw new NotFoundError('User not found');
  return user;
}
