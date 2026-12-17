import ExcelJS from 'exceljs';
import { Money } from '@company/shared';

import type { ProductDto } from './queries.js';

export async function buildProductsWorkbook(rows: ProductDto[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products and services');

  sheet.columns = [
    { header: 'ID', key: 'id', width: 8 },
    { header: 'Name', key: 'name', width: 30 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'SKU', key: 'sku', width: 18 },
    { header: 'HSN/SAC', key: 'hsnSac', width: 14 },
    { header: 'Unit', key: 'unit', width: 12 },
    { header: 'Unit price', key: 'unitPrice', width: 16 },
    { header: 'GST rate (%)', key: 'gstRate', width: 14 },
    { header: 'Description', key: 'description', width: 40 },
    { header: 'Active', key: 'isActive', width: 10 },
    { header: 'Created at', key: 'createdAt', width: 20 },
    { header: 'Updated at', key: 'updatedAt', width: 20 },
  ];

  for (const row of rows) {
    sheet.addRow({
      id: row.id,
      name: row.name,
      type: row.type,
      sku: row.sku ?? '',
      hsnSac: row.hsnSac,
      unit: row.unit,
      unitPrice: Number(Money.from(row.unitPrice).toString()),
      gstRate: row.gstRate,
      description: row.description,
      isActive: row.isActive ? 'Yes' : 'No',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  sheet.getRow(1).font = { bold: true };
  sheet.getColumn('unitPrice').numFmt = '#,##0.00';
  sheet.getColumn('gstRate').numFmt = '0.00';
  sheet.getColumn('createdAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.getColumn('updatedAt').numFmt = 'dd/mm/yyyy hh:mm';
  sheet.autoFilter = { from: 'A1', to: 'L1' };

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
