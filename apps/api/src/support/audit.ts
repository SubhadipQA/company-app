import type { Request } from 'express';

import type { Tx } from '../db/withTx.js';
import { auditLogs } from '../db/schema/auditLogs.js';

export interface AuditEntry {
  userId: number | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
}

export async function record(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLogs).values({
    userId: entry.userId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId ?? null,
    before: entry.before ?? null,
    after: entry.after ?? null,
    ipAddress: entry.ipAddress ?? null,
  });
}

export function requestIp(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}
