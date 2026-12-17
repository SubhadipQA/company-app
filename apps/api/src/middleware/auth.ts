import type { Request, RequestHandler } from 'express';
import { eq } from 'drizzle-orm';

import { db } from '../db/client.js';
import { users } from '../db/schema/users.js';
import { getCurrentUser, setCurrentUser } from '../support/authContext.js';
import { PasswordChangeRequiredError, UnauthenticatedError } from '../support/errors.js';
import { getSessionUserId } from '../support/session.js';

async function destroySession(req: Request): Promise<void> {
  await new Promise<void>((resolve) => {
    req.session.destroy(() => resolve());
  });
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const userId = getSessionUserId(req);
    if (!userId) throw new UnauthenticatedError();

    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        mustChangePassword: users.mustChangePassword,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || !user.isActive) {
      await destroySession(req);
      throw new UnauthenticatedError();
    }

    setCurrentUser(req, user);
    next();
  } catch (error) {
    next(error);
  }
};

export const requirePasswordChangeComplete: RequestHandler = (req, _res, next) => {
  if (getCurrentUser(req).mustChangePassword) {
    next(new PasswordChangeRequiredError());
    return;
  }
  next();
};
