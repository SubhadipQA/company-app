import { sql } from 'drizzle-orm';
import { pathToFileURL } from 'node:url';

import { APP_NAME } from '@company/shared';

import { env } from '../../env.js';
import { pool } from '../client.js';
import { withTx } from '../withTx.js';
import { outcomeReasons } from '../schema/quotations.js';
import { companySettings } from '../schema/settings.js';
import { states } from '../schema/states.js';
import { users } from '../schema/users.js';
import { GST_STATES } from '../../support/gstStates.js';
import { hashPassword } from '../../support/password.js';

const DEFAULT_OUTCOME_REASONS = {
  won: [
    'Best price',
    'Product or service fit',
    'Existing relationship',
    'Fast response',
    'Referral',
    'Other',
  ],
  lost: [
    'Price too high',
    'Chose a competitor',
    'No budget',
    'No response',
    'Requirements changed',
    'Timing not right',
    'Other',
  ],
} as const;

export async function seedDatabase(): Promise<void> {
  const adminEmail = env.SEED_ADMIN_EMAIL.trim().toLowerCase();
  const adminPasswordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);

  await withTx(async (tx) => {
    for (const state of GST_STATES) {
      await tx
        .insert(states)
        .values({ gstStateCode: state.code, name: state.name })
        .onConflictDoUpdate({ target: states.gstStateCode, set: { name: state.name } });
    }

    const existingSettings = await tx.select({ id: companySettings.id }).from(companySettings).limit(1);
    if (existingSettings.length === 0) {
      await tx.insert(companySettings).values({ legalName: APP_NAME });
    }

    const existingAdmin = await tx
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${adminEmail}`)
      .limit(1);

    if (existingAdmin.length === 0) {
      await tx.insert(users).values({
        name: 'Admin',
        email: adminEmail,
        passwordHash: adminPasswordHash,
        role: 'admin',
        isActive: true,
        mustChangePassword: true,
      });
    }

    for (const type of ['won', 'lost'] as const) {
      const existing = await tx
        .select({ label: outcomeReasons.label })
        .from(outcomeReasons)
        .where(sql`${outcomeReasons.type} = ${type}`);

      const existingLabels = new Set(existing.map((row) => row.label));
      const labels = DEFAULT_OUTCOME_REASONS[type];
      const missing = labels
        .map((label, index) => ({ type, label, sortOrder: index + 1 }))
        .filter((row) => !existingLabels.has(row.label));
      if (missing.length > 0) {
        await tx.insert(outcomeReasons).values(missing);
      }
    }
  });
}

const entry = process.argv[1];
if (entry && import.meta.url === pathToFileURL(entry).href) {
  try {
    await seedDatabase();
    console.log('Seed complete.');
  } catch (error) {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
