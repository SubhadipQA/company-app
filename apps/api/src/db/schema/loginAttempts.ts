import { boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const loginAttempts = pgTable(
  'login_attempts',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    email: text('email').notNull(),
    ipAddress: text('ip_address').notNull(),
    succeeded: boolean('succeeded').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('login_attempts_email_created_at_idx').on(table.email, table.createdAt),
    index('login_attempts_ip_created_at_idx').on(table.ipAddress, table.createdAt),
  ],
);

export type LoginAttempt = typeof loginAttempts.$inferSelect;
