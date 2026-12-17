import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';

import { createApp } from '../src/app.js';
import {
  adminAgent,
  createRoleAgent,
  withOrigin,
  type Agent,
  type RoleAgent,
} from './helpers/auth.js';

const { sendMailMock } = vi.hoisted(() => ({ sendMailMock: vi.fn() }));

vi.mock('../src/support/mail/transport.js', () => ({
  sendMail: sendMailMock,
}));

let app: Express;
let admin: Agent;
let manager: RoleAgent;
let sales: RoleAgent;
let customerId: number;
let reasonId: number;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
  manager = await createRoleAgent(app, admin, 'sales_manager', 'Failure Manager');
  sales = await createRoleAgent(app, admin, 'salesperson', 'Failure Sales');

  const customer = await withOrigin(admin.post('/api/customers')).send({
    name: 'Failure Buyer',
    email: 'failure-buyer@example.com',
  });
  expect(customer.status).toBe(201);
  customerId = customer.body.data.id as number;

  const reasons = await admin.get('/api/outcome-reasons?type=won');
  reasonId = reasons.body.data[0].id as number;
});

async function approvedQuote(): Promise<number> {
  const created = await withOrigin(sales.agent.post('/api/quotations')).send({
    customerId,
    issueDate: '2026-06-01',
    validUntil: '2026-06-15',
    placeOfSupplyStateCode: '27',
    lines: [
      {
        description: 'Consulting',
        hsnSac: '998314',
        quantity: '1',
        unit: 'hrs',
        unitPrice: '100',
        gstRate: 18,
      },
    ],
  });
  expect(created.status).toBe(201);
  const id = created.body.data.id as number;
  expect((await withOrigin(sales.agent.post(`/api/quotations/${id}/submit`))).status).toBe(200);
  expect((await withOrigin(manager.agent.post(`/api/quotations/${id}/approve`))).status).toBe(200);
  return id;
}

describe('quotation email failures', () => {
  it('logs a failed attempt, leaves status unchanged and allows retry', async () => {
    const id = await approvedQuote();
    sendMailMock.mockRejectedValueOnce(new Error('SMTP down'));

    const failed = await withOrigin(sales.agent.post(`/api/quotations/${id}/send-email`)).send({
      to: ['buyer@example.com'],
      subject: 'Quotation',
      body: 'Please find attached.',
    });
    expect(failed.status).toBe(422);
    expect(failed.body.error.message).toContain('SMTP down');

    const detail = await admin.get(`/api/quotations/${id}`);
    expect(detail.body.data.status).toBe('APPROVED');
    expect(detail.body.data.sentAt).toBeNull();

    const logs = await admin.get(`/api/quotations/${id}/email-logs`);
    expect(logs.body.data).toHaveLength(1);
    expect(logs.body.data[0].status).toBe('FAILED');
    expect(logs.body.data[0].error).toContain('SMTP down');
    expect(logs.body.data[0].toEmails).toEqual(['buyer@example.com']);

    const history = await admin.get(`/api/quotations/${id}/history`);
    expect(
      history.body.data.some(
        (entry: { action: string }) => entry.action === 'QUOTATION_EMAIL_FAILED',
      ),
    ).toBe(true);

    sendMailMock.mockResolvedValueOnce(undefined);
    const retry = await withOrigin(sales.agent.post(`/api/quotations/${id}/send-email`)).send({
      to: ['buyer@example.com'],
      subject: 'Quotation retry',
      body: 'Please find attached.',
    });
    expect(retry.status).toBe(200);
    expect(retry.body.data.status).toBe('SENT');
    expect(sendMailMock).toHaveBeenCalledTimes(2);

    const logsAfter = await admin.get(`/api/quotations/${id}/email-logs`);
    expect(logsAfter.body.data).toHaveLength(2);
    expect(logsAfter.body.data[0].status).toBe('SENT');
    expect(logsAfter.body.data[1].status).toBe('FAILED');

    const historyAfter = await admin.get(`/api/quotations/${id}/history`);
    const actions = historyAfter.body.data.map((entry: { action: string }) => entry.action);
    expect(actions).toContain('QUOTATION_EMAIL_FAILED');
    expect(actions).toContain('QUOTATION_EMAIL_SENT');

    expect(reasonId).toBeGreaterThan(0);
  });
});
