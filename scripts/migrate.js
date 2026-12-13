// Runs every migrations/NNN_*.sql file that has not run yet, in order, each in a transaction.
// A migration that has run is never edited: a change is a new, higher-numbered file.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getPool, closePool } from '../src/data/db.js';

const dir = fileURLToPath(new URL('../migrations/', import.meta.url));

export async function migrate(pool = getPool(), log = console.log) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, ran_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  const done = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(join(dir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      log(`migrated ${file}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw new Error(`${file} failed: ${error.message}`);
    } finally {
      client.release();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  migrate().then(closePool).catch((error) => { console.error(error.message); process.exit(1); });
}
