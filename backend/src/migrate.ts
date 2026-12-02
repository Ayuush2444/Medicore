import { readFile } from 'node:fs/promises';
import { pool, transaction } from './db.js';

try {
  await transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(3518401)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz DEFAULT now())');
    for (const version of ['001_core','002_fhir']) {
      const result = await db.query('SELECT version FROM schema_migrations WHERE version=$1',[version]);
      if (result.rowCount) continue;
      await db.query(await readFile(new URL('../../database/migrations/' + version + '.sql', import.meta.url), 'utf8'));
      await db.query('INSERT INTO schema_migrations(version) VALUES ($1)',[version]);
      console.log('Applied ' + version);
    }
  });
} finally {
  await pool.end();
}

