import ExcelJS from 'exceljs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import { createApp } from '../src/app.js';
import {
  adminAgent,
  createRoleAgent,
  withOrigin,
  type Agent,
  type RoleAgent,
} from './helpers/auth.js';

let app: Express;
let admin: Agent;
let manager: RoleAgent;
let salesperson: RoleAgent;
let accountant: RoleAgent;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
  manager = await createRoleAgent(app, admin, 'sales_manager', 'Product Manager');
  salesperson = await createRoleAgent(app, admin, 'salesperson', 'Product Sales');
  accountant = await createRoleAgent(app, admin, 'accountant', 'Product Accountant');
});

async function setGstRegistered(registered: boolean) {
  const response = await withOrigin(admin.patch('/api/settings')).send(
    registered
      ? { gstRegistered: true, gstin: '27AAPFU0939F1ZV', stateCode: '27' }
      : { gstRegistered: false, gstin: null, stateCode: null },
  );
  expect(response.status).toBe(200);
}

async function createProduct(agent: Agent, body: Record<string, unknown>) {
  return withOrigin(agent.post('/api/products')).send(body);
}

const baseProduct = {
  name: 'Consulting Hours',
  type: 'service',
  unit: 'hrs',
  unitPrice: '1500',
  gstRate: 18,
};

async function downloadWorkbook(agent: Agent, path: string) {
  const response = await agent
    .get(path)
    .buffer(true)
    .parse((res, callback) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
  const workbook = new ExcelJS.Workbook();
  if (response.status === 200) {
    await workbook.xlsx.load(response.body as unknown as ArrayBuffer);
  }
  return { response, workbook };
}

function namesFromWorkbook(workbook: ExcelJS.Workbook): string[] {
  const sheet = workbook.getWorksheet('Products and services');
  if (!sheet) return [];
  const names: string[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    names.push(String(row.getCell(2).value));
  });
  return names;
}

