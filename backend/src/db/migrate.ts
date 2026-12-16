// Applique, dans l'ordre, les fichiers de src/db/migrations/ qui ne l'ont
// pas encore été. Chaque migration tourne dans sa propre transaction.
import { readdir, readFile } from 'node:fs/promises';
import { pool } from './pool.ts';

const dir = new URL('./migrations/', import.meta.url);

await pool.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    version    TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);

const { rows } = await pool.query<{ version: string }>(
  'SELECT version FROM schema_migrations',
);
const applied = new Set(rows.map((r) => r.version));
const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const sql = await readFile(new URL(file, dir), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [
      file,
    ]);
    await client.query('COMMIT');
    console.log(`✅ ${file}`);
    count++;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(`❌ ${file} :`, (error as Error).message);
    process.exitCode = 1;
    break;
  } finally {
    client.release();
  }
}

if (count === 0 && !process.exitCode) console.log('Base déjà à jour');
await pool.end();
