import request from 'supertest';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { createApp } from '../src/app.js';
import { pool } from '../src/db/client.js';
import { env } from '../src/env.js';

const app = createApp();

afterAll(async () => {
  await pool.end();
});

describe('GET /healthz', () => {
  it('returns OK when the database is reachable', async () => {
    const response = await request(app).get('/healthz');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', database: 'ok' });
  });

  it('fails with 503 when the database is down', async () => {
    const spy = vi.spyOn(pool, 'query').mockRejectedValueOnce(new Error('database down'));
    const response = await request(app).get('/healthz');
    spy.mockRestore();

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error', database: 'unavailable' });
  });
});

describe('API middleware', () => {
  it('returns the standard error shape for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
        details: {},
      },
    });
  });

  it('rejects non-GET requests from a different origin', async () => {
    const response = await request(app)
      .post('/api/does-not-exist')
      .set('Origin', 'https://evil.example')
      .send({});
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('allows same-origin non-GET requests through to routing', async () => {
    const response = await request(app)
      .post('/api/does-not-exist')
      .set('Origin', env.APP_URL)
      .send({});
    expect(response.status).toBe(404);
  });

  it('maps malformed JSON to a validation error', async () => {
    const response = await request(app)
      .post('/api/does-not-exist')
      .set('Origin', env.APP_URL)
      .set('Content-Type', 'application/json')
      .send('{not-json');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION');
  });
});
