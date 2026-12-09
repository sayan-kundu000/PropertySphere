import { Pool, PoolClient } from "pg";

let pool: Pool | null = null;

export function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 15,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const dbPool = getPool();
  if (!dbPool) {
    throw new Error("DATABASE_URL is not configured for direct SQL transactions");
  }
  const client = await dbPool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function checkPostgresHealth(): Promise<boolean> {
  const dbPool = getPool();
  if (!dbPool) return false;
  try {
    await dbPool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
