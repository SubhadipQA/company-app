import ExcelJS from 'exceljs';

import type { CustomerRow } from './queries.js';

export async function buildCustomersWorkbook(rows: CustomerRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Customers and leads');

  sheet.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'Kind', key: 'kind', width: 12 },
    { header: 'Lead status', key: 'leadStatus', width: 14 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Company', key: 'companyName', width: 28 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Phone', key: 'phone', width: 18 },
    { header: 'GSTIN', key: 'gstin', width: 18 },
    { header: 'PAN', key: 'pan', width: 14 },
    { header: 'Billing address 1', key: 'billingAddressLine1', width: 30 },
    { header: 'Billing address 2', key: 'billingAddressLine2', width: 24 },
    { header: 'City', key: 'billingCity', width: 18 },
    { header: 'State code', key: 'billingStateCode', width: 12 },
    { header: 'Pincode', key: 'billingPincode', width: 12 },
    { header: 'Source', key: 'source', width: 18 },
    { header: 'Owner', key: 'ownerName', width: 24 },
    { header: 'Notes', key: 'notes', width: 40 },
    { header: 'Converted at', key: 'convertedAt', width: 20 },
    { header: 'Created at', key: 'createdAt', width: 20 },
    { header: 'Updated at', key: 'updatedAt', width: 20 },
  ];

  for (const row of rows) {
    sheet.addRow({
      id: row.id,
      kind: row.kind,
      leadStatus: row.leadStatus,
      name: row.name,
      companyName: row.companyName,
      email: row.email,
      phone: row.phone,
      gstin: row.gstin ?? '',
      pan: row.pan ?? '',
      billingAddressLine1: row.billingAddressLine1,
      billingAddressLine2: row.billingAddressLine2,
      billingCity: row.billingCity,
      billingStateCode: row.billingStateCode ?? '',
      billingPincode: row.billingPincode,
      source: row.source,
      ownerName: row.ownerName ?? '',
      notes: row.notes,
      convertedAt: row.convertedAt ?? '',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  sheet.getRow(1).font = { bold: true };
  sheet.getColumn('convertedAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.getColumn('createdAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.getColumn('updatedAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.autoFilter = { from: 'A1', to: 'T1' };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
