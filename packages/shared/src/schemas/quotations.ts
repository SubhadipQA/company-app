import { z } from 'zod';

import { QUOTATION_STATUSES } from '../enums.js';
import { dateStrSchema, idParamSchema, paginationQuerySchema } from './pagination.js';
import { moneyStr, qtyStr } from './common.js';
import { gstRateSchema, productUnitSchema } from './products.js';

export const quotationStatusSchema = z.enum(QUOTATION_STATUSES);

const stateCodeSchema = z
  .union([z.literal(''), z.string().regex(/^\d{2}$/, 'Use a 2-digit state code')])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const productIdSchema = z.union([z.literal(''), z.coerce.number().int().positive()]).transform(
  (value) => (value === '' ? null : value),
).nullable().optional();

const nonNegativeMoney = moneyStr.refine((value) => !value.startsWith('-'), 'Must not be negative');

export const quotationLineInputSchema = z.object({
  productId: productIdSchema,
  description: z.string().trim().min(1).max(500),
  hsnSac: z.string().trim().max(20).optional().default(''),
  quantity: qtyStr.refine((value) => !value.startsWith('-'), 'Must not be negative'),
  unit: productUnitSchema,
  unitPrice: nonNegativeMoney,
  gstRate: gstRateSchema,
});

export const quotationListQuerySchema = paginationQuerySchema.extend({
  status: quotationStatusSchema.optional(),
  customerId: z.coerce.number().int().positive().optional(),
  ownerId: z.coerce.number().int().positive().optional(),
  from: dateStrSchema.optional(),
  to: dateStrSchema.optional(),
});

export const createQuotationSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  issueDate: dateStrSchema.optional(),
  validUntil: dateStrSchema.optional(),
  placeOfSupplyStateCode: stateCodeSchema,
  terms: z.string().trim().max(5000).optional().default(''),
  notes: z.string().trim().max(5000).optional().default(''),
  lines: z.array(quotationLineInputSchema).max(200).optional().default([]),
});

export const updateQuotationSchema = z
  .object({
    customerId: z.coerce.number().int().positive().optional(),
    issueDate: dateStrSchema.optional(),
    validUntil: dateStrSchema.optional(),
    placeOfSupplyStateCode: stateCodeSchema,
    terms: z.string().trim().max(5000).optional(),
    notes: z.string().trim().max(5000).optional(),
    lines: z.array(quotationLineInputSchema).max(200).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const rejectQuotationSchema = z.object({
  comment: z.string().trim().min(1, 'Rejection comment is required').max(2000),
});

export const closeQuotationSchema = z.object({
  reasonId: z.union([z.coerce.number().int().positive(), z.null()]).optional(),
  note: z.string().trim().max(2000).optional().default(''),
  competitorName: z
    .union([z.literal(''), z.string().trim().max(200)])
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional(),
  outcomeValue: nonNegativeMoney.nullable().optional(),
});

export const sendQuotationEmailSchema = z.object({
  to: z.array(z.string().trim().toLowerCase().pipe(z.email())).min(1).max(20),
  cc: z.array(z.string().trim().toLowerCase().pipe(z.email())).max(20).optional().default([]),
  subject: z.string().trim().min(1).max(300),
  body: z.string().max(10000).optional().default(''),
});

export const calculateQuotationSchema = z.object({
  placeOfSupplyStateCode: stateCodeSchema,
  lines: z.array(quotationLineInputSchema).max(200),
});

export const quotationPdfQuerySchema = z.object({
  draft: z
    .enum(['1', 'true'])
    .optional()
    .transform((value) => value !== undefined),
});

export const quotationIdParamSchema = idParamSchema;

export type QuotationLineInput = z.infer<typeof quotationLineInputSchema>;
export type QuotationListQuery = z.infer<typeof quotationListQuerySchema>;
export type CreateQuotationInput = z.infer<typeof createQuotationSchema>;
export type UpdateQuotationInput = z.infer<typeof updateQuotationSchema>;
export type RejectQuotationInput = z.infer<typeof rejectQuotationSchema>;
export type CloseQuotationInput = z.infer<typeof closeQuotationSchema>;
export type SendQuotationEmailInput = z.infer<typeof sendQuotationEmailSchema>;
export type CalculateQuotationInput = z.infer<typeof calculateQuotationSchema>;
