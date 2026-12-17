import { index, jsonb, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';

export const session = pgTable(
  'session',
  {
    sid: varchar('sid', { length: 128 }).primaryKey(),
    sess: jsonb('sess').notNull(),
    expire: timestamp('expire', { precision: 6, withTimezone: false }).notNull(),
  },
  (table) => [index('session_expire_idx').on(table.expire)],
);

export type SessionRow = typeof session.$inferSelect;
