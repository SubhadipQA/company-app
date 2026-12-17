import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { CUSTOMER_KINDS, LEAD_STATUSES } from '@company/shared';

import { states } from './states.js';
import { users } from './users.js';

export const customerKindEnum = pgEnum('customer_kind', CUSTOMER_KINDS);
export const leadStatusEnum = pgEnum('lead_status', LEAD_STATUSES);

export const customers = pgTable(
  'customers',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    kind: customerKindEnum('kind').notNull().default('lead'),
    leadStatus: leadStatusEnum('lead_status').notNull().default('new'),
    name: text('name').notNull(),
    companyName: text('company_name').notNull().default(''),
    email: text('email').notNull().default(''),
    phone: text('phone').notNull().default(''),
    gstin: text('gstin'),
    pan: text('pan'),
    billingAddressLine1: text('billing_address_line1').notNull().default(''),
    billingAddressLine2: text('billing_address_line2').notNull().default(''),
    billingCity: text('billing_city').notNull().default(''),
    billingStateCode: text('billing_state_code').references(() => states.gstStateCode, {
      onDelete: 'restrict',
    }),
    billingPincode: text('billing_pincode').notNull().default(''),
    source: text('source').notNull().default(''),
    notes: text('notes').notNull().default(''),
    ownerId: integer('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    convertedAt: timestamp('converted_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdById: integer('created_by_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('customers_owner_id_idx').on(table.ownerId),
    index('customers_kind_idx').on(table.kind),
    index('customers_lead_status_idx').on(table.leadStatus),
    index('customers_name_idx').on(table.name),
    index('customers_company_name_idx').on(table.companyName),
    index('customers_email_idx').on(table.email),
    index('customers_phone_idx').on(table.phone),
    index('customers_gstin_idx').on(table.gstin),
    index('customers_deleted_at_idx').on(table.deletedAt),
  ],
);

export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;
