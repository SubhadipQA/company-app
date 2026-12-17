import { z } from 'zod';

import { GST_RATES, PRODUCT_TYPES, PRODUCT_UNITS } from '../enums.js';
import { idParamSchema, paginationQuerySchema } from './pagination.js';
import { moneyStr } from './common.js';

export const productTypeSchema = z.enum(PRODUCT_TYPES);
export const productUnitSchema = z.enum(PRODUCT_UNITS);
export const gstRateSchema = z.union([
  z.literal(GST_RATES[0]),
  z.literal(GST_RATES[1]),
  z.literal(GST_RATES[2]),
  z.literal(GST_RATES[3]),
  z.literal(GST_RATES[4]),
]);

const productNameSchema = z.string().trim().min(1).max(200);
const hsnSacSchema = z.string().trim().max(20);
const descriptionSchema = z.string().trim().max(2000);
const skuInputSchema = z
  .union([z.literal(''), z.string().trim().max(100)])
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

export const productListQuerySchema = paginationQuerySchema.extend({
  type: productTypeSchema.optional(),
  isActive: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const createProductSchema = z.object({
  name: productNameSchema,
  type: productTypeSchema,
  sku: skuInputSchema,
  hsnSac: hsnSacSchema.optional().default(''),
  unit: productUnitSchema,
  unitPrice: moneyStr,
  gstRate: gstRateSchema,
  description: descriptionSchema.optional().default(''),
});

export const updateProductSchema = z
  .object({
    name: productNameSchema.optional(),
    type: productTypeSchema.optional(),
    sku: skuInputSchema,
    hsnSac: hsnSacSchema.optional(),
    unit: productUnitSchema.optional(),
    unitPrice: moneyStr.optional(),
    gstRate: gstRateSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export const productIdParamSchema = idParamSchema;

export type ProductListQuery = z.infer<typeof productListQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
