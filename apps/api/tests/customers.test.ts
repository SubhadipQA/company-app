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
let sales1: RoleAgent;
let sales2: RoleAgent;
let accountant: RoleAgent;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
  manager = await createRoleAgent(app, admin, 'sales_manager', 'Sales Manager');
  sales1 = await createRoleAgent(app, admin, 'salesperson', 'Sales One');
  sales2 = await createRoleAgent(app, admin, 'salesperson', 'Sales Two');
  accountant = await createRoleAgent(app, admin, 'accountant', 'Accountant');
});

async function createCustomer(agent: Agent, body: Record<string, unknown>) {
  return withOrigin(agent.post('/api/customers')).send(body);
}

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
  const sheet = workbook.getWorksheet('Customers and leads');
  if (!sheet) return [];
  const names: string[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    names.push(String(row.getCell(4).value));
  });
  return names;
}

describe('customers and leads role scoping', () => {
  it('keeps a salesperson to their own records by list, id, edit, delete and export', async () => {
    const alice = await createCustomer(sales1.agent, {
      name: 'Alice Lead',
      email: 'alice@example.com',
      phone: '9876543210',
      source: 'Referral',
    });
    expect(alice.status).toBe(201);
    const bob = await createCustomer(sales2.agent, {
      name: 'Bob Lead',
      email: 'bob@example.com',
      phone: '9123456780',
      source: 'Website',
    });
    expect(bob.status).toBe(201);
    expect(alice.body.data.ownerId).toBe(sales1.id);
    expect(bob.body.data.ownerId).toBe(sales2.id);

    const list = await sales1.agent.get('/api/customers?pageSize=100');
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThanOrEqual(1);
    expect(
      list.body.data.every((row: { ownerId: number }) => row.ownerId === sales1.id),
    ).toBe(true);
    expect(list.body.data.some((row: { name: string }) => row.name === 'Alice Lead')).toBe(
      true,
    );
    expect(list.body.data.some((row: { name: string }) => row.name === 'Bob Lead')).toBe(
      false,
    );

    const ownDetail = await sales1.agent.get(`/api/customers/${alice.body.data.id}`);
    expect(ownDetail.status).toBe(200);
    expect(ownDetail.body.data.outstandingBalance).toBe('0.00');
    expect(ownDetail.body.data.quotations).toEqual([]);

    const otherDetail = await sales1.agent.get(`/api/customers/${bob.body.data.id}`);
    expect(otherDetail.status).toBe(404);
    expect(otherDetail.body.error.code).toBe('NOT_FOUND');

    const otherEdit = await withOrigin(
      sales1.agent.patch(`/api/customers/${bob.body.data.id}`),
    ).send({ name: 'Hijacked' });
    expect(otherEdit.status).toBe(404);

    const otherDelete = await withOrigin(
      sales1.agent.delete(`/api/customers/${bob.body.data.id}`),
    );
    expect(otherDelete.status).toBe(404);

    const { response, workbook } = await downloadWorkbook(
      sales1.agent,
      '/api/customers/export.xlsx',
    );
    expect(response.status).toBe(200);
    const names = namesFromWorkbook(workbook);
    expect(names).toContain('Alice Lead');
    expect(names).not.toContain('Bob Lead');

    const filtered = await downloadWorkbook(
      sales1.agent,
      '/api/customers/export.xlsx?q=Alice',
    );
    expect(filtered.response.status).toBe(200);
    expect(namesFromWorkbook(filtered.workbook)).toEqual(['Alice Lead']);
  });

  it('lets admin, sales manager and accountant see all customers, while salesperson export is scoped', async () => {
    const managerList = await manager.agent.get('/api/customers?pageSize=100');
    expect(managerList.status).toBe(200);
    const managerNames = managerList.body.data.map((row: { name: string }) => row.name);
    expect(managerNames).toEqual(expect.arrayContaining(['Alice Lead', 'Bob Lead']));

    const adminList = await admin.get('/api/customers?pageSize=100');
    expect(adminList.status).toBe(200);
    const adminNames = adminList.body.data.map((row: { name: string }) => row.name);
    expect(adminNames).toEqual(expect.arrayContaining(['Alice Lead', 'Bob Lead']));

    const accountantList = await accountant.agent.get('/api/customers?pageSize=100');
    expect(accountantList.status).toBe(200);
    const accountantNames = accountantList.body.data.map((row: { name: string }) => row.name);
    expect(accountantNames).toEqual(expect.arrayContaining(['Alice Lead', 'Bob Lead']));
  });

  it('supports server pagination, search, filters and sorting', async () => {
    const response = await admin.get(
      '/api/customers?page=1&pageSize=1&kind=lead&source=Referral&sort=name',
    );
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].name).toBe('Alice Lead');
    expect(response.body.meta).toMatchObject({ page: 1, pageSize: 1 });
    expect(response.body.meta.total).toBeGreaterThanOrEqual(1);
  });
});

