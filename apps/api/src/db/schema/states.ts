import { pgTable, text } from 'drizzle-orm/pg-core';

export const states = pgTable('states', {
  gstStateCode: text('gst_state_code').primaryKey(),
  name: text('name').notNull(),
});

export type State = typeof states.$inferSelect;
