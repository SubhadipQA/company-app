import { and, count, eq, gte } from 'drizzle-orm';

import { BusinessRuleError, type UserRole } from '@company/shared';

import { users } from '../../db/schema/users.js';
import { loginAttempts } from '../../db/schema/loginAttempts.js';
import { withTx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import { hashPassword, verifyPassword } from '../../support/password.js';
import { publicUserColumns, type PublicUser } from '../../support/publicUser.js';
import {
  NotFoundError,
  RateLimitedError,
  UnauthenticatedError,
} from '../../support/errors.js';

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export async function loginUser(
  email: string,
  password: string,
  ipAddress: string,
): Promise<PublicUser> {
  const result = await withTx(async (tx) => {
    const since = new Date(Date.now() - WINDOW_MS);

    const [emailFailures] = await tx
      .select({ value: count() })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.email, email),
          eq(loginAttempts.succeeded, false),
          gte(loginAttempts.createdAt, since),
        ),
      );

    const [ipFailures] = await tx
      .select({ value: count() })
      .from(loginAttempts)
      .where(
        and(
          eq(loginAttempts.ipAddress, ipAddress),
          eq(loginAttempts.succeeded, false),
          gte(loginAttempts.createdAt, since),
        ),
      );

    if (
      Number(emailFailures?.value ?? 0) >= MAX_FAILED_ATTEMPTS ||
      Number(ipFailures?.value ?? 0) >= MAX_FAILED_ATTEMPTS
    ) {
      throw new RateLimitedError('Too many failed login attempts. Try again later.');
    }

    const [user] = await tx
      .select({ ...publicUserColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const succeeded = Boolean(
      user && user.isActive && (await verifyPassword(user.passwordHash, password)),
    );

    await tx.insert(loginAttempts).values({ email, ipAddress, succeeded });

    if (!succeeded || !user) {
      await record(tx, {
        userId: user?.id ?? null,
        action: 'LOGIN_FAILED',
        entityType: 'user',
        entityId: user?.id ?? null,
        after: { email },
        ipAddress,
      });
      return null;
    }

    const now = new Date();
    await tx
      .update(users)
      .set({ lastLoginAt: now, updatedAt: now })
      .where(eq(users.id, user.id));

    await record(tx, {
      userId: user.id,
      action: 'LOGIN',
      entityType: 'user',
      entityId: user.id,
      after: { email },
      ipAddress,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      lastLoginAt: now,
      createdAt: user.createdAt,
      updatedAt: now,
    };
  });

  if (!result) throw new UnauthenticatedError('Invalid email or password');
  return result;
}

export async function changeOwnPassword(
  userId: number,
  currentPassword: string,
  newPassword: string,
  ipAddress: string,
): Promise<PublicUser> {
  return withTx(async (tx) => {
    const [user] = await tx
      .select({ ...publicUserColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1);

    if (!user) throw new NotFoundError('User not found');

    if (!(await verifyPassword(user.passwordHash, currentPassword))) {
      throw new BusinessRuleError('Current password is incorrect');
    }

    const passwordHash = await hashPassword(newPassword);
    const now = new Date();
    await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: false, updatedAt: now })
      .where(eq(users.id, userId));

    await record(tx, {
      userId,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: userId,
      after: { email: user.email },
      ipAddress,
    });

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      isActive: user.isActive,
      mustChangePassword: false,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: now,
    };
  });
}
