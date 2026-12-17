import { and, count, eq, ne, sql } from 'drizzle-orm';
import type { z } from 'zod';

import { BusinessRuleError, type createUserSchema, type updateUserSchema } from '@company/shared';

import { users } from '../../db/schema/users.js';
import { withTx, type Tx } from '../../db/withTx.js';
import { record } from '../../support/audit.js';
import { NotFoundError } from '../../support/errors.js';
import { hashPassword } from '../../support/password.js';
import { publicUserColumns, type PublicUser } from '../../support/publicUser.js';
import { deleteUserSessions } from '../../support/userSessions.js';

type CreateUserInput = z.infer<typeof createUserSchema>;
type UpdateUserInput = z.infer<typeof updateUserSchema>;

function userSnapshot(user: typeof users.$inferSelect) {
  return {
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
  };
}

async function countOtherActiveAdmins(tx: Tx, excludeUserId: number): Promise<number> {
  const [row] = await tx
    .select({ value: count() })
    .from(users)
    .where(
      and(eq(users.role, 'admin'), eq(users.isActive, true), ne(users.id, excludeUserId)),
    );
  return Number(row?.value ?? 0);
}

export async function createUser(
  actorId: number,
  input: CreateUserInput,
  ipAddress: string,
): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password);

  return withTx(async (tx) => {
    const [existing] = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${input.email}`)
      .limit(1);
    if (existing) throw new BusinessRuleError('Email is already in use');

    const [created] = await tx
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        role: input.role,
        passwordHash,
        createdById: actorId,
      })
      .returning(publicUserColumns);

    if (!created) throw new Error('Failed to create user');

    await record(tx, {
      userId: actorId,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: created.id,
      after: created,
      ipAddress,
    });

    return created;
  });
}

export async function updateUser(
  actorId: number,
  userId: number,
  input: UpdateUserInput,
  ipAddress: string,
): Promise<PublicUser> {
  return withTx(async (tx) => {
    const [target] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1);
    if (!target) throw new NotFoundError('User not found');

    if (input.email) {
      const [existing] = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(sql`lower(${users.email}) = ${input.email}`, ne(users.id, userId)))
        .limit(1);
      if (existing) throw new BusinessRuleError('Email is already in use');
    }

    if (
      target.role === 'admin' &&
      target.isActive &&
      input.role !== undefined &&
      input.role !== 'admin'
    ) {
      const others = await countOtherActiveAdmins(tx, userId);
      if (others === 0) {
        throw new BusinessRuleError('The last active Admin cannot be demoted');
      }
    }

    const [updated] = await tx
      .update(users)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning(publicUserColumns);
    if (!updated) throw new Error('Failed to update user');

    await record(tx, {
      userId: actorId,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: userId,
      before: userSnapshot(target),
      after: updated,
      ipAddress,
    });

    return updated;
  });
}

export async function setUserActive(
  actorId: number,
  userId: number,
  isActive: boolean,
  ipAddress: string,
): Promise<PublicUser> {
  return withTx(async (tx) => {
    const [target] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1);
    if (!target) throw new NotFoundError('User not found');

    if (target.isActive === isActive) {
      return {
        id: target.id,
        name: target.name,
        email: target.email,
        role: target.role,
        isActive: target.isActive,
        mustChangePassword: target.mustChangePassword,
        lastLoginAt: target.lastLoginAt,
        createdAt: target.createdAt,
        updatedAt: target.updatedAt,
      };
    }

    if (!isActive && target.role === 'admin' && target.isActive) {
      const others = await countOtherActiveAdmins(tx, userId);
      if (others === 0) {
        throw new BusinessRuleError('The last active Admin cannot be deactivated');
      }
    }

    const [updated] = await tx
      .update(users)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning(publicUserColumns);
    if (!updated) throw new Error('Failed to update user');

    if (!isActive) {
      await deleteUserSessions(tx, userId);
    }

    await record(tx, {
      userId: actorId,
      action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      entityType: 'user',
      entityId: userId,
      before: { isActive: target.isActive },
      after: { isActive },
      ipAddress,
    });

    return updated;
  });
}

export async function resetUserPassword(
  actorId: number,
  userId: number,
  newPassword: string,
  ipAddress: string,
): Promise<PublicUser> {
  const passwordHash = await hashPassword(newPassword);

  return withTx(async (tx) => {
    const [target] = await tx
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
      .limit(1);
    if (!target) throw new NotFoundError('User not found');

    const [updated] = await tx
      .update(users)
      .set({ passwordHash, mustChangePassword: true, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning(publicUserColumns);
    if (!updated) throw new Error('Failed to reset password');

    await deleteUserSessions(tx, userId);

    await record(tx, {
      userId: actorId,
      action: 'PASSWORD_RESET',
      entityType: 'user',
      entityId: userId,
      after: { email: target.email, mustChangePassword: true },
      ipAddress,
    });

    return updated;
  });
}
