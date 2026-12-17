import { pool } from '../db/client.js';
import { expireQuotations } from '../modules/quotations/service.js';

async function main(): Promise<void> {
  try {
    const expired = await expireQuotations();
    console.log(`Expired ${expired} quotation(s).`);
  } finally {
    await pool.end();
  }
}

try {
  await main();
} catch (error) {
  console.error('Failed to expire quotations:', error);
  process.exitCode = 1;
}
