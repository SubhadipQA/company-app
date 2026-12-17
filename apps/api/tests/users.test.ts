import { beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';

import { createApp } from '../src/app.js';
import {
  adminAgent,
  createRoleAgent,
  login,
  newAgent,
  withOrigin,
  type Agent,
} from './helpers/auth.js';

let app: Express;
let admin: Agent;

beforeAll(async () => {
  app = createApp();
  admin = await adminAgent(app);
});

describe('user account control', () => {
  it('deactivates a user, destroys their sessions and blocks login', async () => {
    const user = await createRoleAgent(app, admin, 'salesperson');

    const deactivate = await withOrigin(admin.post(`/api/users/${user.id}/deactivate`));
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.isActive).toBe(false);

    const me = await user.agent.get('/api/auth/me');
    expect(me.status).toBe(401);

    const loginAgain = await login(newAgent(app), user.email, user.password);
    expect(loginAgain.status).toBe(401);
  });

  it('resets a password, destroys sessions and forces a password change', async () => {
    const user = await createRoleAgent(app, admin, 'accountant');

    const reset = await withOrigin(admin.post(`/api/users/${user.id}/reset-password`)).send({
      newPassword: 'reset-pass-1234',
    });
    expect(reset.status).toBe(200);
    expect(reset.body.data.mustChangePassword).toBe(true);

    const oldSession = await user.agent.get('/api/auth/me');
    expect(oldSession.status).toBe(401);

    const oldPasswordLogin = await login(newAgent(app), user.email, user.password);
    expect(oldPasswordLogin.status).toBe(401);

    const newPasswordLogin = await login(newAgent(app), user.email, 'reset-pass-1234');
    expect(newPasswordLogin.status).toBe(200);
    expect(newPasswordLogin.body.data.mustChangePassword).toBe(true);
  });

  it('prevents deactivating or demoting the last active Admin', async () => {
    const me = await admin.get('/api/auth/me');
    const adminId = me.body.data.id as number;

    const deactivate = await withOrigin(admin.post(`/api/users/${adminId}/deactivate`));
    expect(deactivate.status).toBe(422);
    expect(deactivate.body.error.code).toBe('BUSINESS_RULE');

    const demote = await withOrigin(admin.patch(`/api/users/${adminId}`)).send({
      role: 'salesperson',
    });
    expect(demote.status).toBe(422);
    expect(demote.body.error.code).toBe('BUSINESS_RULE');
  });

  it('lists users with pagination metadata and filters', async () => {
    const response = await admin.get('/api/users?role=admin&page=1&pageSize=10');
    expect(response.status).toBe(200);
    expect(response.body.meta.page).toBe(1);
    expect(response.body.meta.pageSize).toBe(10);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(1);
    expect(response.body.data.every((user: { role: string }) => user.role === 'admin')).toBe(
      true,
    );
  });
});