describe('product catalog rules', () => {
  it('validates product fields and gst rates', async () => {
    await setGstRegistered(false);

    const created = await createProduct(admin, baseProduct);
    expect(created.status).toBe(201);
    expect(created.body.data.unitPrice).toBe('1500.00');
    expect(created.body.data.gstRate).toBe(18);
    expect(created.body.data.hsnSac).toBe('');
    expect(created.body.data.isActive).toBe(true);

    const badRate = await createProduct(admin, { ...baseProduct, name: 'Bad Rate', gstRate: 7 });
    expect(badRate.status).toBe(400);
    expect(badRate.body.error.code).toBe('VALIDATION');

    const badUnit = await createProduct(admin, { ...baseProduct, name: 'Bad Unit', unit: 'tonne' });
    expect(badUnit.status).toBe(400);

    const badPrice = await createProduct(admin, {
      ...baseProduct,
      name: 'Bad Price',
      unitPrice: 'abc',
    });
    expect(badPrice.status).toBe(400);

    for (const gstRate of [0, 5, 12, 18, 28]) {
      const response = await createProduct(admin, {
        ...baseProduct,
        name: `Rate ${gstRate} Product`,
        gstRate,
      });
      expect(response.status).toBe(201);
      expect(response.body.data.gstRate).toBe(gstRate);
    }
  });

  it('requires HSN/SAC only when GST is registered', async () => {
    await setGstRegistered(true);

    const missingHsn = await createProduct(admin, {
      ...baseProduct,
      name: 'Missing HSN',
    });
    expect(missingHsn.status).toBe(422);
    expect(missingHsn.body.error.code).toBe('BUSINESS_RULE');

    const emptyHsn = await createProduct(admin, {
      ...baseProduct,
      name: 'Empty HSN',
      hsnSac: '',
    });
    expect(emptyHsn.status).toBe(422);

    const withHsn = await createProduct(admin, {
      ...baseProduct,
      name: 'With HSN',
      hsnSac: '998314',
    });
    expect(withHsn.status).toBe(201);
    expect(withHsn.body.data.hsnSac).toBe('998314');

    const clearHsn = await withOrigin(
      admin.patch(`/api/products/${withHsn.body.data.id}`),
    ).send({ hsnSac: '' });
    expect(clearHsn.status).toBe(422);

    await setGstRegistered(false);
    const withoutHsn = await createProduct(admin, {
      ...baseProduct,
      name: 'After GST Toggle',
    });
    expect(withoutHsn.status).toBe(201);
    expect(withoutHsn.body.data.hsnSac).toBe('');
  });

  it('enforces unique non-null SKUs and allows many blank SKUs', async () => {
    await setGstRegistered(false);

    const first = await createProduct(admin, {
      ...baseProduct,
      name: 'SKU Product One',
      sku: 'SKU-UNIQUE-1',
    });
    expect(first.status).toBe(201);
    expect(first.body.data.sku).toBe('SKU-UNIQUE-1');

    const duplicate = await createProduct(admin, {
      ...baseProduct,
      name: 'SKU Product Two',
      sku: 'SKU-UNIQUE-1',
    });
    expect(duplicate.status).toBe(422);
    expect(duplicate.body.error.code).toBe('BUSINESS_RULE');

    const blankOne = await createProduct(admin, {
      ...baseProduct,
      name: 'Blank SKU One',
      sku: '',
    });
    const blankTwo = await createProduct(admin, {
      ...baseProduct,
      name: 'Blank SKU Two',
    });
    expect(blankOne.status).toBe(201);
    expect(blankOne.body.data.sku).toBeNull();
    expect(blankTwo.status).toBe(201);
    expect(blankTwo.body.data.sku).toBeNull();
  });

  it('edits products and records the audit entry', async () => {
    await setGstRegistered(false);
    const created = await createProduct(admin, {
      ...baseProduct,
      name: 'Editable Product',
      description: 'Initial description',
    });
    const id = created.body.data.id as number;

    const updated = await withOrigin(manager.agent.patch(`/api/products/${id}`)).send({
      name: 'Edited Product',
      unitPrice: '1750.5',
      gstRate: 12,
      description: 'Updated description',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe('Edited Product');
    expect(updated.body.data.unitPrice).toBe('1750.50');
    expect(updated.body.data.gstRate).toBe(12);

    const fetched = await admin.get(`/api/products/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.name).toBe('Edited Product');

    const audit = await admin.get(
      `/api/audit-logs?action=PRODUCT_UPDATED&entityType=product&entityId=${id}`,
    );
    expect(audit.body.data.length).toBeGreaterThanOrEqual(1);
    expect(audit.body.data[0].before.name).toBe('Editable Product');
    expect(audit.body.data[0].after.name).toBe('Edited Product');
  });

  it('deactivates, activates and soft-deletes unused products', async () => {
    await setGstRegistered(false);
    const created = await createProduct(admin, {
      ...baseProduct,
      name: 'Lifecycle Product',
      type: 'goods',
      unit: 'nos',
    });
    const id = created.body.data.id as number;

    const deactivated = await withOrigin(admin.post(`/api/products/${id}/deactivate`));
    expect(deactivated.status).toBe(200);
    expect(deactivated.body.data.isActive).toBe(false);

    const inactiveList = await admin.get('/api/products?isActive=false&q=Lifecycle');
    expect(inactiveList.body.data.some((row: { id: number }) => row.id === id)).toBe(true);

    const activated = await withOrigin(admin.post(`/api/products/${id}/activate`));
    expect(activated.status).toBe(200);
    expect(activated.body.data.isActive).toBe(true);

    const listed = await admin.get('/api/products?q=Lifecycle&type=goods');
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].name).toBe('Lifecycle Product');

    const deleted = await withOrigin(admin.delete(`/api/products/${id}`));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deletedAt).not.toBeNull();

    const fetched = await admin.get(`/api/products/${id}`);
    expect(fetched.status).toBe(404);

    const afterDelete = await admin.get('/api/products?q=Lifecycle');
    expect(afterDelete.body.data).toHaveLength(0);

    const deleteAgain = await withOrigin(admin.delete(`/api/products/${id}`));
    expect(deleteAgain.status).toBe(404);
  });
});

describe('product permissions and export', () => {
  it('allows only admin and sales manager to manage products', async () => {
    await setGstRegistered(false);
    const createdByManager = await createProduct(manager.agent, {
      ...baseProduct,
      name: 'Permission Product',
    });
    expect(createdByManager.status).toBe(201);
    const id = createdByManager.body.data.id as number;

    for (const agent of [salesperson.agent, accountant.agent]) {
      const create = await createProduct(agent, { ...baseProduct, name: 'Forbidden Product' });
      expect(create.status).toBe(403);
      expect(create.body.error.code).toBe('FORBIDDEN');

      const update = await withOrigin(agent.patch(`/api/products/${id}`)).send({
        name: 'Forbidden Edit',
      });
      expect(update.status).toBe(403);

      const deactivate = await withOrigin(agent.post(`/api/products/${id}/deactivate`));
      expect(deactivate.status).toBe(403);

      const remove = await withOrigin(agent.delete(`/api/products/${id}`));
      expect(remove.status).toBe(403);

      const list = await agent.get('/api/products');
      expect(list.status).toBe(200);
      const detail = await agent.get(`/api/products/${id}`);
      expect(detail.status).toBe(200);
    }
  });

  it('exports catalog rows with filters and respects export permission', async () => {
    await setGstRegistered(false);
    await createProduct(admin, { ...baseProduct, name: 'Export Alpha', type: 'goods', unit: 'nos' });
    await createProduct(admin, { ...baseProduct, name: 'Export Beta' });

    const { response, workbook } = await downloadWorkbook(
      salesperson.agent,
      '/api/products/export.xlsx?q=Export',
    );
    expect(response.status).toBe(200);
    const names = namesFromWorkbook(workbook);
    expect(names).toEqual(expect.arrayContaining(['Export Alpha', 'Export Beta']));

    const filtered = await downloadWorkbook(
      salesperson.agent,
      '/api/products/export.xlsx?q=Export%20Alpha&type=goods',
    );
    expect(filtered.response.status).toBe(200);
    expect(namesFromWorkbook(filtered.workbook)).toEqual(['Export Alpha']);

    const forbidden = await accountant.agent.get('/api/products/export.xlsx');
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });
});
