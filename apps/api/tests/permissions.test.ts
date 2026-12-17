import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import type { UserRole } from '@company/shared';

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
const agents: Partial<Record<UserRole, Agent>> = {};

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
  agents.admin = admin;

  for (const role of ['sales_manager', 'salesperson', 'accountant'] as const) {
    const created: RoleAgent = await createRoleAgent(app, admin, role);
    agents[role] = created.agent;
  }
});

describe('role permission matrix', () => {
  const roles: UserRole[] = ['admin', 'sales_manager', 'salesperson', 'accountant'];

  const cases: Array<{
    name: string;
    method: 'get' | 'post' | 'patch';
    path: string;
    body?: Record<string, unknown>;
    allowed: UserRole[];
    successStatus: number;
  }> = [
    { name: 'list users', method: 'get', path: '/api/users', allowed: ['admin'], successStatus: 200 },
    {
      name: 'create user',
      method: 'post',
      path: '/api/users',
      body: {
        name: 'Matrix User',
        email: 'matrix-user@example.com',
        role: 'salesperson',
        password: 'matrix-pass-123',
      },
      allowed: ['admin'],
      successStatus: 201,
    },
    {
      name: 'read settings',
      method: 'get',
      path: '/api/settings',
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'edit settings',
      method: 'patch',
      path: '/api/settings',
      body: { legalName: 'Matrix Co' },
      allowed: ['admin'],
      successStatus: 200,
    },
    {
      name: 'read audit logs',
      method: 'get',
      path: '/api/audit-logs',
      allowed: ['admin'],
      successStatus: 200,
    },
    {
      name: 'export audit logs',
      method: 'get',
      path: '/api/audit-logs/export.xlsx',
      allowed: ['admin'],
      successStatus: 200,
    },
    { name: 'read states', method: 'get', path: '/api/states', allowed: roles, successStatus: 200 },
    {
      name: 'list customers',
      method: 'get',
      path: '/api/customers',
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'create customer',
      method: 'post',
      path: '/api/customers',
      body: { name: 'Matrix Customer' },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 201,
    },
    {
      name: 'export customers',
      method: 'get',
      path: '/api/customers/export.xlsx',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 200,
    },
    {
      name: 'convert customer',
      method: 'post',
      path: '/api/customers/999999/convert',
      allowed: ['admin', 'sales_manager'],
      successStatus: 404,
    },
    {
      name: 'list products',
      method: 'get',
      path: '/api/products',
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'create product',
      method: 'post',
      path: '/api/products',
      body: {
        name: 'Matrix Product',
        type: 'service',
        unit: 'service',
        unitPrice: '100.00',
        gstRate: 18,
      },
      allowed: ['admin', 'sales_manager'],
      successStatus: 201,
    },
    {
      name: 'export products',
      method: 'get',
      path: '/api/products/export.xlsx',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 200,
    },
    {
      name: 'list quotations',
      method: 'get',
      path: '/api/quotations',
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'export quotations',
      method: 'get',
      path: '/api/quotations/export.xlsx',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 200,
    },
    {
      name: 'read quotation',
      method: 'get',
      path: '/api/quotations/999999',
      allowed: roles,
      successStatus: 404,
    },
    {
      name: 'create quotation',
      method: 'post',
      path: '/api/quotations',
      body: { customerId: 999999, lines: [] },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 422,
    },
    {
      name: 'edit quotation',
      method: 'patch',
      path: '/api/quotations/999999',
      body: { notes: 'Matrix edit' },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'approve quotation',
      method: 'post',
      path: '/api/quotations/999999/approve',
      allowed: ['admin', 'sales_manager'],
      successStatus: 404,
    },
    {
      name: 'reject quotation',
      method: 'post',
      path: '/api/quotations/999999/reject',
      body: { comment: 'Matrix reject' },
      allowed: ['admin', 'sales_manager'],
      successStatus: 404,
    },
    {
      name: 'mark quotation sent',
      method: 'post',
      path: '/api/quotations/999999/mark-sent',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'send quotation email',
      method: 'post',
      path: '/api/quotations/999999/send-email',
      body: { to: ['buyer@example.com'], subject: 'Matrix', body: '' },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'win quotation',
      method: 'post',
      path: '/api/quotations/999999/win',
      body: { reasonId: 1 },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'lose quotation',
      method: 'post',
      path: '/api/quotations/999999/lose',
      body: { reasonId: 1 },
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'reopen quotation',
      method: 'post',
      path: '/api/quotations/999999/reopen',
      allowed: ['admin', 'sales_manager'],
      successStatus: 404,
    },
    {
      name: 'revise quotation',
      method: 'post',
      path: '/api/quotations/999999/revise',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'download quotation PDF',
      method: 'get',
      path: '/api/quotations/999999/pdf',
      allowed: ['admin', 'sales_manager', 'salesperson'],
      successStatus: 404,
    },
    {
      name: 'quotation email logs',
      method: 'get',
      path: '/api/quotations/999999/email-logs',
      allowed: roles,
      successStatus: 404,
    },
    {
      name: 'quotation history',
      method: 'get',
      path: '/api/quotations/999999/history',
      allowed: roles,
      successStatus: 404,
    },
    {
      name: 'calculate quotation totals',
      method: 'post',
      path: '/api/quotations/calculate',
      body: { lines: [] },
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'list outcome reasons',
      method: 'get',
      path: '/api/outcome-reasons',
      allowed: roles,
      successStatus: 200,
    },
    {
      name: 'create outcome reason',
      method: 'post',
      path: '/api/outcome-reasons',
      body: { type: 'won', label: 'Matrix reason' },
      allowed: ['admin'],
      successStatus: 201,
    },
    {
      name: 'update outcome reason',
      method: 'patch',
      path: '/api/outcome-reasons/999999',
      body: { label: 'Missing' },
      allowed: ['admin'],
      successStatus: 404,
    },
  ];

  for (const role of roles) {
    for (const testCase of cases) {
      it(`${role}: ${testCase.name}`, async () => {
        const agent = agents[role];
        if (!agent) throw new Error(`Missing agent for ${role}`);

        const request =
          testCase.method === 'get'
            ? agent.get(testCase.path)
            : withOrigin(agent[testCase.method](testCase.path)).send(testCase.body ?? {});

        const response = await request;
        if (testCase.allowed.includes(role)) {
          expect(response.status).toBe(testCase.successStatus);
        } else {
          expect(response.status).toBe(403);
          expect(response.body.error.code).toBe('FORBIDDEN');
        }
      });
    }
  }

  it('returns the current role from /api/auth/me for every role', async () => {
    for (const role of roles) {
      const agent = agents[role];
      if (!agent) throw new Error(`Missing agent for ${role}`);
      const response = await agent.get('/api/auth/me');
      expect(response.status).toBe(200);
      expect(response.body.data.role).toBe(role);
    }
  });
});
