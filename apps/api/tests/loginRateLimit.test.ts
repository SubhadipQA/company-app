import { describe, expect, it } from 'vitest';

import { env } from '../src/env.js';
import { createApp } from '../src/app.js';
import { login, newAgent } from './helpers/auth.js';

const app = createApp();

describe('login rate limit', () => {
  it('blocks the sixth attempt after five failures in 15 minutes', async () => {
    const agent = newAgent(app);

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await login(agent, env.SEED_ADMIN_EMAIL, `wrong-password-${attempt}`);
      expect(response.status).toBe(401);
    }

    const blocked = await login(agent, env.SEED_ADMIN_EMAIL, env.SEED_ADMIN_PASSWORD);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
  });
});
