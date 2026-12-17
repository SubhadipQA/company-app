import ExcelJS from 'exceljs';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import { Format, amountInWords, financialYear, today } from '@company/shared';

import { createApp } from '../src/app.js';
import * as schema from '../src/db/schema/index.js';
import { env } from '../src/env.js';
import { expireQuotations } from '../src/modules/quotations/service.js';
import * as numberSequence from '../src/support/numberSequence.js';
import { buildQuotationDocDefinition } from '../src/support/pdf/quotationPdf.js';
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
let customerId: number;
let secondCustomerId: number;
let interStateCustomerId: number;
let productId: number;
let wonReasonId: number;
let lostReasonId: number;
let wonReason2Id: number;
let lostReason2Id: number;

const baseLines = [
  {
    productId: undefined as number | undefined,
    description: 'Consulting hours',
    hsnSac: '998314',
    quantity: '2.500',
    unit: 'hrs',
    unitPrice: '1000.00',
    gstRate: 18,
  },
  {
    description: 'Annual support',
    hsnSac: '998314',
    quantity: '1.500',
    unit: 'nos',
    unitPrice: '333.33',
    gstRate: 5,
  },
  {
    description: 'Documentation',
    hsnSac: '998313',
    quantity: '1',
    unit: 'service',
    unitPrice: '100.10',
    gstRate: 5,
  },
];

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
  manager = await createRoleAgent(app, admin, 'sales_manager', 'Quote Manager');
  sales1 = await createRoleAgent(app, admin, 'salesperson', 'Quote Sales One');
  sales2 = await createRoleAgent(app, admin, 'salesperson', 'Quote Sales Two');
  accountant = await createRoleAgent(app, admin, 'accountant', 'Quote Accountant');

  const settings = await withOrigin(admin.patch('/api/settings')).send({
    gstRegistered: true,
    gstin: '27AAPFU0939F1ZV',
    stateCode: '27',
    legalName: 'Example Private Limited',
    tradeName: 'Example',
    addressLine1: '1 Test Street',
    billingCity: 'Mumbai',
    billingPincode: '400001',
    email: 'billing@example.com',
    phone: '9000000000',
    defaultQuotationValidityDays: 15,
    bankName: 'Test Bank',
    accountName: 'Example Private Limited',
    accountNumber: '1234567890',
    ifsc: 'TEST0001234',
  });
  expect(settings.status).toBe(200);

  async function createCustomer(name: string, billingStateCode: string, gstin?: string) {
    const created = await withOrigin(admin.post('/api/customers')).send({
      name,
      companyName: `${name} Pvt Ltd`,
      email: `${name.toLowerCase().replaceAll(' ', '-')}@example.com`,
      phone: '9876543210',
      billingAddressLine1: '10 Customer Road',
      billingCity: billingStateCode === '27' ? 'Mumbai' : 'Bengaluru',
      billingStateCode,
      billingPincode: '400001',
      ...(gstin ? { gstin } : {}),
    });
    expect(created.status).toBe(201);
    const converted = await withOrigin(
      admin.post(`/api/customers/${created.body.data.id}/convert`),
    );
    expect(converted.status).toBe(200);
    return created.body.data.id as number;
  }

  customerId = await createCustomer('Acme Buyer', '27', '27AAPFU0939F1ZV');
  secondCustomerId = await createCustomer('Second Buyer', '27');
  interStateCustomerId = await createCustomer(
    'Interstate Buyer',
    '29',
    '29AAPFU0939F1ZV',
  );

  const product = await withOrigin(admin.post('/api/products')).send({
    name: 'Consulting Hours',
    type: 'service',
    hsnSac: '998314',
    unit: 'hrs',
    unitPrice: '1000',
    gstRate: 18,
  });
  expect(product.status).toBe(201);
  productId = product.body.data.id as number;

  const reasons = await admin.get('/api/outcome-reasons?includeInactive=true');
  expect(reasons.status).toBe(200);
  const won = reasons.body.data.filter((row: { type: string }) => row.type === 'won');
  const lost = reasons.body.data.filter((row: { type: string }) => row.type === 'lost');
  wonReasonId = won[0].id;
  wonReason2Id = won[1].id;
  lostReasonId = lost[0].id;
  lostReason2Id = lost[1].id;
});

function quoteBody(overrides: Record<string, unknown> = {}) {
  return {
    customerId,
    issueDate: '2026-04-10',
    validUntil: '2026-04-25',
    placeOfSupplyStateCode: '27',
    terms: 'Payment within 15 days',
    notes: 'Thank you for the opportunity',
    lines: baseLines,
    ...overrides,
  };
}

async function createQuote(agent: Agent, overrides: Record<string, unknown> = {}) {
  return withOrigin(agent.post('/api/quotations')).send(quoteBody(overrides));
}

async function createDraft(
  agent: Agent = sales1.agent,
  overrides: Record<string, unknown> = {},
): Promise<number> {
  const created = await createQuote(agent, overrides);
  expect(created.status).toBe(201);
  return created.body.data.id as number;
}

async function submit(agent: Agent, id: number) {
  return withOrigin(agent.post(`/api/quotations/${id}/submit`));
}

async function approve(agent: Agent, id: number) {
  return withOrigin(agent.post(`/api/quotations/${id}/approve`));
}

async function markSent(agent: Agent, id: number) {
  return withOrigin(agent.post(`/api/quotations/${id}/mark-sent`));
}

async function win(agent: Agent, id: number, body: Record<string, unknown>) {
  return withOrigin(agent.post(`/api/quotations/${id}/win`)).send(body);
}

async function lose(agent: Agent, id: number, body: Record<string, unknown>) {
  return withOrigin(agent.post(`/api/quotations/${id}/lose`)).send(body);
}

