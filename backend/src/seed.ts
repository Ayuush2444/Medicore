import { readFile } from 'node:fs/promises';
import { pool, transaction } from './db.js';
import { hashPassword } from './password.js';

const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 12) throw new Error('Set a demo password of at least 12 characters');
const users = [
  ['patient','Jamie Morgan'], ['patient2','Alex Parker'], ['receptionist','Taylor Finch'],
  ['doctor','Dr. Rowan Ellis'], ['nurse','Casey Blair'], ['lab','Sam Park'],
  ['billing','Avery Reed'], ['admin','Jordan Quinn'],
];
try {
  await transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(3518402)');
    await db.query("INSERT INTO departments(name,description) VALUES('Outpatient Care','Synthetic demonstration department') ON CONFLICT DO NOTHING");
    for (const [name, display] of users) {
      const role = name === 'patient2' ? 'patient' : name;
      const email = name + '@medicore.test';
      const { rows: [user] } = await db.query(
        'INSERT INTO users(email,password_hash,display_name,role) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash RETURNING id',
        [email,hashPassword(password),display,role],
      );
      if (role === 'patient') {
        await db.query("INSERT INTO patients(user_id,full_name,birth_date) VALUES($1,$2,'1990-06-15') ON CONFLICT(user_id) DO NOTHING",[user.id,display]);
      } else {
        await db.query("INSERT INTO staff(user_id,department_id) SELECT $1,id FROM departments WHERE name='Outpatient Care' ON CONFLICT DO NOTHING",[user.id]);
      }
    }
    await db.query("INSERT INTO consents(patient_id,scope,granted) SELECT id,'clinical',true FROM patients WHERE user_id IN (SELECT id FROM users WHERE email IN ('patient@medicore.test','patient2@medicore.test')) ON CONFLICT DO NOTHING");
    await db.query(`INSERT INTO provider_schedules(provider_id,starts_at,ends_at)
      SELECT u.id, d + interval '3 hours 30 minutes', d + interval '11 hours 30 minutes'
      FROM users u CROSS JOIN generate_series(date_trunc('day',now(),'UTC'),date_trunc('day',now(),'UTC')+interval '20 days',interval '1 day') d
      WHERE u.email='doctor@medicore.test' ON CONFLICT DO NOTHING`);
    await db.query(await readFile(new URL('../../database/seeds/demo-records.sql', import.meta.url), 'utf8'));
  });
  console.log('Synthetic demonstration accounts and provider schedules are ready');
} finally { await pool.end(); }

