// The one connection pool. Only files in src/data/ import it.
import pg from 'pg';

let pool = null;

export function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    const local = /localhost|127\.0\.0\.1|\/var\/run/.test(connectionString);
    pool = new pg.Pool({ connectionString, ssl: local ? false : { rejectUnauthorized: false }, max: 5 });
  }
  return pool;
}

export async function closePool() {
  if (pool) await pool.end();
  pool = null;
}
