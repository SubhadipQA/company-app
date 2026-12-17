import { and, asc, count, desc, eq, gte, lte, type SQL } from 'drizzle-orm';

import type { AuditLogQuery } from '@company/shared';

import { db } from '../../db/client.js';
import { auditLogs } from '../../db/schema/auditLogs.js';
import { users } from '../../db/schema/users.js';

function startOfIstDay(date: string): Date {
  return new Date(`${date}T00:00:00+05:30`);
}

function endOfIstDay(date: string): Date {
  return new Date(`${date}T23:59:59.999+05:30`);
}

function buildWhere(query: AuditLogQuery): SQL | undefined {
  const conditions: SQL[] = [];
  if (query.userId !== undefined) conditions.push(eq(auditLogs.userId, query.userId));
  if (query.entityType) conditions.push(eq(auditLogs.entityType, query.entityType));
  if (query.entityId !== undefined) conditions.push(eq(auditLogs.entityId, query.entityId));
  if (query.action) conditions.push(eq(auditLogs.action, query.action));
  if (query.from) conditions.push(gte(auditLogs.createdAt, startOfIstDay(query.from)));
  if (query.to) conditions.push(lte(auditLogs.createdAt, endOfIstDay(query.to)));
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function orderBy(sort: string | undefined) {
  const descending = sort?.startsWith('-') ?? true;
  const field = sort?.replace(/^-/, '') ?? 'createdAt';
  const column = field === 'id' ? auditLogs.id : auditLogs.createdAt;
  return descending ? desc(column) : asc(column);
}

export interface AuditLogRow {
  id: number;
  userId: number | null;
  userName: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  createdAt: Date;
}

const rowColumns = {
  id: auditLogs.id,
  userId: auditLogs.userId,
  userName: users.name,
  action: auditLogs.action,
  entityType: auditLogs.entityType,
  entityId: auditLogs.entityId,
  before: auditLogs.before,
  after: auditLogs.after,
  ipAddress: auditLogs.ipAddress,
  createdAt: auditLogs.createdAt,
};

export async function listAuditLogs(
  query: AuditLogQuery,
): Promise<{ data: AuditLogRow[]; total: number }> {
  const where = buildWhere(query);

  const [data, totalRow] = await Promise.all([
    db
      .select(rowColumns)
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.userId))
      .where(where)
      .orderBy(orderBy(query.sort))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db.select({ value: count() }).from(auditLogs).where(where),
  ]);

  return { data, total: Number(totalRow[0]?.value ?? 0) };
}

export async function allAuditLogs(query: AuditLogQuery): Promise<AuditLogRow[]> {
  return db
    .select(rowColumns)
    .from(auditLogs)
    .leftJoin(users, eq(users.id, auditLogs.userId))
    .where(buildWhere(query))
    .orderBy(orderBy(query.sort));
}