async function approvedQuote(
  agent: Agent = sales1.agent,
  overrides: Record<string, unknown> = {},
) {
  const id = await createDraft(agent, overrides);
  expect((await submit(agent, id)).status).toBe(200);
  expect((await approve(manager.agent, id)).status).toBe(200);
  return id;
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

function quotationNumbersFromWorkbook(workbook: ExcelJS.Workbook): string[] {
  const sheet = workbook.getWorksheet('Quotations');
  if (!sheet) return [];
  const numbers: string[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    numbers.push(String(row.getCell(2).value));
  });
  return numbers;
}

describe('quotation creation and calculation', () => {
  it('creates a draft with server-calculated totals and audit entry', async () => {
    const created = await createQuote(sales1.agent, {
      lines: baseLines.map((line, index) =>
        index === 0 ? { ...line, productId: productId, taxableAmount: '1.00' } : line,
      ),
    });
    expect(created.status).toBe(201);
    const quote = created.body.data;
    expect(quote.status).toBe('DRAFT');
    expect(quote.revision).toBe(1);
    expect(quote.rootQuotationId).toBeNull();
    expect(quote.ownerId).toBe(sales1.id);
    expect(quote.quotationNumber).toMatch(/^QTN\/\d{2}-\d{2}\/\d{4}$/);
    expect(quote.quotationNumber.startsWith(`QTN/${financialYear('2026-04-10')}/`)).toBe(
      true,
    );
    expect(quote.issueDate).toBe('2026-04-10');
    expect(quote.validUntil).toBe('2026-04-25');
    expect(quote.placeOfSupplyStateCode).toBe('27');
    expect(quote.subtotal).toBe('3100.10');
    expect(quote.cgstTotal).toBe('240.00');
    expect(quote.sgstTotal).toBe('240.00');
    expect(quote.igstTotal).toBe('0.00');
    expect(quote.roundOff).toBe('-0.10');
    expect(quote.grandTotal).toBe('3580.00');
    expect(quote.lines).toHaveLength(3);
    expect(quote.lines[0].productId).toBe(productId);
    expect(quote.lines[0].taxableAmount).toBe('2500.00');
    expect(quote.lines[0].cgst).toBe('225.00');
    expect(quote.lines[0].sgst).toBe('225.00');
    expect(quote.lines[0].lineTotal).toBe('2950.00');
    expect(quote.lines[1].taxableAmount).toBe('500.00');

    const history = await admin.get(`/api/quotations/${quote.id}/history`);
    expect(history.status).toBe(200);
    expect(history.body.data.map((entry: { action: string }) => entry.action)).toContain(
      'QUOTATION_CREATED',
    );

    const audit = await admin.get(
      `/api/audit-logs?action=QUOTATION_CREATED&entityType=quotation&entityId=${quote.id}`,
    );
    expect(audit.status).toBe(200);
    expect(audit.body.data[0].after.grandTotal).toBe('3580.00');
  });

  it('defaults validity days, place of supply and customer GST state', async () => {
    const created = await createQuote(sales1.agent, {
      issueDate: undefined,
      validUntil: undefined,
      placeOfSupplyStateCode: undefined,
      lines: [baseLines[0]],
    });
    expect(created.status).toBe(201);
    const quote = created.body.data;
    expect(quote.issueDate).toBe(today());
    expect(quote.placeOfSupplyStateCode).toBe('27');
    expect(quote.validUntil > quote.issueDate).toBe(true);

    const interState = await createQuote(sales1.agent, {
      customerId: interStateCustomerId,
      placeOfSupplyStateCode: undefined,
      lines: [{ ...baseLines[0], quantity: '1', unitPrice: '100.00', gstRate: 18 }],
    });
    expect(interState.status).toBe(201);
    expect(interState.body.data.placeOfSupplyStateCode).toBe('29');
    expect(interState.body.data.igstTotal).toBe('18.00');
    expect(interState.body.data.cgstTotal).toBe('0.00');
    expect(interState.body.data.sgstTotal).toBe('0.00');
    expect(interState.body.data.grandTotal).toBe('118.00');
  });

  it('supports server-side calculate without saving', async () => {
    const intra = await withOrigin(admin.post('/api/quotations/calculate')).send({
      placeOfSupplyStateCode: '27',
      lines: [baseLines[0]],
    });
    expect(intra.status).toBe(200);
    expect(intra.body.data.grandTotal).toBe('2950.00');

    const inter = await withOrigin(admin.post('/api/quotations/calculate')).send({
      placeOfSupplyStateCode: '29',
      lines: [baseLines[0]],
    });
    expect(inter.status).toBe(200);
    expect(inter.body.data.igstTotal).toBe('450.00');
    expect(inter.body.data.cgstTotal).toBe('0.00');
    expect(inter.body.data.grandTotal).toBe('2950.00');
    expect(inter.body.data.taxSummary).toHaveLength(1);
  });

  it('uses financial year numbering and does not advance numbers for revisions', async () => {
    const first = await createQuote(sales1.agent, {
      issueDate: '2032-01-15',
      validUntil: '2032-01-30',
      lines: [baseLines[0]],
    });
    expect(first.status).toBe(201);
    expect(first.body.data.quotationNumber).toBe('QTN/31-32/0001');
    const firstId = first.body.data.id as number;
    expect((await submit(sales1.agent, firstId)).status).toBe(200);
    expect((await approve(manager.agent, firstId)).status).toBe(200);

    const revised = await withOrigin(
      sales1.agent.post(`/api/quotations/${firstId}/revise`),
    );
    expect(revised.status).toBe(201);
    expect(revised.body.data.quotationNumber).toBe('QTN/31-32/0001');
    expect(revised.body.data.revision).toBe(2);

    const second = await createQuote(sales1.agent, {
      issueDate: '2032-02-10',
      validUntil: '2032-02-25',
      lines: [baseLines[0]],
    });
    expect(second.status).toBe(201);
    expect(second.body.data.quotationNumber).toBe('QTN/31-32/0002');
  });

  it('rejects missing customer, invalid state, deleted product and invalid lines', async () => {
    const badCustomer = await createQuote(sales1.agent, { customerId: 999999 });
    expect(badCustomer.status).toBe(422);

    const badState = await createQuote(sales1.agent, { placeOfSupplyStateCode: '99' });
    expect(badState.status).toBe(422);

    const badProduct = await withOrigin(admin.post('/api/products')).send({
      name: 'Delete Before Quote',
      type: 'service',
      unit: 'service',
      hsnSac: '998314',
      unitPrice: '10',
      gstRate: 0,
    });
    expect(badProduct.status).toBe(201);
    const deleted = await withOrigin(
      admin.delete(`/api/products/${badProduct.body.data.id}`),
    );
    expect(deleted.status).toBe(200);
    const withDeletedProduct = await createQuote(sales1.agent, {
      lines: [{ ...baseLines[2], productId: badProduct.body.data.id }],
    });
    expect(withDeletedProduct.status).toBe(422);

    const negative = await createQuote(sales1.agent, {
      lines: [{ ...baseLines[0], unitPrice: '-1' }],
    });
    expect(negative.status).toBe(400);

    const emptyProduct = await createQuote(sales1.agent, {
      lines: [{ ...baseLines[0], unitPrice: 'abc' }],
    });
    expect(emptyProduct.status).toBe(400);
  });

  it('updates only drafts and recalculates totals on every save', async () => {
    const id = await createDraft();
    const updated = await withOrigin(sales1.agent.patch(`/api/quotations/${id}`)).send({
      notes: 'Updated notes',
      placeOfSupplyStateCode: '29',
      lines: [
        { ...baseLines[0], quantity: '1', unitPrice: '2000.00', gstRate: 18 },
        { ...baseLines[2], quantity: '2', unitPrice: '50.00', gstRate: 12 },
      ],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.notes).toBe('Updated notes');
    expect(updated.body.data.placeOfSupplyStateCode).toBe('29');
    expect(updated.body.data.subtotal).toBe('2100.00');
    expect(updated.body.data.igstTotal).toBe('372.00');
    expect(updated.body.data.grandTotal).toBe('2472.00');
    expect(updated.body.data.lines).toHaveLength(2);

    const audit = await admin.get(
      `/api/audit-logs?action=QUOTATION_UPDATED&entityType=quotation&entityId=${id}`,
    );
    expect(audit.body.data[0].before.grandTotal).toBe('3580.00');
    expect(audit.body.data[0].after.grandTotal).toBe('2472.00');

    expect((await submit(sales1.agent, id)).status).toBe(200);
    const blockedPending = await withOrigin(
      sales1.agent.patch(`/api/quotations/${id}`),
    ).send({
      notes: 'Should fail',
    });
    expect(blockedPending.status).toBe(422);

    expect((await approve(manager.agent, id)).status).toBe(200);
    const blockedApproved = await withOrigin(
      sales1.agent.patch(`/api/quotations/${id}`),
    ).send({
      notes: 'Should fail too',
    });
    expect(blockedApproved.status).toBe(422);
  });
});

describe('quotation transition rules', () => {
  it('validates submission preconditions and approval permissions', async () => {
    const empty = await createDraft(sales1.agent, { lines: [] });
    const submitEmpty = await submit(sales1.agent, empty);
    expect(submitEmpty.status).toBe(422);

    const badDates = await createDraft(sales1.agent, {
      issueDate: '2026-05-10',
      validUntil: '2026-05-09',
    });
    expect((await submit(sales1.agent, badDates)).status).toBe(422);

    const noPlace = await createDraft(sales1.agent, { placeOfSupplyStateCode: '' });
    expect((await submit(sales1.agent, noPlace)).status).toBe(422);

    const id = await createDraft();
    expect((await submit(sales1.agent, id)).status).toBe(200);
    expect((await submit(sales1.agent, id)).status).toBe(422);
    expect((await submit(sales1.agent, 999999)).status).toBe(404);

    const salesApprove = await approve(sales1.agent, id);
    expect(salesApprove.status).toBe(403);
    const accountantApprove = await approve(accountant.agent, id);
    expect(accountantApprove.status).toBe(403);

    expect((await approve(manager.agent, id)).status).toBe(200);
    expect((await approve(manager.agent, id)).status).toBe(422);

    const detail = await admin.get(`/api/quotations/${id}`);
    expect(detail.body.data.status).toBe('APPROVED');
    expect(detail.body.data.approvedById).toBe(manager.id);
    expect(detail.body.data.approvedAt).not.toBeNull();
  });

  it('requires a rejection comment and shows it on the returned draft', async () => {
    const id = await createDraft();
    expect((await submit(sales1.agent, id)).status).toBe(200);

    const missing = await withOrigin(
      manager.agent.post(`/api/quotations/${id}/reject`),
    ).send({
      comment: '   ',
    });
    expect(missing.status).toBe(400);

    const rejected = await withOrigin(
      manager.agent.post(`/api/quotations/${id}/reject`),
    ).send({
      comment: 'Discount is too deep',
    });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe('DRAFT');
    expect(rejected.body.data.rejectionComment).toBe('Discount is too deep');

    const salesReject = await withOrigin(
      sales1.agent.post(`/api/quotations/${id}/reject`),
    ).send({
      comment: 'Not allowed',
    });
    expect(salesReject.status).toBe(403);

    const resubmitted = await submit(sales1.agent, id);
    expect(resubmitted.status).toBe(200);
    expect(resubmitted.body.data.rejectionComment).toBeNull();
  });

  it('moves approved quotations to sent only via mark-sent or email', async () => {
    const id = await createDraft();
    expect((await markSent(sales1.agent, id)).status).toBe(422);
    expect((await submit(sales1.agent, id)).status).toBe(200);
    expect((await markSent(sales1.agent, id)).status).toBe(422);
    expect((await approve(manager.agent, id)).status).toBe(200);

    const sent = await markSent(sales1.agent, id);
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe('SENT');
    expect(sent.body.data.sentAt).not.toBeNull();
    expect((await markSent(sales1.agent, id)).status).toBe(422);

    const history = await admin.get(`/api/quotations/${id}/history`);
    const actions = history.body.data.map((entry: { action: string }) => entry.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'QUOTATION_CREATED',
        'QUOTATION_SUBMITTED',
        'QUOTATION_APPROVED',
        'QUOTATION_MARKED_SENT',
      ]),
    );
  });

  it('requires matching outcome reason, blocks competitor on won and supports reopen', async () => {
    const id = await approvedQuote();

    const noReason = await win(sales1.agent, id, {});
    expect(noReason.status).toBe(422);
    const wrongReason = await win(sales1.agent, id, { reasonId: lostReasonId });
    expect(wrongReason.status).toBe(422);
    const competitorOnWin = await win(sales1.agent, id, {
      reasonId: wonReasonId,
      competitorName: 'Rival Co',
    });
    expect(competitorOnWin.status).toBe(422);
    const invalidReason = await win(sales1.agent, id, { reasonId: 999999 });
    expect(invalidReason.status).toBe(422);

    const won = await win(sales1.agent, id, { reasonId: wonReasonId, note: 'Best fit' });
    expect(won.status).toBe(200);
    expect(won.body.data.status).toBe('WON');
    expect(won.body.data.outcomeReasonId).toBe(wonReasonId);
    expect(won.body.data.outcomeNote).toBe('Best fit');
    expect(won.body.data.outcomeValue).toBe(won.body.data.grandTotal);
    expect(won.body.data.competitorName).toBeNull();
    expect(won.body.data.closedById).toBe(sales1.id);
    expect((await win(sales1.agent, id, { reasonId: wonReasonId })).status).toBe(422);

    const reopenedWon = await withOrigin(
      manager.agent.post(`/api/quotations/${id}/reopen`),
    );
    expect(reopenedWon.status).toBe(422);

    const lostId = await approvedQuote();
    const wrongLost = await lose(sales1.agent, lostId, { reasonId: wonReasonId });
    expect(wrongLost.status).toBe(422);
    const noLostReason = await lose(sales1.agent, lostId, {});
    expect(noLostReason.status).toBe(422);

    const lost = await lose(sales1.agent, lostId, {
      reasonId: lostReasonId,
      note: 'Price',
      competitorName: 'Rival Co',
      outcomeValue: '3500.50',
    });
    expect(lost.status).toBe(200);
    expect(lost.body.data.status).toBe('LOST');
    expect(lost.body.data.competitorName).toBe('Rival Co');
    expect(lost.body.data.outcomeValue).toBe('3500.50');

    const salesReopen = await withOrigin(
      sales1.agent.post(`/api/quotations/${lostId}/reopen`),
    );
    expect(salesReopen.status).toBe(403);

    const reopened = await withOrigin(
      manager.agent.post(`/api/quotations/${lostId}/reopen`),
    );
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.status).toBe('SENT');
    expect(reopened.body.data.outcomeReasonId).toBeNull();
    expect(reopened.body.data.outcomeNote).toBe('');
    expect(reopened.body.data.competitorName).toBeNull();
    expect(reopened.body.data.outcomeValue).toBeNull();
    expect(reopened.body.data.closedAt).toBeNull();
    expect(reopened.body.data.closedById).toBeNull();

    const history = await admin.get(`/api/quotations/${lostId}/history`);
    const lostEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === 'QUOTATION_LOST',
    );
    expect(lostEntry.after.competitorName).toBe('Rival Co');
    expect(lostEntry.after.outcomeReasonId).toBe(lostReasonId);
    const reopenEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === 'QUOTATION_REOPENED',
    );
    expect(reopenEntry.before.competitorName).toBe('Rival Co');
    expect(reopenEntry.after.competitorName).toBeNull();
  });

  it('rejects invalid transitions across statuses', async () => {
    const draftId = await createDraft();
    expect((await approve(manager.agent, draftId)).status).toBe(422);
    expect((await win(sales1.agent, draftId, { reasonId: wonReasonId })).status).toBe(
      422,
    );
    expect((await lose(sales1.agent, draftId, { reasonId: lostReasonId })).status).toBe(
      422,
    );
    expect(
      (await withOrigin(sales1.agent.post(`/api/quotations/${draftId}/reopen`))).status,
    ).toBe(403);
    expect(
      (await withOrigin(manager.agent.post(`/api/quotations/${draftId}/reopen`))).status,
    ).toBe(422);
    const reviseDraft = await withOrigin(
      sales1.agent.post(`/api/quotations/${draftId}/revise`),
    );
    expect(reviseDraft.status).toBe(422);

    const pendingId = await createDraft();
    expect((await submit(sales1.agent, pendingId)).status).toBe(200);
    expect(
      (
        await withOrigin(sales1.agent.patch(`/api/quotations/${pendingId}`)).send({
          notes: 'x',
        })
      ).status,
    ).toBe(422);
    expect(
      (await withOrigin(sales1.agent.post(`/api/quotations/${pendingId}/revise`))).status,
    ).toBe(422);

    const approvedId = await approvedQuote();
    expect(
      (await withOrigin(sales1.agent.post(`/api/quotations/${approvedId}/approve`)))
        .status,
    ).toBe(403);
    expect((await approve(manager.agent, approvedId)).status).toBe(422);
    expect(
      (
        await withOrigin(manager.agent.post(`/api/quotations/${approvedId}/reject`)).send(
          { comment: 'x' },
        )
      ).status,
    ).toBe(422);
  });

  it('copies a revision into DRAFT and supersedes the old row', async () => {
    const originalId = await approvedQuote(sales1.agent, {
      lines: [baseLines[0]],
      notes: 'Original terms',
    });
    const original = await admin.get(`/api/quotations/${originalId}`);
    expect((await markSent(sales1.agent, originalId)).status).toBe(200);

    const revised = await withOrigin(
      sales1.agent.post(`/api/quotations/${originalId}/revise`),
    );
    expect(revised.status).toBe(201);
    expect(revised.body.data.status).toBe('DRAFT');
    expect(revised.body.data.revision).toBe(2);
    expect(revised.body.data.quotationNumber).toBe(original.body.data.quotationNumber);
    expect(revised.body.data.rootQuotationId).toBe(originalId);
    expect(revised.body.data.ownerId).toBe(sales1.id);
    expect(revised.body.data.notes).toBe('Original terms');
    expect(revised.body.data.lines).toHaveLength(1);
    expect(revised.body.data.lines[0].description).toBe(baseLines[0]!.description);
    expect(revised.body.data.issueDate).toBe(today());
    expect(revised.body.data.validUntil > revised.body.data.issueDate).toBe(true);
    expect(revised.body.data.grandTotal).toBe(original.body.data.grandTotal);

    const old = await admin.get(`/api/quotations/${originalId}`);
    expect(old.body.data.status).toBe('SUPERSEDED');

    const history = await admin.get(`/api/quotations/${originalId}/history`);
    const actions = history.body.data.map((entry: { action: string }) => entry.action);
    expect(actions).toContain('QUOTATION_SUPERSEDED');

    const revisedHistory = await admin.get(
      `/api/quotations/${revised.body.data.id}/history`,
    );
    const revisedActions = revisedHistory.body.data.map(
      (entry: { action: string }) => entry.action,
    );
    expect(revisedActions).toContain('QUOTATION_REVISED');

    const oldScope = await sales2.agent.get(`/api/quotations/${originalId}`);
    expect(oldScope.status).toBe(404);
    const otherRevise = await withOrigin(
      sales2.agent.post(`/api/quotations/${originalId}/revise`),
    );
    expect(otherRevise.status).toBe(404);
  });

  it('allows revising an expired quotation', async () => {
    const id = await approvedQuote(sales1.agent, {
      issueDate: '2020-01-01',
      validUntil: '2020-01-02',
    });
    const expired = await expireQuotations('2026-01-01');
    expect(expired).toBeGreaterThanOrEqual(1);
    const afterExpiry = await admin.get(`/api/quotations/${id}`);
    expect(afterExpiry.body.data.status).toBe('EXPIRED');

    const revised = await withOrigin(sales1.agent.post(`/api/quotations/${id}/revise`));
    expect(revised.status).toBe(201);
    expect(revised.body.data.status).toBe('DRAFT');
    expect(revised.body.data.revision).toBe(2);
  });
});

