import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import { createApp } from '../src/app.js';
import { adminAgent, createRoleAgent, withOrigin, type Agent } from './helpers/auth.js';

let app: Express;
let admin: Agent;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);

  const created = await createRoleAgent(app, admin, 'salesperson', 'Audit Target');
  await withOrigin(admin.patch(`/api/users/${created.id}`)).send({ name: 'Audit Target Renamed' });
});

describe('audit log viewer and export', () => {
  it('lists audit entries with filters', async () => {
    const response = await admin.get('/api/audit-logs?action=USER_CREATED&entityType=user');
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.data[0].action).toBe('USER_CREATED');
    expect(response.body.data[0].userName).toBe('Admin');
  });

  it('filters by entity id and shows before/after values', async () => {
    const created = await createRoleAgent(app, admin, 'salesperson', 'History User');
    const update = await withOrigin(admin.patch(`/api/users/${created.id}`)).send({
      name: 'History User Updated',
    });
    expect(update.status).toBe(200);

    const response = await admin.get(
      `/api/audit-logs?entityType=user&entityId=${created.id}&action=USER_UPDATED`,
    );
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBe(1);
    expect(response.body.data[0].before.name).toBe('History User');
    expect(response.body.data[0].after.name).toBe('History User Updated');
  });

  it('exports the filtered log to an xlsx file', async () => {
    const response = await admin.get('/api/audit-logs/export.xlsx?action=USER_CREATED');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(Number(response.headers['content-length'])).toBeGreaterThan(0);
  });
});
