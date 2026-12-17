import { z } from 'zod';

import { OUTCOME_REASON_TYPES } from '../enums.js';
import { idParamSchema } from './pagination.js';

export const outcomeReasonTypeSchema = z.enum(OUTCOME_REASON_TYPES);

export const outcomeReasonListQuerySchema = z.object({
  type: outcomeReasonTypeSchema.optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createOutcomeReasonSchema = z.object({
  type: outcomeReasonTypeSchema,
  label: z.string().trim().min(1).max(200),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateOutcomeReasonSchema = z
  .object({
    label: z.string().trim().min(1).max(200).optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const outcomeReasonIdParamSchema = idParamSchema;

export type OutcomeReasonListQuery = z.infer<typeof outcomeReasonListQuerySchema>;
export type CreateOutcomeReasonInput = z.infer<typeof createOutcomeReasonSchema>;
export type UpdateOutcomeReasonInput = z.infer<typeof updateOutcomeReasonSchema>;
