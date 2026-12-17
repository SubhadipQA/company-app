import { boolean, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { states } from './states.js';

export const companySettings = pgTable(
  'company_settings',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    singleton: boolean('singleton').notNull().default(true),
    legalName: text('legal_name').notNull().default(''),
    tradeName: text('trade_name').notNull().default(''),
    gstRegistered: boolean('gst_registered').notNull().default(false),
    gstin: text('gstin'),
    pan: text('pan').notNull().default(''),
    addressLine1: text('address_line1').notNull().default(''),
    addressLine2: text('address_line2').notNull().default(''),
    city: text('city').notNull().default(''),
    stateCode: text('state_code').references(() => states.gstStateCode, {
      onDelete: 'restrict',
    }),
    pincode: text('pincode').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    website: text('website').notNull().default(''),
    logoPath: text('logo_path'),
    bankName: text('bank_name').notNull().default(''),
    accountName: text('account_name').notNull().default(''),
    accountNumber: text('account_number').notNull().default(''),
    ifsc: text('ifsc').notNull().default(''),
    upiId: text('upi_id').notNull().default(''),
    defaultQuotationValidityDays: integer('default_quotation_validity_days').notNull().default(15),
    defaultInvoiceDueDays: integer('default_invoice_due_days').notNull().default(15),
    quotationTerms: text('quotation_terms').notNull().default(''),
    invoiceTerms: text('invoice_terms').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('company_settings_singleton_idx').on(table.singleton)],
);

export type CompanySettings = typeof companySettings.$inferSelect;
export type NewCompanySettings = typeof companySettings.$inferInsert;
