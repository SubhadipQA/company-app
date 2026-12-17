import { describe, expect, it } from 'vitest';

import { env } from '../src/env.js';
import { createApp } from '../src/app.js';
import { changePassword, login, newAgent } from './helpers/auth.js';

const app = createApp();

describe('forced password change', () => {
  it('blocks other routes until the first login changes the password', async () => {
    const agent = newAgent(app);

    const loginResponse = await login(agent, env.SEED_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD);
    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.mustChangePassword).toBe(true);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.mustChangePassword).toBe(true);

    const blocked = await agent.get('/api/users');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const tooShort = await changePassword(agent, env.SEED_ADMIN_PASSWORD, 'short');
    expect(tooShort.status).toBe(400);
    expect(tooShort.body.error.code).toBe('VALIDATION');

    const changed = await changePassword(
      agent,
      env.SEED_ADMIN_PASSWORD,
      'admin-new-password-1',
    );
    expect(changed.status).toBe(200);
    expect(changed.body.data.mustChangePassword).toBe(false);

    const allowed = await agent.get('/api/users');
    expect(allowed.status).toBe(200);
  });
});