describe('quotation PDF and email', () => {
  it('produces final PDF only from approved onward and watermarked draft previews', async () => {
    const draftId = await createDraft();
    const finalDraft = await admin.get(`/api/quotations/${draftId}/pdf`);
    expect(finalDraft.status).toBe(422);

    const draftPdf = await admin
      .get(`/api/quotations/${draftId}/pdf?draft=1`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(draftPdf.status).toBe(200);
    expect(draftPdf.headers['content-type']).toContain('application/pdf');
    expect(
      Buffer.from(draftPdf.body as Buffer)
        .subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');

    const approvedId = await approvedQuote();
    const finalPdf = await admin
      .get(`/api/quotations/${approvedId}/pdf`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(finalPdf.status).toBe(200);
    expect(
      Buffer.from(finalPdf.body as Buffer)
        .subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');

    const detailResponse = await admin.get(`/api/quotations/${approvedId}`);
    const customerResponse = await admin.get(`/api/customers/${customerId}`);
    const settingsResponse = await admin.get('/api/settings');
    const definition = buildQuotationDocDefinition({
      quotation: detailResponse.body.data,
      lines: detailResponse.body.data.lines,
      settings: settingsResponse.body.data,
      customer: customerResponse.body.data,
      watermark: false,
    } as unknown as Parameters<typeof buildQuotationDocDefinition>[0]);
    const serialized = JSON.stringify(definition);
    expect(serialized).toContain(detailResponse.body.data.quotationNumber);
    expect(serialized).toContain(Format.inr(detailResponse.body.data.grandTotal));
    expect(serialized).toContain(amountInWords(detailResponse.body.data.grandTotal));
    const footer = (
      definition as unknown as { footer: (page: number, count: number) => unknown }
    ).footer(1, 2);
    expect(JSON.stringify(footer)).toContain('This is a computer-generated document.');
    expect(Object.hasOwn(definition, 'watermark')).toBe(false);

    const draftDetail = await admin.get(`/api/quotations/${draftId}`);
    const draftDefinition = buildQuotationDocDefinition({
      quotation: draftDetail.body.data,
      lines: draftDetail.body.data.lines,
      settings: settingsResponse.body.data,
      customer: customerResponse.body.data,
      watermark: true,
    } as unknown as Parameters<typeof buildQuotationDocDefinition>[0]);
    expect(
      (draftDefinition as unknown as { watermark: { text: string } }).watermark.text,
    ).toBe('DRAFT');

    const accountantPdf = await accountant.agent.get(`/api/quotations/${approvedId}/pdf`);
    expect(accountantPdf.status).toBe(403);
    const otherSalesPdf = await sales2.agent.get(`/api/quotations/${approvedId}/pdf`);
    expect(otherSalesPdf.status).toBe(404);
  });

  it('sends the quotation PDF, logs the email and moves approved to sent', async () => {
    const draftId = await createDraft();
    const early = await withOrigin(
      admin.post(`/api/quotations/${draftId}/send-email`),
    ).send({
      to: ['buyer@example.com'],
      subject: 'Quotation',
      body: 'Please find attached.',
    });
    expect(early.status).toBe(422);

    const id = await approvedQuote();
    const sent = await withOrigin(
      sales1.agent.post(`/api/quotations/${id}/send-email`),
    ).send({
      to: ['buyer@example.com', 'Boss@Example.com'],
      cc: ['manager@example.com'],
      subject: 'Quotation for your requirement',
      body: 'Please find the quotation attached.',
    });
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe('SENT');
    expect(sent.body.data.sentAt).not.toBeNull();

    const logs = await admin.get(`/api/quotations/${id}/email-logs`);
    expect(logs.status).toBe(200);
    expect(logs.body.data).toHaveLength(1);
    expect(logs.body.data[0].status).toBe('SENT');
    expect(logs.body.data[0].toEmails).toEqual(['buyer@example.com', 'boss@example.com']);
    expect(logs.body.data[0].ccEmails).toEqual(['manager@example.com']);
    expect(logs.body.data[0].subject).toBe('Quotation for your requirement');
    expect(logs.body.data[0].sentById).toBe(sales1.id);
    expect(logs.body.data[0].error).toBeNull();

    const audit = await admin.get(
      `/api/audit-logs?action=QUOTATION_EMAIL_SENT&entityType=quotation&entityId=${id}`,
    );
    expect(audit.body.data.length).toBeGreaterThanOrEqual(1);

    const invalidEmail = await withOrigin(
      admin.post(`/api/quotations/${id}/send-email`),
    ).send({
      to: ['not-an-email'],
      subject: 'Bad',
      body: '',
    });
    expect(invalidEmail.status).toBe(400);

    const accountantSend = await withOrigin(
      accountant.agent.post(`/api/quotations/${id}/send-email`),
    ).send({ to: ['buyer@example.com'], subject: 'No', body: '' });
    expect(accountantSend.status).toBe(403);

    const otherSalesSend = await withOrigin(
      sales2.agent.post(`/api/quotations/${id}/send-email`),
    ).send({ to: ['buyer@example.com'], subject: 'No', body: '' });
    expect(otherSalesSend.status).toBe(404);
  });

  it('resends from a sent quotation without changing status', async () => {
    const id = await approvedQuote();
    expect((await markSent(sales1.agent, id)).status).toBe(200);
    const resent = await withOrigin(admin.post(`/api/quotations/${id}/send-email`)).send({
      to: ['buyer@example.com'],
      subject: 'Reminder',
      body: 'Following up.',
    });
    expect(resent.status).toBe(200);
    expect(resent.body.data.status).toBe('SENT');
    const logs = await admin.get(`/api/quotations/${id}/email-logs`);
    expect(logs.body.data).toHaveLength(1);
  });
});

describe('quotation expiry', () => {
  it('expires only approved and sent quotations past valid_until and audits each', async () => {
    const past = { issueDate: '2020-02-01', validUntil: '2020-02-10' };
    const future = { issueDate: '2999-01-01', validUntil: '2999-01-10' };

    const draftPast = await createDraft(sales1.agent, past);
    const pendingPast = await createDraft(sales1.agent, past);
    expect((await submit(sales1.agent, pendingPast)).status).toBe(200);
    const approvedPast = await approvedQuote(sales1.agent, past);
    const sentPast = await approvedQuote(sales1.agent, past);
    expect((await markSent(sales1.agent, sentPast)).status).toBe(200);
    const approvedFuture = await approvedQuote(sales1.agent, future);
    const sentFuture = await approvedQuote(sales1.agent, future);
    expect((await markSent(sales1.agent, sentFuture)).status).toBe(200);
    const wonPast = await approvedQuote(sales1.agent, past);
    expect((await win(sales1.agent, wonPast, { reasonId: wonReason2Id })).status).toBe(
      200,
    );
    const lostPast = await approvedQuote(sales1.agent, past);
    expect((await lose(sales1.agent, lostPast, { reasonId: lostReason2Id })).status).toBe(
      200,
    );

    const expired = await expireQuotations('2026-04-20');
    expect(expired).toBe(2);

    for (const unchanged of [
      draftPast,
      pendingPast,
      approvedFuture,
      sentFuture,
      wonPast,
      lostPast,
    ]) {
      const response = await admin.get(`/api/quotations/${unchanged}`);
      expect(response.body.data.status).not.toBe('EXPIRED');
    }

    const expiredApproved = await admin.get(`/api/quotations/${approvedPast}`);
    expect(expiredApproved.body.data.status).toBe('EXPIRED');
    expect(expiredApproved.body.data.closedAt).not.toBeNull();
    const expiredSent = await admin.get(`/api/quotations/${sentPast}`);
    expect(expiredSent.body.data.status).toBe('EXPIRED');
    expect(expiredSent.body.data.closedAt).not.toBeNull();

    const history = await admin.get(`/api/quotations/${approvedPast}/history`);
    const expiryEntry = history.body.data.find(
      (entry: { action: string }) => entry.action === 'QUOTATION_EXPIRED',
    );
    expect(expiryEntry).toBeTruthy();
    expect(expiryEntry.userId).toBeNull();
    expect(expiryEntry.before.status).toBe('APPROVED');
    expect(expiryEntry.after.status).toBe('EXPIRED');

    expect(await expireQuotations('2026-04-20')).toBe(0);

    const alreadyExpired = await withOrigin(
      admin.post(`/api/quotations/${approvedPast}/send-email`),
    ).send({ to: ['buyer@example.com'], subject: 'Still?', body: '' });
    expect(alreadyExpired.status).toBe(422);
    const current = await admin.get(`/api/quotations/${approvedPast}`);
    expect(current.body.data.status).toBe('EXPIRED');

    expect(approvedFuture).toBeGreaterThan(0);
  });
});

describe('quotation scoping, export and deletion guards', () => {
  it('keeps salespeople to their own quotations across list, detail, edit and export', async () => {
    const firstId = await createDraft(sales1.agent, { notes: 'Sales one only' });
    const secondId = await createDraft(sales2.agent, {
      notes: 'Sales two only',
      customerId: secondCustomerId,
    });

    const listOne = await sales1.agent.get('/api/quotations?pageSize=100');
    expect(listOne.status).toBe(200);
    expect(
      listOne.body.data.every((row: { ownerId: number }) => row.ownerId === sales1.id),
    ).toBe(true);
    expect(listOne.body.data.some((row: { id: number }) => row.id === firstId)).toBe(
      true,
    );
    expect(listOne.body.data.some((row: { id: number }) => row.id === secondId)).toBe(
      false,
    );

    expect((await sales1.agent.get(`/api/quotations/${secondId}`)).status).toBe(404);
    const editOther = await withOrigin(
      sales1.agent.patch(`/api/quotations/${secondId}`),
    ).send({
      notes: 'Hijack',
    });
    expect(editOther.status).toBe(404);
    const submitOther = await submit(sales1.agent, secondId);
    expect(submitOther.status).toBe(404);

    const accountantList = await accountant.agent.get('/api/quotations?pageSize=100');
    expect(accountantList.status).toBe(200);
    expect(
      accountantList.body.data.some((row: { id: number }) => row.id === firstId),
    ).toBe(true);
    const accountantDetail = await accountant.agent.get(`/api/quotations/${firstId}`);
    expect(accountantDetail.status).toBe(200);
    const accountantCreate = await createQuote(accountant.agent);
    expect(accountantCreate.status).toBe(403);
    const accountantEdit = await withOrigin(
      accountant.agent.patch(`/api/quotations/${firstId}`),
    ).send({ notes: 'No' });
    expect(accountantEdit.status).toBe(403);
    const accountantExport = await accountant.agent.get('/api/quotations/export.xlsx');
    expect(accountantExport.status).toBe(403);

    const { response: listExport, workbook } = await downloadWorkbook(
      sales1.agent,
      '/api/quotations/export.xlsx?pageSize=100',
    );
    expect(listExport.status).toBe(200);
    expect(listExport.headers['content-disposition']).toMatch(
      /quotations-\d{4}-\d{2}-\d{2}\.xlsx/,
    );
    const numbers = quotationNumbersFromWorkbook(workbook);
    expect(numbers.length).toBeGreaterThan(0);
    const sheet = workbook.getWorksheet('Quotations');
    expect(sheet?.getRow(1).font?.bold).toBe(true);
    const grandTotalColumn = sheet?.getColumn(15);
    expect(grandTotalColumn?.numFmt).toBe('#,##0.00');
    const firstDataRow = sheet?.getRow(2);
    expect(firstDataRow?.getCell(7).value).toBeInstanceOf(Date);

    const filtered = await sales1.agent.get(
      `/api/quotations/export.xlsx?q=${encodeURIComponent('Sales one only')}`,
    );
    expect(filtered.status).toBe(200);
  });

  it('filters by status, customer, owner, text and date and returns metadata', async () => {
    const id = await createDraft(manager.agent, {
      notes: 'Filter target',
      issueDate: '2035-03-01',
      validUntil: '2035-03-10',
      customerId: secondCustomerId,
    });
    expect((await submit(manager.agent, id)).status).toBe(200);
    expect((await approve(manager.agent, id)).status).toBe(200);

    const filtered = await admin.get(
      `/api/quotations?status=APPROVED&customerId=${secondCustomerId}&ownerId=${manager.id}&from=2035-03-01&to=2035-03-31&sort=-issueDate&pageSize=5`,
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body.meta.pageSize).toBe(5);
    expect(filtered.body.data.some((row: { id: number }) => row.id === id)).toBe(true);
    expect(
      filtered.body.data.every(
        (row: { status: string; customerId: number; ownerId: number }) =>
          row.status === 'APPROVED' &&
          row.customerId === secondCustomerId &&
          row.ownerId === manager.id,
      ),
    ).toBe(true);

    const textSearch = await admin.get(
      '/api/quotations?q=' + encodeURIComponent('Second Buyer'),
    );
    expect(textSearch.status).toBe(200);
    expect(textSearch.body.data.some((row: { id: number }) => row.id === id)).toBe(true);

    const otherPage = await admin.get('/api/quotations?page=999&pageSize=5');
    expect(otherPage.status).toBe(200);
    expect(otherPage.body.data).toHaveLength(0);
    expect(otherPage.body.meta.total).toBeGreaterThan(0);
  });

  it('prevents deleting customers or products linked to quotations', async () => {
    const linkedCustomer = await withOrigin(admin.post('/api/customers')).send({
      name: 'Linked Customer',
      email: 'linked@example.com',
    });
    expect(linkedCustomer.status).toBe(201);
    const linkedId = linkedCustomer.body.data.id as number;
    await createDraft(sales1.agent, { customerId: linkedId });
    const deleteCustomer = await withOrigin(admin.delete(`/api/customers/${linkedId}`));
    expect(deleteCustomer.status).toBe(422);
    expect(deleteCustomer.body.error.message).toContain('quotation');

    const linkedProduct = await withOrigin(admin.post('/api/products')).send({
      name: 'Linked Product',
      type: 'goods',
      unit: 'nos',
      hsnSac: '1001',
      unitPrice: '10',
      gstRate: 0,
    });
    expect(linkedProduct.status).toBe(201);
    await createDraft(sales1.agent, {
      lines: [{ ...baseLines[0], productId: linkedProduct.body.data.id }],
    });
    const deleteProduct = await withOrigin(
      admin.delete(`/api/products/${linkedProduct.body.data.id}`),
    );
    expect(deleteProduct.status).toBe(422);
    expect(deleteProduct.body.error.message).toContain('documents');
  });
});

describe('outcome reasons administration', () => {
  it('lets only admin manage outcome reasons and deactivates instead of deleting', async () => {
    const list = await sales1.agent.get('/api/outcome-reasons');
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThanOrEqual(13);
    expect(
      list.body.data.every(
        (row: { type: string; isActive: boolean }) =>
          ['won', 'lost'].includes(row.type) && row.isActive,
      ),
    ).toBe(true);
    const seededLabels = list.body.data.map((row: { label: string }) => row.label);
    expect(seededLabels).toEqual(
      expect.arrayContaining([
        'Price too high',
        'Chose a competitor',
        'Best price',
        'Existing relationship',
      ]),
    );

    const managerCreate = await withOrigin(
      manager.agent.post('/api/outcome-reasons'),
    ).send({
      type: 'won',
      label: 'Manager reason',
    });
    expect(managerCreate.status).toBe(403);
    const salesCreate = await withOrigin(sales1.agent.post('/api/outcome-reasons')).send({
      type: 'lost',
      label: 'Sales reason',
    });
    expect(salesCreate.status).toBe(403);

    const created = await withOrigin(admin.post('/api/outcome-reasons')).send({
      type: 'won',
      label: 'Bundle discount',
      sortOrder: 99,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.isActive).toBe(true);
    const reasonId = created.body.data.id as number;

    const updated = await withOrigin(
      admin.patch(`/api/outcome-reasons/${reasonId}`),
    ).send({
      label: 'Bundle pricing',
      isActive: false,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.label).toBe('Bundle pricing');
    expect(updated.body.data.isActive).toBe(false);

    const activeOnly = await admin.get('/api/outcome-reasons?type=won');
    expect(activeOnly.body.data.some((row: { id: number }) => row.id === reasonId)).toBe(
      false,
    );
    const all = await admin.get('/api/outcome-reasons?type=won&includeInactive=true');
    expect(all.body.data.some((row: { id: number }) => row.id === reasonId)).toBe(true);

    const quoteId = await approvedQuote();
    const inactiveUse = await win(sales1.agent, quoteId, { reasonId });
    expect(inactiveUse.status).toBe(422);

    const deactivateUsed = await withOrigin(
      admin.patch(`/api/outcome-reasons/${wonReasonId}`),
    ).send({
      isActive: false,
    });
    expect(deactivateUsed.status).toBe(200);
    const after = await admin.get(`/api/quotations/${quoteId}`);
    expect(after.status).toBe(200);

    const audit = await admin.get(
      `/api/audit-logs?entityType=outcome_reason&entityId=${reasonId}`,
    );
    expect(
      audit.body.data.some(
        (row: { action: string }) => row.action === 'OUTCOME_REASON_CREATED',
      ),
    ).toBe(true);
    expect(
      audit.body.data.some(
        (row: { action: string }) => row.action === 'OUTCOME_REASON_UPDATED',
      ),
    ).toBe(true);

    const managerUpdate = await withOrigin(
      manager.agent.patch(`/api/outcome-reasons/${wonReason2Id}`),
    ).send({
      label: 'Nope',
    });
    expect(managerUpdate.status).toBe(403);
    const missing = await withOrigin(admin.patch('/api/outcome-reasons/999999')).send({
      label: 'Missing',
    });
    expect(missing.status).toBe(404);

    await withOrigin(admin.patch(`/api/outcome-reasons/${wonReasonId}`)).send({
      isActive: true,
    });
  });
});

describe('quotation numbering concurrency', () => {
  it('allocates concurrent sequence values on separate connections without duplicates or gaps', async () => {
    const count = 10;
    const key = 'QTN';
    const fy = '2098-99';
    const pools: pg.Pool[] = [];
    try {
      const results = await Promise.all(
        Array.from({ length: count }, async () => {
          const pool = new pg.Pool({ connectionString: env.TEST_DATABASE_URL, max: 1 });
          pools.push(pool);
          const db = drizzle(pool, { schema });
          return db.transaction(async (tx) => numberSequence.next(tx, key, fy));
        }),
      );
      const sorted = [...results].sort((a, b) => a - b);
      expect(sorted).toEqual(Array.from({ length: count }, (_, index) => index + 1));
      expect(new Set(results).size).toBe(count);
    } finally {
      await Promise.all(pools.map((pool) => pool.end()));
    }
  });

  it('creates parallel quotations with unique contiguous numbers', async () => {
    const issueDate = '2041-05-01';
    const fy = financialYear(issueDate);
    const count = 5;
    const responses = await Promise.all(
      Array.from({ length: count }, () =>
        createQuote(admin, {
          issueDate,
          validUntil: '2041-05-15',
          lines: [baseLines[0]],
        }),
      ),
    );
    expect(responses.every((response) => response.status === 201)).toBe(true);
    const numbers = responses.map(
      (response) => response.body.data.quotationNumber as string,
    );
    expect(new Set(numbers).size).toBe(count);
    const suffixes = numbers
      .map((value) => Number(value.split('/').pop()))
      .sort((a, b) => a - b);
    expect(suffixes).toEqual(Array.from({ length: count }, (_, index) => index + 1));
    expect(numbers.every((value) => value.startsWith(`QTN/${fy}/`))).toBe(true);
  });
});
