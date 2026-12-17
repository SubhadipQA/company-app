import { Router } from 'express';
import type { z } from 'zod';

import {
  createUserSchema,
  resetPasswordSchema,
  updateUserSchema,
  userIdParamSchema,
  userListQuerySchema,
} from '@company/shared';

import { requestIp } from '../../support/audit.js';
import { getCurrentUser } from '../../support/authContext.js';
import { authorize } from '../../middleware/authorize.js';
import { validate, getValidated } from '../../middleware/validate.js';
import { getPublicUser, listUsers } from './queries.js';
import { createUser, resetUserPassword, setUserActive, updateUser } from './service.js';

type CreateUserInput = z.infer<typeof createUserSchema>;
type UpdateUserInput = z.infer<typeof updateUserSchema>;
type UserListQuery = z.infer<typeof userListQuerySchema>;

export const usersRouter: Router = Router();

usersRouter.get(
  '/',
  authorize('users.manage'),
  validate({ query: userListQuerySchema }),
  async (req, res) => {
    const query = getValidated(req).query as UserListQuery;
    const result = await listUsers(query);
    res.status(200).json({
      data: result.data,
      meta: { page: query.page, pageSize: query.pageSize, total: result.total },
    });
  },
);

usersRouter.post(
  '/',
  authorize('users.manage'),
  validate({ body: createUserSchema }),
  async (req, res) => {
    const input = getValidated(req).body as CreateUserInput;
    const created = await createUser(getCurrentUser(req).id, input, requestIp(req));
    res.status(201).json({ data: created });
  },
);

usersRouter.get(
  '/:id',
  authorize('users.manage'),
  validate({ params: userIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    res.status(200).json({ data: await getPublicUser(id) });
  },
);

usersRouter.patch(
  '/:id',
  authorize('users.manage'),
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const input = getValidated(req).body as UpdateUserInput;
    const updated = await updateUser(getCurrentUser(req).id, id, input, requestIp(req));
    res.status(200).json({ data: updated });
  },
);

usersRouter.post(
  '/:id/deactivate',
  authorize('users.manage'),
  validate({ params: userIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await setUserActive(
      getCurrentUser(req).id,
      id,
      false,
      requestIp(req),
    );
    res.status(200).json({ data: updated });
  },
);

usersRouter.post(
  '/:id/activate',
  authorize('users.manage'),
  validate({ params: userIdParamSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const updated = await setUserActive(
      getCurrentUser(req).id,
      id,
      true,
      requestIp(req),
    );
    res.status(200).json({ data: updated });
  },
);

usersRouter.post(
  '/:id/reset-password',
  authorize('users.manage'),
  validate({ params: userIdParamSchema, body: resetPasswordSchema }),
  async (req, res) => {
    const { id } = getValidated(req).params as { id: number };
    const { newPassword } = getValidated(req).body as { newPassword: string };
    const updated = await resetUserPassword(
      getCurrentUser(req).id,
      id,
      newPassword,
      requestIp(req),
    );
    res.status(200).json({ data: updated });
  },
);
