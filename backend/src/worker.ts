import { setTimeout as pause } from 'node:timers/promises';
import { pool, transaction } from './db.js';

let stopping = false;
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => { stopping = true; });
try {
  while (!stopping) {
    try {
      await transaction(async db => {
        // The sandbox delivery receipt and state change are the same database mutation.
        await db.query(`WITH batch AS (
          SELECT id FROM notifications WHERE status='pending' ORDER BY created_at
          LIMIT 20 FOR UPDATE SKIP LOCKED
        ) UPDATE notifications n SET status='delivered' FROM batch WHERE n.id=batch.id`);
      });
      await pause(1000);
    } catch {
      console.error('Sandbox delivery batch failed, retrying');
      await pause(5000);
    }
  }
} finally {
  await pool.end();
}

