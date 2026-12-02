import type { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { pool, transaction } from './db.js';

type Permit = (...roles: string[]) => (req: Request,res: Response,next: NextFunction) => void;
type Success = (res: Response,data: unknown,status?:number) => void;
type ErrorType = new (status:number,message:string) => Error;
const id = z.uuid();
const text = z.string().trim().min(1).max(4000);
const consents = "EXISTS (SELECT FROM consents c WHERE c.patient_id=a.patient_id AND c.scope='clinical' AND c.granted)";
const patientScope = "a.patient_id=(SELECT id FROM patients WHERE user_id=$2)";
const doctorScope = "a.provider_id=$2 AND " + consents;
const nurseScope = "EXISTS (SELECT FROM care_assignments ca WHERE ca.staff_id=$2 AND ca.patient_id=a.patient_id) AND " + consents;
const clinicalScope = `(($1='patient' AND ${patientScope}) OR ($1='doctor' AND ${doctorScope}) OR ($1='nurse' AND ${nurseScope}))`;
const encounterJoin = ' JOIN appointments a ON a.id=e.appointment_id';
const orderJoin = ' JOIN encounters e ON e.id=o.encounter_id' + encounterJoin;

export function registerModules(router:Router, permit:Permit, success:Success, HttpError:ErrorType) {
  const read = (route:string, roles:string[], sql:string, scoped=true) => router.get(route, permit(...roles), async (_req,res) => {
    const { role, id:actor } = res.locals.actor;
    success(res,(await pool.query(sql + ' LIMIT 100',scoped?[role,actor]:[])).rows);
  });
  const audit = (actor:string, resource:string, record:string, requestId:string|undefined) => [actor,resource,record,requestId];
  const log = "INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,'write',$2,$3,$4)";
  read('/staff',['admin'],"SELECT u.id,u.display_name,u.email,u.role,u.active,d.name AS department FROM staff s JOIN users u ON u.id=s.user_id JOIN departments d ON d.id=s.department_id ORDER BY u.display_name",false);
  read('/waiting-list',['receptionist','admin'],"SELECT w.id,p.full_name AS patient_name,u.display_name AS provider_name,w.created_at FROM waiting_list w JOIN patients p ON p.id=w.patient_id JOIN users u ON u.id=w.provider_id ORDER BY w.created_at",false);
  read('/encounters',['patient','doctor','nurse'],`SELECT e.id,p.full_name AS patient_name,e.summary,e.status,e.released FROM encounters e ${encounterJoin} JOIN patients p ON p.id=e.patient_id WHERE ${clinicalScope} AND ($1<>'patient' OR e.released) ORDER BY a.starts_at DESC`);
  read('/prescriptions',['patient','doctor'],`SELECT r.id,r.medication,r.instructions,r.status FROM prescriptions r JOIN encounters e ON e.id=r.encounter_id ${encounterJoin} WHERE ${clinicalScope} ORDER BY a.starts_at DESC`);
  read('/diagnoses',['doctor'],`SELECT d.id,d.code,d.description FROM diagnoses d JOIN encounters e ON e.id=d.encounter_id ${encounterJoin} WHERE ${clinicalScope} ORDER BY a.starts_at DESC`);
  read('/observations',['nurse','doctor'],`SELECT n.id,n.note FROM nursing_observations n JOIN encounters e ON e.id=n.encounter_id ${encounterJoin} WHERE ${clinicalScope} ORDER BY a.starts_at DESC`);
  read('/lab-orders',['doctor','lab'],`SELECT o.id,o.test_code,o.status,o.created_at FROM lab_orders o ${orderJoin} WHERE ${clinicalScope} OR ($1='lab' AND o.technician_id=$2 AND ${consents}) ORDER BY o.created_at DESC`);
  read('/lab-results',['patient','doctor','nurse','lab'],`SELECT r.id,o.test_code,r.value,r.unit,r.reported_at FROM lab_results r JOIN lab_orders o ON o.id=r.order_id ${orderJoin} WHERE (${clinicalScope} AND ($1<>'patient' OR o.status='validated')) OR ($1='lab' AND o.technician_id=$2 AND ${consents}) ORDER BY r.reported_at DESC`);
  read('/invoices',['patient','billing'], "SELECT i.id,p.full_name AS patient_name,i.description,i.amount_cents,i.status FROM invoices i JOIN patients p ON p.id=i.patient_id WHERE $1='billing' OR p.user_id=$2 ORDER BY i.id");
  read('/consents',['patient'], "SELECT scope,granted,changed_at FROM consents c JOIN patients p ON p.id=c.patient_id WHERE $1='patient' AND p.user_id=$2 ORDER BY scope");

  router.put('/consents/:scope',permit('patient'),async (req,res) => {
    const scope=z.enum(['clinical','exchange']).parse(req.params.scope);
    const {granted}=z.object({granted:z.boolean()}).strict().parse(req.body);
    const actor=res.locals.actor;
    if(!actor.patient_id) throw new HttpError(404,'Patient profile unavailable');
    const record=await transaction(async db=>{
      const {rows:[row]}=await db.query(`INSERT INTO consents(patient_id,scope,granted) VALUES($1,$2,$3)
        ON CONFLICT(patient_id,scope) DO UPDATE SET granted=EXCLUDED.granted,changed_at=now()
        RETURNING scope,granted,changed_at`,[actor.patient_id,scope,granted]);
      await db.query(log,audit(actor.id,'consent',actor.patient_id,res.get('X-Request-ID')));
      return row;
    });
    success(res,record);
  });

  const create = <T extends z.ZodType>(route:string, roles:string[], schema:T, resource:string, sql:string, values:(input:z.output<T>,actor:string)=>unknown[]) => {
    router.post(route,permit(...roles),async (req,res)=>{
      const input=schema.parse(req.body);
      const actor=res.locals.actor.id;
      const result=await transaction(async db=>{
        const {rows:[row]}=await db.query(sql,values(input,actor));
        if(!row) throw new HttpError(404,'Related record unavailable or workflow incomplete');
        await db.query(log,audit(actor,resource,row.id,res.get('X-Request-ID')));
        return row;
      });
      success(res,result,201);
    });
  };
  create('/patients',['receptionist','admin'],z.object({fullName:text.max(160),birthDate:z.iso.date().refine(value=>value<=new Date().toISOString().slice(0,10))}).strict(),'patient',
    'INSERT INTO patients(full_name,birth_date) VALUES($1,$2) RETURNING id,full_name,birth_date',v=>[v.fullName,v.birthDate]);
  create('/departments',['admin'],z.object({name:text.max(120),description:text}).strict(),'department',
    'INSERT INTO departments(name,description) VALUES($1,$2) RETURNING id,name,description',v=>[v.name,v.description]);
  create('/waiting-list',['receptionist','admin'],z.object({patientId:id,providerId:id}).strict(),'waiting_list',
    "INSERT INTO waiting_list(patient_id,provider_id) SELECT $1,u.id FROM users u JOIN staff s ON s.user_id=u.id WHERE u.id=$2 AND u.role='doctor' AND u.active RETURNING *",v=>[v.patientId,v.providerId]);
  create('/invoices',['billing'],z.object({patientId:id,description:text,amountCents:z.number().int().positive().max(100_000_000)}).strict(),'invoice',
    'INSERT INTO invoices(patient_id,description,amount_cents) VALUES($1,$2,$3) RETURNING *',v=>[v.patientId,v.description,v.amountCents]);
  create('/encounters',['doctor'],z.object({appointmentId:id,summary:text,released:z.boolean().default(false)}).strict(),'encounter',
    `INSERT INTO encounters(appointment_id,patient_id,summary,released) SELECT a.id,a.patient_id,$3,$4 FROM appointments a WHERE a.id=$1 AND ${doctorScope} AND a.status='in_progress' RETURNING *`,(v,a)=>[v.appointmentId,a,v.summary,v.released]);
  const open = ` FROM encounters e ${encounterJoin} WHERE e.id=$1 AND e.status='open' AND `;
  create('/diagnoses',['doctor'],z.object({encounterId:id,code:text.max(40),description:text}).strict(),'diagnosis',
    'INSERT INTO diagnoses(encounter_id,author_id,code,description) SELECT e.id,$2,$3,$4'+open+doctorScope+' RETURNING *',(v,a)=>[v.encounterId,a,v.code,v.description]);
  create('/prescriptions',['doctor'],z.object({encounterId:id,medication:text.max(160),instructions:text}).strict(),'prescription',
    'INSERT INTO prescriptions(encounter_id,author_id,medication,instructions) SELECT e.id,$2,$3,$4'+open+doctorScope+' RETURNING *',(v,a)=>[v.encounterId,a,v.medication,v.instructions]);
  create('/observations',['nurse'],z.object({encounterId:id,note:text}).strict(),'observation',
    'INSERT INTO nursing_observations(encounter_id,author_id,note) SELECT e.id,$2,$3'+open+nurseScope+' RETURNING *',(v,a)=>[v.encounterId,a,v.note]);
  create('/lab-orders',['doctor'],z.object({encounterId:id,technicianId:id,testCode:z.enum(['SYN-A','SYN-B'])}).strict(),'lab_order',
    'INSERT INTO lab_orders(encounter_id,patient_id,technician_id,test_code) SELECT e.id,e.patient_id,$3,$4'+open+doctorScope+" AND EXISTS (SELECT FROM staff s JOIN users u ON u.id=s.user_id WHERE s.user_id=$3 AND u.role='lab' AND u.active) RETURNING *",(v,a)=>[v.encounterId,a,v.technicianId,v.testCode]);
  router.patch('/encounters/:id',permit('doctor'),async(req,res)=>{
    const encounterId=id.parse(req.params.id);
    const input=z.object({released:z.boolean(),status:z.enum(['open','closed'])}).strict().parse(req.body);
    const actor=res.locals.actor.id;
    const record=await transaction(async db=>{
      const {rows:[row]}=await db.query(
        `UPDATE encounters e SET released=$3,status=$4 FROM appointments a
          WHERE e.id=$1 AND a.id=e.appointment_id AND ${doctorScope}
            AND (e.status='open' OR $4='closed') RETURNING e.id,e.status,e.released`,
        [encounterId,actor,input.released,input.status]);
      if(!row) throw new HttpError(404,'Encounter unavailable for update');
      await db.query(log,audit(actor,'encounter',encounterId,res.get('X-Request-ID')));
      return row;
    });
    success(res,record);
  });
  router.patch('/lab-orders/:id',permit('lab'),async(req,res)=>{
    const orderId=id.parse(req.params.id);
    const input=z.object({status:z.enum(['collected','reported','validated']),value:z.number().optional(),unit:z.string().max(40).optional()}).strict().parse(req.body);
    const actor=res.locals.actor.id;
    const result=await transaction(async db=>{
      const {rows:[order]}=await db.query(`SELECT o.* FROM lab_orders o ${orderJoin} WHERE o.id=$1 AND o.technician_id=$2 AND ${consents} FOR UPDATE OF o`,[orderId,actor]);
      if(!order) throw new HttpError(404,'Laboratory order unavailable');
      const next:Record<string,string>={ordered:'collected',collected:'reported',reported:'validated'};
      if(next[order.status]!==input.status) throw new HttpError(409,'Laboratory order cannot move to that status');
      if(input.status==='reported'){
        const units:Record<string,string>={'SYN-A':'unit/A','SYN-B':'unit/B'};
        if(input.value===undefined||input.unit!==units[order.test_code]) throw new HttpError(422,'Result value and matching test unit are required');
        await db.query('INSERT INTO lab_results(order_id,patient_id,value,unit) VALUES($1,$2,$3,$4)',[orderId,order.patient_id,input.value,input.unit]);
      }
      const {rows:[updated]}=await db.query('UPDATE lab_orders SET status=$2 WHERE id=$1 RETURNING id,status',[orderId,input.status]);
      await db.query(log,audit(actor,'lab_order',orderId,res.get('X-Request-ID')));
      return updated;
    });
    success(res,result);
  });
  router.post('/invoices/:id/payments',permit('billing'),async(req,res)=>{
    const invoiceId=id.parse(req.params.id);
    const {reference}=z.object({reference:text.max(80)}).strict().parse(req.body);
    const actor=res.locals.actor.id;
    const result=await transaction(async db=>{
      const {rows:[invoice]}=await db.query('SELECT id,status,amount_cents FROM invoices WHERE id=$1 FOR UPDATE',[invoiceId]);
      if(!invoice) throw new HttpError(404,'Invoice unavailable');
      if(invoice.status!=='open') throw new HttpError(409,'Invoice is no longer open');
      const {rows:[payment]}=await db.query('INSERT INTO payments(invoice_id,reference,amount_cents) VALUES($1,$2,$3) RETURNING *',[invoiceId,reference,invoice.amount_cents]);
      await db.query("UPDATE invoices SET status='paid' WHERE id=$1",[invoiceId]);
      await db.query(log,audit(actor,'payment',payment.id,res.get('X-Request-ID')));
      return payment;
    });
    success(res,result,201);
  });
}

