import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { OUTCOME_REASON_TYPES, QUOTATION_STATUSES } from '@company/shared';

import { customers } from './customers.js';
import { productUnitEnum, products } from './products.js';
import { states } from './states.js';
import { users } from './users.js';

export const quotationStatusEnum = pgEnum('quotation_status', QUOTATION_STATUSES);
export const outcomeReasonTypeEnum = pgEnum('outcome_reason_type', OUTCOME_REASON_TYPES);

export const outcomeReasons = pgTable(
  'outcome_reasons',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    type: outcomeReasonTypeEnum('type').notNull(),
    label: text('label').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('outcome_reasons_type_idx').on(table.type),
    index('outcome_reasons_is_active_idx').on(table.isActive),
  ],
);

export const quotations = pgTable(
  'quotations',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    quotationNumber: text('quotation_number').notNull(),
    revision: integer('revision').notNull().default(1),
    rootQuotationId: integer('root_quotation_id').references((): AnyPgColumn => quotations.id, {
      onDelete: 'restrict',
    }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    status: quotationStatusEnum('status').notNull().default('DRAFT'),
    issueDate: date('issue_date', { mode: 'string' }).notNull(),
    validUntil: date('valid_until', { mode: 'string' }).notNull(),
    placeOfSupplyStateCode: text('place_of_supply_state_code').references(
      () => states.gstStateCode,
      { onDelete: 'restrict' },
    ),
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull().default('0.00'),
    cgstTotal: numeric('cgst_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    sgstTotal: numeric('sgst_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    igstTotal: numeric('igst_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    roundOff: numeric('round_off', { precision: 14, scale: 2 }).notNull().default('0.00'),
    grandTotal: numeric('grand_total', { precision: 14, scale: 2 }).notNull().default('0.00'),
    terms: text('terms').notNull().default(''),
    notes: text('notes').notNull().default(''),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedById: integer('approved_by_id').references(() => users.id, { onDelete: 'restrict' }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectionComment: text('rejection_comment'),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedById: integer('closed_by_id').references(() => users.id, { onDelete: 'restrict' }),
    outcomeReasonId: integer('outcome_reason_id').references(() => outcomeReasons.id, {
      onDelete: 'restrict',
    }),
    outcomeNote: text('outcome_note').notNull().default(''),
    competitorName: text('competitor_name'),
    outcomeValue: numeric('outcome_value', { precision: 14, scale: 2 }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdById: integer('created_by_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quotations_number_revision_unique_idx').on(
      table.quotationNumber,
      table.revision,
    ),
    index('quotations_number_idx').on(table.quotationNumber),
    index('quotations_customer_id_idx').on(table.customerId),
    index('quotations_owner_id_idx').on(table.ownerId),
    index('quotations_status_idx').on(table.status),
    index('quotations_issue_date_idx').on(table.issueDate),
    index('quotations_valid_until_idx').on(table.validUntil),
    index('quotations_root_quotation_id_idx').on(table.rootQuotationId),
    index('quotations_outcome_reason_id_idx').on(table.outcomeReasonId),
    index('quotations_deleted_at_idx').on(table.deletedAt),
  ],
);

export const quotationLines = pgTable(
  'quotation_lines',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    quotationId: integer('quotation_id')
      .notNull()
      .references(() => quotations.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull().default(0),
    productId: integer('product_id').references(() => products.id, { onDelete: 'restrict' }),
    description: text('description').notNull(),
    hsnSac: text('hsn_sac').notNull().default(''),
    quantity: numeric('quantity', { precision: 12, scale: 3 }).notNull(),
    unit: productUnitEnum('unit').notNull(),
    unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull(),
    gstRate: numeric('gst_rate', { precision: 5, scale: 2 }).notNull(),
    taxableAmount: numeric('taxable_amount', { precision: 14, scale: 2 }).notNull(),
    cgst: numeric('cgst', { precision: 14, scale: 2 }).notNull().default('0.00'),
    sgst: numeric('sgst', { precision: 14, scale: 2 }).notNull().default('0.00'),
    igst: numeric('igst', { precision: 14, scale: 2 }).notNull().default('0.00'),
    lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quotation_lines_quotation_id_idx').on(table.quotationId),
    index('quotation_lines_product_id_idx').on(table.productId),
  ],
);

export type OutcomeReason = typeof outcomeReasons.$inferSelect;
export type Quotation = typeof quotations.$inferSelect;
export type QuotationLine = typeof quotationLines.$inferSelect;
