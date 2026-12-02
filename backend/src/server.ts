import { createHash, randomBytes, randomUUID } from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import swagger from 'swagger-ui-express';
import { z, ZodError } from 'zod';
import { pool, transaction } from './db.js';
import { hashPassword, verifyPassword } from './password.js';
import { registerAdministration } from './administration.js';
import { hasAvailability } from './scheduling.js';
import { openapi, postman } from './openapi.js';
import { registerFhir } from './fhir.js';
import { registerModules } from './modules.js';
import { canTransition } from './workflow.mjs';

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || !process.env.DATABASE_URL) throw new Error('Missing database configuration or JWT secret');
const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('X-Request-ID', randomUUID()).set('Cache-Control', 'no-store');
  next();
});
app.use(helmet(), express.json({ limit: '32kb', type: ['application/json','application/fhir+json'] }));
class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Actor = { id: string; role: string; display_name: string; patient_id: string | null };
const uuid = z.uuid();
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const prefix = '/api/v1';
const credentials = z.object({ email: z.email().max(254), password: z.string().min(1).max(128) }).strict();
const refreshInput = z.object({ refreshToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const fakeHash = hashPassword(randomUUID());
const loginBuckets = new Map<string, { count: number; expires: number }>();
const cleanup = setInterval(() => {
  for (const [ip, bucket] of loginBuckets) if (bucket.expires <= Date.now()) loginBuckets.delete(ip);
}, 60_000);
cleanup.unref();

function issue(user: Actor, session: string, refreshToken: string) {
  return { user, refreshToken, accessToken: jwt.sign({ sid: session }, secret!, {
    subject: user.id, algorithm: 'HS256', issuer: 'medicore-local', audience: 'medicore-api', expiresIn: '10m',
  }) };
}
function success(res: Response, data: unknown, status = 200) {
  res.status(status).json({ data, requestId: res.get('X-Request-ID') });
}
app.get('/health', async (_req, res) => {
  try { await pool.query('SELECT 1'); } catch { throw new HttpError(503, 'Database unavailable'); }
  success(res, { status: 'ready' });
});
app.post(prefix + '/auth/login', async (req, res) => {
  const ip = req.ip ?? 'local';
  const now = Date.now();
  const old = loginBuckets.get(ip);
  const bucket = old && old.expires > now ? old : { count: 0, expires: now + 60_000 };
  if (++bucket.count > 15) throw new HttpError(429, 'Too many login attempts');
  loginBuckets.set(ip, bucket);
  const { email, password } = credentials.parse(req.body);
  const { rows: [record] } = await pool.query(
    'SELECT u.id,u.role,u.display_name,u.password_hash,p.id AS patient_id FROM users u LEFT JOIN patients p ON p.user_id=u.id WHERE u.email=$1 AND u.active',
    [email.toLowerCase()],
  );
  const valid = verifyPassword(password, record?.password_hash ?? fakeHash);
  if (!record || !valid) throw new HttpError(401, 'Invalid credentials');
  const { password_hash: _hash, ...user } = record;
  const refreshToken = randomBytes(32).toString('hex');
  const { rows: [session] } = await pool.query(
    "INSERT INTO sessions(user_id,refresh_digest,expires_at) VALUES($1,$2,now()+interval '8 hours') RETURNING id",
    [user.id, digest(refreshToken)],
  );
  success(res, issue(user, session.id, refreshToken));
});
app.post(prefix + '/auth/refresh', async (req, res) => {
  const { refreshToken } = refreshInput.parse(req.body);
  const nextToken = randomBytes(32).toString('hex');
  const result = await pool.query(
    `UPDATE sessions s SET refresh_digest=$2 FROM users u LEFT JOIN patients p ON p.user_id=u.id
      WHERE s.user_id=u.id AND u.active AND s.refresh_digest=$1 AND s.revoked_at IS NULL
        AND s.expires_at>now() RETURNING s.id AS session_id,u.id,u.role,u.display_name,p.id AS patient_id`,
    [digest(refreshToken), digest(nextToken)],
  );
  if (!result.rowCount) throw new HttpError(401, 'Session expired');
  const { session_id, ...user } = result.rows[0];
  success(res, issue(user, session_id, nextToken));
});
const secure = express.Router();
secure.use(async (req, res, next) => {
  let token;
  try {
    token = jwt.verify(req.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1] ?? '', secret!, {
      algorithms: ['HS256'], issuer: 'medicore-local', audience: 'medicore-api',
    });
  } catch { throw new HttpError(401, 'Sign in required'); }
  if (typeof token === 'string' || !uuid.safeParse(token.sub).success || !uuid.safeParse(token.sid).success) {
    throw new HttpError(401, 'Invalid session');
  }
  const { rows: [actor] } = await pool.query(
    `SELECT u.id,u.role,u.display_name,p.id AS patient_id FROM users u
      JOIN sessions s ON s.user_id=u.id LEFT JOIN patients p ON p.user_id=u.id
      WHERE u.id=$1 AND s.id=$2 AND u.active AND s.revoked_at IS NULL AND s.expires_at>now()`, [token.sub, token.sid],
  );
  if (!actor) throw new HttpError(401, 'Session expired');
  res.locals.actor = actor;
  res.locals.session = token.sid;
  next();
});
function permit(...roles: string[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(res.locals.actor.role)) return next(new HttpError(403, 'Access denied'));
    next();
  };
}
secure.get('/me', (_req, res) => success(res, res.locals.actor));
secure.post('/auth/logout', async (_req, res) => {
  await pool.query('UPDATE sessions SET revoked_at=now() WHERE id=$1', [res.locals.session]);
  success(res, { revoked: true });
});
const pageInput = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(100).default(''),
});
const appointmentsRoles = ['patient','receptionist','doctor','nurse','admin'];
const appointmentScope = (role: string) => ({
  patient: 'a.patient_id=$1',
  doctor: 'a.provider_id=$1 AND EXISTS (SELECT FROM consents c WHERE c.patient_id=a.patient_id AND c.scope=\'clinical\' AND c.granted)',
  nurse: "EXISTS (SELECT FROM care_assignments ca JOIN consents c ON c.patient_id=ca.patient_id WHERE ca.staff_id=$1 AND ca.patient_id=a.patient_id AND c.scope='clinical' AND c.granted)",
  receptionist: '$1::uuid IS NOT NULL',
  admin: '$1::uuid IS NOT NULL',
})[role];
secure.get('/appointments', permit(...appointmentsRoles), async (req, res) => {
  const actor: Actor = res.locals.actor;
  const { page, limit, q } = pageInput.parse(req.query);
  const { rows } = await pool.query(
    `SELECT a.*,p.full_name AS patient_name,u.display_name AS provider_name FROM appointments a
      JOIN patients p ON p.id=a.patient_id JOIN users u ON u.id=a.provider_id
      WHERE ${appointmentScope(actor.role)} AND (p.full_name ILIKE $2 OR u.display_name ILIKE $2)
      ORDER BY a.starts_at DESC,a.id LIMIT $3 OFFSET $4`,
    [actor.role === 'patient' ? actor.patient_id : actor.id, '%' + q + '%', limit + 1, (page - 1) * limit],
  );
  success(res, { items: rows.slice(0, limit), page, hasMore: rows.length > limit });
});
secure.get('/patients', permit('patient','receptionist','admin'), async (req, res) => {
  const actor: Actor = res.locals.actor;
  const { page, limit, q } = pageInput.parse(req.query);
  const { rows } = await pool.query(
    'SELECT id,full_name,birth_date FROM patients WHERE ($1::boolean OR user_id=$2) AND full_name ILIKE $3 ORDER BY full_name,id LIMIT $4 OFFSET $5',
    [actor.role !== 'patient', actor.id, '%' + q + '%', limit + 1, (page - 1) * limit],
  );
  success(res, { items: rows.slice(0, limit), page, hasMore: rows.length > limit });
});
secure.get('/providers', permit(...appointmentsRoles), async (_req, res) => {
  const { rows } = await pool.query("SELECT u.id,u.display_name,d.name AS department FROM users u JOIN staff s ON s.user_id=u.id JOIN departments d ON d.id=s.department_id WHERE u.role='doctor' AND u.active ORDER BY u.display_name");
  success(res, rows);
});
secure.get('/schedules', permit(...appointmentsRoles), async (req, res) => {
  const provider = uuid.parse(req.query.providerId);
  const { rows } = await pool.query('SELECT starts_at,ends_at FROM provider_schedules WHERE provider_id=$1 AND ends_at>now() ORDER BY starts_at LIMIT 100', [provider]);
  success(res, rows);
});
secure.get('/departments', permit('admin','receptionist'), async (_req, res) => {
  success(res, (await pool.query('SELECT id,name,description FROM departments ORDER BY name')).rows);
});
const booking = z.object({
  patientId: uuid.optional(), providerId: uuid, startsAt: z.iso.datetime({ offset: true }),
  durationMinutes: z.number().int().min(5).max(120),
}).strict();
secure.post('/appointments', permit('patient','receptionist','admin'), async (req, res) => {
  const actor: Actor = res.locals.actor;
  const input = booking.parse(req.body);
  const patientId = actor.role === 'patient' ? actor.patient_id : input.patientId;
  if (!patientId || (actor.role === 'patient' && input.patientId && input.patientId !== patientId)) throw new HttpError(403, 'Patient record unavailable');
  const key = z.string().min(8).max(128).parse(req.get('Idempotency-Key'));
  const fingerprint = digest(JSON.stringify(input));
  const result = await transaction(async (db) => {
    const inserted = await db.query("INSERT INTO idempotency(actor_id,operation,key,fingerprint) VALUES($1,'book',$2,$3) ON CONFLICT DO NOTHING", [actor.id,key,fingerprint]);
    if (!inserted.rowCount) {
      const { rows: [previous] } = await db.query("SELECT fingerprint,response FROM idempotency WHERE actor_id=$1 AND operation='book' AND key=$2", [actor.id,key]);
      if (previous.fingerprint !== fingerprint) throw new HttpError(409, 'This request key was used for a different booking');
      return { data: previous.response, status: 200 };
    }
    if (Date.parse(input.startsAt) <= Date.now()) throw new HttpError(422, 'Select a future time');
    if (!await hasAvailability(db,input.providerId,input.startsAt,input.durationMinutes)) throw new HttpError(409, 'The provider is unavailable at that time');
    const { rows: [record] } = await db.query(
      'INSERT INTO appointments(patient_id,provider_id,starts_at,ends_at) VALUES($1,$2,$3::timestamptz,$3::timestamptz+make_interval(mins => $4)) RETURNING *',
      [patientId,input.providerId,input.startsAt,input.durationMinutes],
    );
    await db.query("INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,'create','appointment',$2,$3)", [actor.id,record.id,res.get('X-Request-ID')]);
    await db.query("INSERT INTO notifications(patient_id,appointment_id,channel,message) VALUES($1,$2,'email','Appointment request received')", [patientId,record.id]);
    await db.query("UPDATE idempotency SET response=$3 WHERE actor_id=$1 AND operation='book' AND key=$2", [actor.id,key,record]);
    return { data: record, status: 201 };
  });
  success(res,result.data,result.status);
});
secure.patch('/appointments/:id', permit('patient','doctor','receptionist','admin'), async (req,res) => {
  const actor: Actor = res.locals.actor;
  const id = uuid.parse(req.params.id);
  const { status } = z.object({ status:z.enum(['confirmed','checked_in','in_progress','completed','cancelled','no_show']) }).strict().parse(req.body);
  const updated = await transaction(async (db) => {
    const { rows: [record] } = await db.query(`SELECT a.status FROM appointments a WHERE ${appointmentScope(actor.role)} AND a.id=$2 FOR UPDATE OF a`,
      [actor.role === 'patient' ? actor.patient_id : actor.id,id]);
    if (!record) throw new HttpError(404,'Appointment unavailable');
    if (!canTransition(actor.role, record.status, status)) throw new HttpError(409,'Appointment cannot move to that status');
    const { rows: [result] } = await db.query('UPDATE appointments SET status=$1 WHERE id=$2 RETURNING *',[status,id]);
    await db.query("INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,$2,'appointment',$3,$4)",[actor.id,status,id,res.get('X-Request-ID')]);
    return result;
  });
  success(res,updated);
});
secure.patch('/appointments/:id/schedule', permit('patient','receptionist','admin'), async(req,res)=>{
  const actor:Actor=res.locals.actor;
  const appointmentId=uuid.parse(req.params.id);
  const {startsAt,durationMinutes}=booking.pick({startsAt:true,durationMinutes:true}).strict().parse(req.body);
  if (Date.parse(startsAt)<=Date.now()) throw new HttpError(422,'Select a future time');
  const result=await transaction(async db=>{
    const {rows:[appointment]}=await db.query('SELECT id,patient_id,provider_id,status,starts_at FROM appointments WHERE id=$1 AND ($2::boolean OR patient_id=$3) FOR UPDATE',[appointmentId,actor.role!=='patient',actor.patient_id]);
    if(!appointment) throw new HttpError(404,'Appointment unavailable');
    if(!['requested','confirmed'].includes(appointment.status)||appointment.starts_at.getTime()<=Date.now()) throw new HttpError(409,'Appointment can no longer be rescheduled');
    if(!await hasAvailability(db,appointment.provider_id,startsAt,durationMinutes)) throw new HttpError(409,'The provider is unavailable at that time');
    const {rows:[updated]}=await db.query("UPDATE appointments SET starts_at=$2::timestamptz,ends_at=$2::timestamptz+make_interval(mins => $3) WHERE id=$1 RETURNING *",[appointmentId,startsAt,durationMinutes]);
    await db.query("INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,'reschedule','appointment',$2,$3)",[actor.id,appointmentId,res.get('X-Request-ID')]);
    await db.query("INSERT INTO notifications(patient_id,appointment_id,channel,message) VALUES($1,$2,'sms','Appointment rescheduled')",[appointment.patient_id,appointmentId]);
    return updated;
  });
  success(res,result);
});
secure.get('/notifications', permit('patient'), async (_req,res) => {
  const { rows } = await pool.query('SELECT id,channel,status,message,created_at FROM notifications WHERE patient_id=$1 ORDER BY created_at DESC LIMIT 100',[res.locals.actor.patient_id]);
  success(res,rows);
});
secure.get('/audit', permit('admin'), async (_req,res) => {
  success(res,(await pool.query('SELECT id,actor_id,action,resource,resource_id,request_id,created_at FROM audit_logs ORDER BY id DESC LIMIT 100')).rows);
});
registerModules(secure,permit,success,HttpError);
registerFhir(secure,permit,HttpError);
registerAdministration(secure,permit,success,HttpError);
app.get(prefix + '/openapi.json',(_req,res)=>res.json(openapi));
app.get(prefix + '/postman.json',(_req,res)=>res.json(postman));
app.get(prefix + '/docs/index.html',swagger.setup(openapi));
app.use(prefix + '/docs',swagger.serve);
app.use(prefix, secure);
app.use((_req,res) => res.status(404).json({ error:'Resource unavailable',requestId:res.get('X-Request-ID') }));
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const code = (error as { code?: string })?.code;
  const status = error instanceof HttpError ? error.status : error instanceof ZodError ? 422
    : code === '23P01' || code === '23505' ? 409 : code === '23503' ? 422
    : (error as { type?: string })?.type === 'entity.parse.failed' ? 400
    : (error as { type?: string })?.type === 'entity.too.large' ? 413 : 500;
  const message = error instanceof HttpError ? error.message
    : status === 409 ? 'The requested slot or record conflicts with an existing record'
    : status === 422 ? 'Check the submitted fields' : status === 400 ? 'Malformed JSON'
    : status === 413 ? 'Request body is too large' : 'The service could not complete the request';
  if (status === 500) console.error('Request failed', res.get('X-Request-ID'));
  res.status(status).json({ error: message, requestId: res.get('X-Request-ID') });
});
const server = app.listen(Number(process.env.PORT ?? '4000'), process.env.HOST ?? '127.0.0.1');
for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => server.close(() => { void pool.end(); }));

