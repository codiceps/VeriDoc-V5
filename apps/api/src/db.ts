import { readFileSync } from 'node:fs';
import pg from 'pg';
import { config } from './config.ts';

pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v); // keep YYYY-MM-DD, no timezone shift
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL });
// Without this, a database restart would crash the whole API. The pool reconnects by itself.
pool.on('error', (e) => console.error('Idle database connection lost:', e.message));
export type Db = pg.Pool | pg.PoolClient;

export const migrate = () => pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

export async function tx<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}

export async function one<T = any>(db: Db, sql: string, args: unknown[] = []): Promise<T | undefined> {
  return (await db.query(sql, args)).rows[0] as T | undefined;
}
