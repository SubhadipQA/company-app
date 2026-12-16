import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

export default async function globalSetup(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

  const databaseUrl = process.env.DATABASE_URL;
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;

  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL is required to run tests');
  }
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to run tests');
  }
  if (testDatabaseUrl === databaseUrl) {
    throw new Error(
      'Refusing to run tests: TEST_DATABASE_URL must differ from DATABASE_URL',
    );
  }

  const pool = new pg.Pool({ connectionString: testDatabaseUrl });
  try {
    const db = drizzle(pool);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
    });
  } finally {
    await pool.end();
  }
}
