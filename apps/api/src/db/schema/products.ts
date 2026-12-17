import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { PRODUCT_TYPES, PRODUCT_UNITS } from '@company/shared';

export const productTypeEnum = pgEnum('product_type', PRODUCT_TYPES);
export const productUnitEnum = pgEnum('product_unit', PRODUCT_UNITS);

export const products = pgTable(
  'products',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    name: text('name').notNull(),
    type: productTypeEnum('type').notNull(),
    sku: text('sku'),
    hsnSac: text('hsn_sac').notNull().default(''),
    unit: productUnitEnum('unit').notNull(),
    unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull(),
    gstRate: numeric('gst_rate', { precision: 5, scale: 2 }).notNull(),
    description: text('description').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('products_sku_unique_idx').on(table.sku),
    index('products_name_idx').on(table.name),
    index('products_type_idx').on(table.type),
    index('products_is_active_idx').on(table.isActive),
    index('products_hsn_sac_idx').on(table.hsnSac),
    index('products_deleted_at_idx').on(table.deletedAt),
  ],
);

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
