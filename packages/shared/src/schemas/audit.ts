import { z } from 'zod';

import { paginationQuerySchema, dateStrSchema } from './pagination.js';

export const auditLogQuerySchema = paginationQuerySchema.extend({
  userId: z.coerce.number().int().positive().optional(),
  entityType: z.string().trim().max(50).optional(),
  entityId: z.coerce.number().int().positive().optional(),
  action: z.string().trim().max(60).optional(),
  from: dateStrSchema.optional(),
  to: dateStrSchema.optional(),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
