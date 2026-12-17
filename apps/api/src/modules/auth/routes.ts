import { Router, type Request } from 'express';

import { changePasswordSchema, loginSchema } from '@company/shared';

import { getCurrentUser } from '../../support/authContext.js';
import { requestIp } from '../../support/audit.js';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { getValidated } from '../../middleware/validate.js';
import { SESSION_COOKIE_NAME, setSessionUserId } from '../../support/session.js';
import { changeOwnPassword, loginUser } from './service.js';

function regenerateSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => (error ? reject(error) : resolve()));
  });
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save((error) => (error ? reject(error) : resolve()));
  });
}

function destroySession(req: Request): Promise<void> {
  return new Promise((resolve) => {
    req.session.destroy(() => resolve());
  });
}

export const authRouter: Router = Router();

authRouter.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = getValidated(req).body as { email: string; password: string };
  const user = await loginUser(email, password, requestIp(req));

  await regenerateSession(req);
  setSessionUserId(req, user.id);
  await saveSession(req);

  res.status(200).json({ data: user });
});

authRouter.post('/logout', async (req, res) => {
  await destroySession(req);
  res.clearCookie(SESSION_COOKIE_NAME);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ data: getCurrentUser(req) });
});

authRouter.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  async (req, res) => {
    const user = getCurrentUser(req);
    const { currentPassword, newPassword } = getValidated(req).body as {
      currentPassword: string;
      newPassword: string;
    };

    const updated = await changeOwnPassword(user.id, currentPassword, newPassword, requestIp(req));

    await regenerateSession(req);
    setSessionUserId(req, updated.id);
    await saveSession(req);

    res.status(200).json({ data: updated });
  },
);
