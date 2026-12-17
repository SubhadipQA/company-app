import ExcelJS from 'exceljs';

import type { AuditLogRow } from './queries.js';

export async function buildAuditLogWorkbook(rows: AuditLogRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Audit log');

  sheet.columns = [
    { header: 'ID', key: 'id', width: 10 },
    { header: 'Created at (UTC)', key: 'createdAt', width: 26 },
    { header: 'User', key: 'user', width: 24 },
    { header: 'Action', key: 'action', width: 24 },
    { header: 'Entity type', key: 'entityType', width: 20 },
    { header: 'Entity ID', key: 'entityId', width: 12 },
    { header: 'Before', key: 'before', width: 50 },
    { header: 'After', key: 'after', width: 50 },
    { header: 'IP address', key: 'ipAddress', width: 20 },
  ];

  for (const row of rows) {
    sheet.addRow({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      user: row.userName ?? (row.userId !== null ? String(row.userId) : ''),
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId ?? '',
      before: row.before === null ? '' : JSON.stringify(row.before),
      after: row.after === null ? '' : JSON.stringify(row.after),
      ipAddress: row.ipAddress ?? '',
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
