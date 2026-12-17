import { describe, expect, it } from 'vitest';

import { env } from '../src/env.js';
import { createApp } from '../src/app.js';
import { adminAgent, login, newAgent, withOrigin } from './helpers/auth.js';

const app = createApp();

describe('login and logout', () => {
  it('returns the same error for an unknown email and a wrong password', async () => {
    const agent = newAgent(app);
    const unknown = await login(agent, 'nobody@example.com', 'whatever-pass-123');
    const wrong = await login(agent, env.SEED_ADMIN_EMAIL, 'wrong-password-123');

    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error.message).toBe('Invalid email or password');
    expect(wrong.body.error.message).toBe('Invalid email or password');
  });

  it('creates a session and destroys it on logout', async () => {
    const agent = await adminAgent(app);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe('admin');

    const logout = await withOrigin(agent.post('/api/auth/logout'));
    expect(logout.status).toBe(204);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });
});
