import { db } from './client.js';

type TransactionCallback = Parameters<typeof db.transaction>[0];
export type Tx = Parameters<TransactionCallback>[0];

export async function withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn(tx));
}
