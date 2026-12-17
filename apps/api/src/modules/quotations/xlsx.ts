import { Money } from '@company/shared';
import ExcelJS from 'exceljs';

import type { QuotationDto } from './queries.js';

function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export async function buildQuotationsWorkbook(rows: QuotationDto[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Quotations');

  sheet.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'Quotation number', key: 'quotationNumber', width: 20 },
    { header: 'Revision', key: 'revision', width: 10 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Customer', key: 'customerName', width: 28 },
    { header: 'Owner', key: 'ownerName', width: 22 },
    { header: 'Issue date', key: 'issueDate', width: 14 },
    { header: 'Valid until', key: 'validUntil', width: 14 },
    { header: 'Place of supply', key: 'placeOfSupply', width: 22 },
    { header: 'Subtotal', key: 'subtotal', width: 16 },
    { header: 'CGST', key: 'cgstTotal', width: 14 },
    { header: 'SGST', key: 'sgstTotal', width: 14 },
    { header: 'IGST', key: 'igstTotal', width: 14 },
    { header: 'Round off', key: 'roundOff', width: 12 },
    { header: 'Grand total', key: 'grandTotal', width: 16 },
    { header: 'Outcome reason', key: 'outcomeReasonLabel', width: 24 },
    { header: 'Outcome note', key: 'outcomeNote', width: 30 },
    { header: 'Competitor', key: 'competitorName', width: 22 },
    { header: 'Outcome value', key: 'outcomeValue', width: 16 },
    { header: 'Sent at', key: 'sentAt', width: 20 },
    { header: 'Closed at', key: 'closedAt', width: 20 },
    { header: 'Created at', key: 'createdAt', width: 20 },
  ];

  for (const row of rows) {
    sheet.addRow({
      id: row.id,
      quotationNumber: row.quotationNumber,
      revision: row.revision,
      status: row.status,
      customerName: row.customerName ?? '',
      ownerName: row.ownerName ?? '',
      issueDate: dateOnly(row.issueDate),
      validUntil: dateOnly(row.validUntil),
      placeOfSupply: row.placeOfSupplyStateName ?? row.placeOfSupplyStateCode ?? '',
      subtotal: Number(Money.from(row.subtotal).toString()),
      cgstTotal: Number(Money.from(row.cgstTotal).toString()),
      sgstTotal: Number(Money.from(row.sgstTotal).toString()),
      igstTotal: Number(Money.from(row.igstTotal).toString()),
      roundOff: Number(Money.from(row.roundOff).toString()),
      grandTotal: Number(Money.from(row.grandTotal).toString()),
      outcomeReasonLabel: row.outcomeReasonLabel ?? '',
      outcomeNote: row.outcomeNote,
      competitorName: row.competitorName ?? '',
      outcomeValue:
        row.outcomeValue === null ? '' : Number(Money.from(row.outcomeValue).toString()),
      sentAt: row.sentAt ?? '',
      closedAt: row.closedAt ?? '',
      createdAt: row.createdAt,
    });
  }

  sheet.getRow(1).font = { bold: true };
  for (const key of [
    'subtotal',
    'cgstTotal',
    'sgstTotal',
    'igstTotal',
    'roundOff',
    'grandTotal',
    'outcomeValue',
  ]) {
    sheet.getColumn(key).numFmt = '#,##0.00';
  }
  sheet.getColumn('issueDate').numFmt = 'dd/mm/yyyy';
  sheet.getColumn('validUntil').numFmt = 'dd/mm/yyyy';
  sheet.getColumn('sentAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.getColumn('closedAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.getColumn('createdAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.autoFilter = { from: 'A1', to: 'V1' };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
