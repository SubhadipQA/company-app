import { pool } from '../../src/db/client.js';

export async function truncateAllPublicTables(): Promise<void> {
  const result = await pool.query<{ tablename: string }>(
    `select tablename from pg_tables where schemaname = 'public'`,
  );

  if (result.rows.length === 0) return;

  const tableList = result.rows
    .map((row) => `"${row.tablename.replaceAll('"', '""')}"`)
    .join(', ');

  await pool.query(`truncate table ${tableList} restart identity cascade`);
}
