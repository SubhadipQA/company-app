import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { pino } from 'pino';
import { pinoHttp } from 'pino-http';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';

import { env } from './env.js';
import { pool } from './db/client.js';
import { errorHandler } from './middleware/errorHandler.js';
import { originCheck } from './middleware/originCheck.js';
import { NotFoundError } from './support/errors.js';
import { requireAuth, requirePasswordChangeComplete } from './middleware/auth.js';
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_MS } from './support/session.js';
import { authRouter } from './modules/auth/routes.js';
import { usersRouter } from './modules/users/routes.js';
import { settingsRouter } from './modules/settings/routes.js';
import { logosDir } from './modules/settings/logoUpload.js';
import { statesRouter } from './modules/states/routes.js';
import { auditRouter } from './modules/audit/routes.js';
import { customersRouter } from './modules/customers/routes.js';
import { productsRouter } from './modules/products/routes.js';
import { quotationsRouter } from './modules/quotations/routes.js';
import { outcomeReasonsRouter } from './modules/outcomeReasons/routes.js';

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
  app.set('trust proxy', 1);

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

  const PgSessionStore = connectPgSimple(session);
  app.use(
    session({
      name: SESSION_COOKIE_NAME,
      secret: env.SESSION_SECRET,
      store: new PgSessionStore({ pool, tableName: 'session', createTableIfMissing: false }),
      resave: false,
      saveUninitialized: false,
      rolling: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: SESSION_MAX_AGE_MS,
      },
    }),
  );

  app.use('/uploads', express.static(logosDir, { index: false, fallthrough: true }));

  app.use('/api/auth', authRouter);

  const apiRouter = Router();
  apiRouter.use('/users', usersRouter);
  apiRouter.use('/settings', settingsRouter);
  apiRouter.use('/states', statesRouter);
  apiRouter.use('/audit-logs', auditRouter);
  apiRouter.use('/customers', customersRouter);
  apiRouter.use('/products', productsRouter);
  apiRouter.use('/quotations', quotationsRouter);
  apiRouter.use('/outcome-reasons', outcomeReasonsRouter);

  app.use('/api', requireAuth, requirePasswordChangeComplete, apiRouter);

  app.use((_req, _res, next) => {
    next(new NotFoundError('Route not found'));
  });

  app.use(errorHandler);

  return app;
}
