import { index, integer, pgEnum, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

import { EMAIL_STATUSES } from '@company/shared';

import { users } from './users.js';

export const numberSequences = pgTable(
  'number_sequences',
  {
    key: text('key').notNull(),
    financialYear: text('financial_year').notNull(),
    lastValue: integer('last_value').notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.key, table.financialYear] })],
);

export const emailStatusEnum = pgEnum('email_status', EMAIL_STATUSES);

export const emailLogs = pgTable(
  'email_logs',
  {
    id: integer('id').primaryKey().generatedAlwaysAsIdentity(),
    entityType: text('entity_type').notNull(),
    entityId: integer('entity_id').notNull(),
    toEmails: text('to_emails').array().notNull(),
    ccEmails: text('cc_emails').array().notNull().default([]),
    subject: text('subject').notNull(),
    status: emailStatusEnum('status').notNull(),
    error: text('error'),
    sentById: integer('sent_by_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('email_logs_entity_idx').on(table.entityType, table.entityId),
    index('email_logs_sent_at_idx').on(table.sentAt),
  ],
);

export type NumberSequence = typeof numberSequences.$inferSelect;
export type EmailLog = typeof emailLogs.$inferSelect;
