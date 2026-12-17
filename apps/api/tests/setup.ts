import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll } from 'vitest';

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
  throw new Error('Refusing to run tests: TEST_DATABASE_URL must differ from DATABASE_URL');
}

process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = 'test';

const { truncateAllPublicTables } = await import('./helpers/db.js');
const { seedDatabase } = await import('../src/db/seed/index.js');
const { pool } = await import('../src/db/client.js');

beforeAll(async () => {
  await truncateAllPublicTables();
  await seedDatabase();
});

afterAll(async () => {
  await pool.end();
});