describe('lead lifecycle and export', () => {
  it('allows salesperson to contact and lose own leads but not others', async () => {
    const ownLead = await createCustomer(sales1.agent, { name: 'Lifecycle Lead' });
    const leadId = ownLead.body.data.id;
    expect(ownLead.body.data.leadStatus).toBe('new');

    const contacted = await withOrigin(sales1.agent.post(`/api/customers/${leadId}/contact`));
    expect(contacted.status).toBe(200);
    expect(contacted.body.data.leadStatus).toBe('contacted');

    const contactedAgain = await withOrigin(
      sales1.agent.post(`/api/customers/${leadId}/contact`),
    );
    expect(contactedAgain.status).toBe(422);
    expect(contactedAgain.body.error.code).toBe('BUSINESS_RULE');

    const lost = await withOrigin(sales1.agent.post(`/api/customers/${leadId}/lose`));
    expect(lost.status).toBe(200);
    expect(lost.body.data.leadStatus).toBe('lost');

    const lostAgain = await withOrigin(sales1.agent.post(`/api/customers/${leadId}/lose`));
    expect(lostAgain.status).toBe(422);

    const otherLead = await createCustomer(sales2.agent, { name: 'Other Lifecycle Lead' });
    const forbidden = await withOrigin(
      sales1.agent.post(`/api/customers/${otherLead.body.data.id}/lose`),
    );
    expect(forbidden.status).toBe(404);
  });

  it('restricts convert, reopen and reassign to admin and sales manager', async () => {
    const lead = await createCustomer(sales1.agent, {
      name: 'Escalation Lead',
      email: 'escalation@example.com',
    });
    const leadId = lead.body.data.id as number;

    for (const agent of [sales1.agent, accountant.agent]) {
      const convert = await withOrigin(agent.post(`/api/customers/${leadId}/convert`));
      expect(convert.status).toBe(403);
      expect(convert.body.error.code).toBe('FORBIDDEN');

      const reopen = await withOrigin(agent.post(`/api/customers/${leadId}/reopen`));
      expect(reopen.status).toBe(403);

      const reassign = await withOrigin(agent.post(`/api/customers/${leadId}/reassign`)).send({
        ownerId: sales2.id,
      });
      expect(reassign.status).toBe(403);
    }

    const reassigned = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/reassign`),
    ).send({ ownerId: sales2.id });
    expect(reassigned.status).toBe(200);
    expect(reassigned.body.data.ownerId).toBe(sales2.id);

    const sales1After = await sales1.agent.get(`/api/customers/${leadId}`);
    expect(sales1After.status).toBe(404);
    const sales2After = await sales2.agent.get(`/api/customers/${leadId}`);
    expect(sales2After.status).toBe(200);

    const converted = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/convert`),
    );
    expect(converted.status).toBe(200);
    expect(converted.body.data.kind).toBe('customer');
    expect(converted.body.data.convertedAt).not.toBeNull();

    const convertAgain = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/convert`),
    );
    expect(convertAgain.status).toBe(422);

    const audit = await admin.get(
      `/api/audit-logs?action=CUSTOMER_CONVERTED&entityType=customer&entityId=${leadId}`,
    );
    expect(audit.status).toBe(200);
    expect(audit.body.data.length).toBeGreaterThanOrEqual(1);
    expect(audit.body.data[0].before.kind).toBe('lead');
    expect(audit.body.data[0].after.kind).toBe('customer');

    const reassignAudit = await admin.get(
      `/api/audit-logs?action=CUSTOMER_REASSIGNED&entityType=customer&entityId=${leadId}`,
    );
    expect(reassignAudit.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('reopens a lost lead to contacted and blocks converting a lost lead', async () => {
    const lead = await createCustomer(sales1.agent, { name: 'Reopen Lead' });
    const leadId = lead.body.data.id as number;

    await withOrigin(sales1.agent.post(`/api/customers/${leadId}/lose`));

    const convertLost = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/convert`),
    );
    expect(convertLost.status).toBe(422);

    const reopened = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/reopen`),
    );
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.leadStatus).toBe('contacted');

    const audit = await admin.get(
      `/api/audit-logs?action=CUSTOMER_REOPENED&entityType=customer&entityId=${leadId}`,
    );
    expect(audit.body.data.length).toBeGreaterThanOrEqual(1);

    const converted = await withOrigin(
      manager.agent.post(`/api/customers/${leadId}/convert`),
    );
    expect(converted.status).toBe(200);
    expect(converted.body.data.kind).toBe('customer');
  });
});

describe('duplicate warnings', () => {
  it('returns duplicate matches and still saves the record', async () => {
    const original = await createCustomer(admin, {
      name: 'Duplicate Original',
      email: 'dup@example.com',
      phone: '9000000001',
      gstin: '27AAPFU0939F1ZV',
      billingStateCode: '27',
    });
    expect(original.status).toBe(201);
    const originalId = original.body.data.id as number;

    const check = await admin.get(
      '/api/customers/duplicates?email=DUP@example.com&phone=9000000001&gstin=27aapfu0939f1zv',
    );
    expect(check.status).toBe(200);
    expect(check.body.data.some((row: { id: number }) => row.id === originalId)).toBe(true);

    const duplicate = await createCustomer(admin, {
      name: 'Duplicate Second',
      email: 'dup@example.com',
      phone: '9000000002',
    });
    expect(duplicate.status).toBe(201);
    expect(
      duplicate.body.duplicates.some((row: { id: number }) => row.id === originalId),
    ).toBe(true);

    const patched = await withOrigin(
      admin.patch(`/api/customers/${duplicate.body.data.id}`),
    ).send({ phone: '9000000001' });
    expect(patched.status).toBe(200);
    expect(patched.body.data.phone).toBe('9000000001');
    expect(
      patched.body.duplicates.some((row: { id: number }) => row.id === originalId),
    ).toBe(true);
  });
});

describe('customer GSTIN validation', () => {
  it('rejects malformed GSTIN and mismatched billing state', async () => {
    const malformed = await createCustomer(admin, {
      name: 'Bad GSTIN',
      gstin: 'NOT-A-GSTIN',
    });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION');

    const mismatched = await createCustomer(admin, {
      name: 'Wrong State GSTIN',
      gstin: '27AAPFU0939F1ZV',
      billingStateCode: '29',
    });
    expect(mismatched.status).toBe(422);
    expect(mismatched.body.error.code).toBe('BUSINESS_RULE');

    const missingState = await createCustomer(admin, {
      name: 'No State GSTIN',
      gstin: '27AAPFU0939F1ZV',
    });
    expect(missingState.status).toBe(422);

    const badState = await createCustomer(admin, {
      name: 'Bad State Code',
      billingStateCode: '99',
    });
    expect(badState.status).toBe(422);
    expect(badState.body.error.code).toBe('BUSINESS_RULE');
  });

  it('normalizes a valid GSTIN and validates it on update', async () => {
    const created = await createCustomer(admin, {
      name: 'Valid GSTIN Customer',
      gstin: '27aapfu0939f1zv',
      billingStateCode: '27',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.gstin).toBe('27AAPFU0939F1ZV');

    const clearState = await withOrigin(
      admin.patch(`/api/customers/${created.body.data.id}`),
    ).send({ billingStateCode: '' });
    expect(clearState.status).toBe(422);

    const cleared = await withOrigin(
      admin.patch(`/api/customers/${created.body.data.id}`),
    ).send({ gstin: '', billingStateCode: '' });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.gstin).toBeNull();
    expect(cleared.body.data.billingStateCode).toBeNull();
  });
});

describe('customer soft delete', () => {
  it('hides a soft-deleted customer from list, detail and duplicates', async () => {
    const created = await createCustomer(admin, {
      name: 'Delete Me',
      email: 'delete-me@example.com',
    });
    const id = created.body.data.id as number;

    const deleted = await withOrigin(admin.delete(`/api/customers/${id}`));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deletedAt).not.toBeNull();

    const detail = await admin.get(`/api/customers/${id}`);
    expect(detail.status).toBe(404);

    const list = await admin.get('/api/customers?q=Delete%20Me');
    expect(list.body.data).toHaveLength(0);

    const duplicates = await admin.get('/api/customers/duplicates?email=delete-me@example.com');
    expect(duplicates.body.data).toHaveLength(0);

    const deleteAgain = await withOrigin(admin.delete(`/api/customers/${id}`));
    expect(deleteAgain.status).toBe(404);
  });
});
