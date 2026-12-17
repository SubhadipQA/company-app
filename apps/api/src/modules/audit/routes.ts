import { Router } from 'express';
import type { z } from 'zod';

import { auditLogQuerySchema, type AuditLogQuery } from '@company/shared';

import { authorize } from '../../middleware/authorize.js';
import { getValidated, validate } from '../../middleware/validate.js';
import { allAuditLogs, listAuditLogs } from './queries.js';
import { buildAuditLogWorkbook } from './xlsx.js';

type AuditQuery = z.infer<typeof auditLogQuerySchema>;

export const auditRouter: Router = Router();

auditRouter.get(
  '/',
  authorize('audit.read'),
  validate({ query: auditLogQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as AuditQuery;
    const result = await listAuditLogs(query);
    res.status(200).json({
      data: result.data,
      meta: { page: query.page, pageSize: query.pageSize, total: result.total },
    });
  },
);

auditRouter.get(
  '/export.xlsx',
  authorize('audit.export'),
  validate({ query: auditLogQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as AuditLogQuery;
    const rows = await allAuditLogs(query);
    const buffer = await buildAuditLogWorkbook(rows);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', 'attachment; filename="audit-logs.xlsx"');
    res.status(200).send(buffer);
  },
);
