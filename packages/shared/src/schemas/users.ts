import { z } from 'zod';

import { USER_ROLES } from '../enums.js';
import { idParamSchema, paginationQuerySchema } from './pagination.js';
import { emailSchema, passwordSchema } from './auth.js';

export const userRoleSchema = z.enum(USER_ROLES);

export const userListQuerySchema = paginationQuerySchema.extend({
  role: userRoleSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  role: userRoleSchema,
  password: passwordSchema,
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    email: emailSchema.optional(),
    role: userRoleSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
});

export const userIdParamSchema = idParamSchema;
