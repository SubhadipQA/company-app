import express, { type Express } from 'express';
import helmet from 'helmet';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';

import { env } from './env.js';
import { pool } from './db/client.js';
import { errorHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { NotFoundError } from './support/errors.js';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.currentPassword',
  'req.body.newPassword',
  'req.body.SMTP_PASS',
  '*.password',
  '*.token',
  '*.secret',
  '*.sessionId',
  '*.session_id',
];

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');

  const logger = pino({
    level:
      env.NODE_ENV === 'test'
        ? 'silent'
        : env.NODE_ENV === 'development'
          ? 'debug'
          : 'info',
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
  });

  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      autoLogging: env.NODE_ENV !== 'test',
    }),
  );
  app.use(originCheck(env.APP_URL));
  app.use(express.json({ limit: '100kb', type: 'application/json' }));

  app.get('/healthz', async (_req, res) => {
    try {
      await pool.query('select 1');
      res.status(200).json({ status: 'ok', database: 'ok' });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable' });
    }
  });

  app.use((_req, _res, next) => {
    next(new NotFoundError('Route not found'));
  });

  app.use(errorHandler);

  return app;
}
