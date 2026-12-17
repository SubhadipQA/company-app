import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import { createApp } from '../src/app.js';
import { pool } from '../src/db/client.js';
import { adminAgent, withOrigin, type Agent } from './helpers/auth.js';

let app: Express;
let admin: Agent;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
});

describe('company settings', () => {
  it('saves valid GST settings and normalises the GSTIN', async () => {
    const response = await withOrigin(admin.patch('/api/settings')).send({
      legalName: 'Acme Pvt Ltd',
      gstRegistered: true,
      gstin: '27aapfu0939f1zv',
      stateCode: '27',
    });
    expect(response.status).toBe(200);
    expect(response.body.data.gstRegistered).toBe(true);
    expect(response.body.data.gstin).toBe('27AAPFU0939F1ZV');
    expect(response.body.data.legalName).toBe('Acme Pvt Ltd');
  });

  it('rejects an invalid GSTIN format with a validation error', async () => {
    const response = await withOrigin(admin.patch('/api/settings')).send({
      gstin: 'NOT-A-GSTIN',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION');
  });

  it('rejects a GSTIN whose prefix does not match the state code', async () => {
    const response = await withOrigin(admin.patch('/api/settings')).send({
      gstin: '27AAPFU0939F1ZV',
      stateCode: '29',
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('BUSINESS_RULE');
  });

  it('requires a GSTIN and state code when GST registered', async () => {
    const response = await withOrigin(admin.patch('/api/settings')).send({
      gstRegistered: true,
      gstin: null,
    });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('BUSINESS_RULE');
  });

  it('seeds the GST state list', async () => {
    const response = await admin.get('/api/states');
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(37);
    expect(response.body.data).toContainEqual({ gstStateCode: '27', name: 'Maharashtra' });
  });

  it('writes the settings change to the audit log', async () => {
    const response = await admin.get('/api/audit-logs?action=SETTINGS_UPDATED');
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
    expect(response.body.data[0].after.legalName).toBeDefined();
  });
});

describe('audit log immutability', () => {
  it('blocks UPDATE and DELETE on audit_logs at the database level', async () => {
    const result = await pool.query<{ id: number }>(
      'select id from audit_logs order by id desc limit 1',
    );
    const id = result.rows[0]?.id;
    expect(id).toBeDefined();

    await expect(
      pool.query('update audit_logs set action = $1 where id = $2', ['TAMPERED', id]),
    ).rejects.toThrow(/append-only/);
    await expect(pool.query('delete from audit_logs where id = $1', [id])).rejects.toThrow(
      /append-only/,
    );
  });
});
