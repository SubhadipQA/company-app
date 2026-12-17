import { z } from 'zod';

import { CUSTOMER_KINDS, LEAD_STATUSES } from '../enums.js';
import { GSTIN_REGEX } from '../gstin.js';
import { idParamSchema, paginationQuerySchema } from './pagination.js';

export const customerKindSchema = z.enum(CUSTOMER_KINDS);
export const leadStatusSchema = z.enum(LEAD_STATUSES);

const nameSchema = z.string().trim().min(1).max(200);
const phoneSchema = z.string().trim().max(30);
const pincodeSchema = z.union([z.literal(''), z.string().regex(/^\d{6}$/, 'Use a 6-digit pincode')]);
const emailInputSchema = z
  .union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email())])
  .optional();
const gstinInputSchema = z
  .union([z.literal(''), z.string().trim().toUpperCase().regex(GSTIN_REGEX, 'Invalid GSTIN')])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();
const panInputSchema = z
  .union([
    z.literal(''),
    z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Invalid PAN'),
  ])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();
const stateCodeInputSchema = z
  .union([z.literal(''), z.string().regex(/^\d{2}$/, 'Use a 2-digit state code')])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

export const customerListQuerySchema = paginationQuerySchema.extend({
  kind: customerKindSchema.optional(),
  leadStatus: leadStatusSchema.optional(),
  ownerId: z.coerce.number().int().positive().optional(),
  source: z.string().trim().max(100).optional(),
});

export const customerDuplicatesQuerySchema = z.object({
  email: z.string().trim().max(200).optional(),
  phone: phoneSchema.optional(),
  gstin: z.string().trim().max(20).optional(),
});

export const reassignCustomerSchema = z.object({
  ownerId: z.coerce.number().int().positive(),
});

export const createCustomerSchema = z.object({
  name: nameSchema,
  companyName: z.string().trim().max(200).optional().default(''),
  email: emailInputSchema,
  phone: phoneSchema.optional().default(''),
  gstin: gstinInputSchema,
  pan: panInputSchema,
  billingAddressLine1: z.string().trim().max(200).optional().default(''),
  billingAddressLine2: z.string().trim().max(200).optional().default(''),
  billingCity: z.string().trim().max(100).optional().default(''),
  billingStateCode: stateCodeInputSchema,
  billingPincode: pincodeSchema.optional().default(''),
  source: z.string().trim().max(100).optional().default(''),
  notes: z.string().trim().max(5000).optional().default(''),
  ownerId: z.coerce.number().int().positive().optional(),
});

export const updateCustomerSchema = z
  .object({
    name: nameSchema.optional(),
    companyName: z.string().trim().max(200).optional(),
    email: emailInputSchema,
    phone: phoneSchema.optional(),
    gstin: gstinInputSchema,
    pan: panInputSchema,
    billingAddressLine1: z.string().trim().max(200).optional(),
    billingAddressLine2: z.string().trim().max(200).optional(),
    billingCity: z.string().trim().max(100).optional(),
    billingStateCode: stateCodeInputSchema,
    billingPincode: pincodeSchema.optional(),
    source: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(5000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const customerIdParamSchema = idParamSchema;

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
export type CustomerDuplicatesQuery = z.infer<typeof customerDuplicatesQuerySchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
