import { z } from 'zod';

import { GSTIN_REGEX } from '../gstin.js';

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const companySettingsUpdateSchema = z
  .object({
    legalName: z.string().trim().min(1).max(200).optional(),
    tradeName: optionalText(200),
    gstRegistered: z.boolean().optional(),
    gstin: z
      .union([z.literal(''), z.string().trim().toUpperCase().regex(GSTIN_REGEX)])
      .transform((value) => (value === '' ? null : value))
      .nullable()
      .optional(),
    pan: z
      .union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/)])
      .transform((value) => (value === '' ? '' : value))
      .optional(),
    addressLine1: optionalText(200),
    addressLine2: optionalText(200),
    city: optionalText(100),
    stateCode: z
      .union([z.literal(''), z.string().regex(/^\d{2}$/), z.null()])
      .transform((value) => (value === '' ? null : value))
      .optional(),
    pincode: z
      .union([z.literal(''), z.string().regex(/^\d{6}$/)])
      .transform((value) => (value === '' ? '' : value))
      .optional(),
    email: z.union([z.literal(''), z.string().trim().toLowerCase().pipe(z.email())]).optional(),
    phone: optionalText(30),
    website: z.union([z.literal(''), z.url()]).optional(),
    bankName: optionalText(120),
    accountName: optionalText(120),
    accountNumber: optionalText(40),
    ifsc: z
      .union([z.literal(''), z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/)])
      .transform((value) => (value === '' ? '' : value))
      .optional(),
    upiId: optionalText(120),
    defaultQuotationValidityDays: z.coerce.number().int().min(0).max(365).optional(),
    defaultInvoiceDueDays: z.coerce.number().int().min(0).max(365).optional(),
    quotationTerms: optionalText(5000),
    invoiceTerms: optionalText(5000),
  })
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');
