import type { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { pool, transaction } from './db.js';
import { hashPassword } from './password.js';

type Permit = (...roles:string[]) => (req:Request,res:Response,next:NextFunction)=>void;
type Success = (res:Response,data:unknown,status?:number)=>void;
const uuid=z.uuid();
const staffRole=z.enum(['receptionist','doctor','nurse','lab','billing']);
const auditSql="INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,$2,$3,$4,$5)";

export function registerAdministration(router:Router,permit:Permit,success:Success,HttpError:new(status:number,message:string)=>Error) {
  router.post('/staff',permit('admin'),async(req,res)=>{
    const input=z.object({
      email:z.email().max(254).refine(value=>value.toLowerCase().endsWith('@medicore.test')),
      password:z.string().min(12).max(128),
      displayName:z.string().trim().min(1).max(120),
      role:staffRole,departmentId:uuid,
    }).strict().parse(req.body);
    const passwordHash=hashPassword(input.password);
    const staff=await transaction(async db=>{
      const {rows:[user]}=await db.query('INSERT INTO users(email,password_hash,display_name,role) VALUES($1,$2,$3,$4) RETURNING id,email,display_name,role,active',
        [input.email.toLowerCase(),passwordHash,input.displayName,input.role]);
      await db.query('INSERT INTO staff(user_id,department_id) VALUES($1,$2)',[user.id,input.departmentId]);
      await db.query(auditSql,[res.locals.actor.id,'create','staff',user.id,res.get('X-Request-ID')]);
      return user;
    });
    success(res,staff,201);
  });
  router.patch('/staff/:id',permit('admin'),async(req,res)=>{
    const id=uuid.parse(req.params.id);
    const input=z.object({active:z.boolean()}).strict().parse(req.body);
    const staff=await transaction(async db=>{
      const {rows:[user]}=await db.query("UPDATE users u SET active=$1 FROM staff s WHERE s.user_id=u.id AND u.id=$2 AND u.role<>'admin' RETURNING u.id,u.display_name,u.active",[input.active,id]);
      if(!user) throw new HttpError(404,'Staff record unavailable');
      if(!input.active) await db.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL',[id]);
      await db.query(auditSql,[res.locals.actor.id,input.active?'activate':'deactivate','staff',id,res.get('X-Request-ID')]);
      return user;
    });
    success(res,staff);
  });
  router.get('/technicians',permit('doctor','admin'),async(_req,res)=>{
    const {rows}=await pool.query("SELECT u.id,u.display_name FROM users u JOIN staff s ON s.user_id=u.id WHERE u.role='lab' AND u.active ORDER BY display_name LIMIT 100");
    success(res,rows);
  });
  router.post('/schedules',permit('admin'),async(req,res)=>{
    const input=z.object({providerId:uuid,startsAt:z.iso.datetime({offset:true}),endsAt:z.iso.datetime({offset:true})}).strict().parse(req.body);
    if(Date.parse(input.endsAt)<=Date.parse(input.startsAt)) throw new HttpError(422,'End time must follow start time');
    const schedule=await transaction(async db=>{
      const {rows:[row]}=await db.query(
        "INSERT INTO provider_schedules(provider_id,starts_at,ends_at) SELECT u.id,$2,$3 FROM staff s JOIN users u ON u.id=s.user_id WHERE u.id=$1 AND u.role='doctor' AND u.active RETURNING *",
        [input.providerId,input.startsAt,input.endsAt]);
      if(!row) throw new HttpError(404,'Provider unavailable');
      await db.query(auditSql,[res.locals.actor.id,'create','schedule',row.id,res.get('X-Request-ID')]);
      return row;
    });
    success(res,schedule,201);
  });
  router.post('/care-assignments',permit('admin'),async(req,res)=>{
    const {staffId,patientId}=z.object({staffId:uuid,patientId:uuid}).strict().parse(req.body);
    await transaction(async db=>{
      const result=await db.query("INSERT INTO care_assignments(staff_id,patient_id) SELECT s.user_id,$2 FROM staff s JOIN users u ON u.id=s.user_id WHERE u.id=$1 AND u.role='nurse' AND u.active ON CONFLICT DO NOTHING RETURNING patient_id",[staffId,patientId]);
      if(!result.rowCount) throw new HttpError(409,'Assignment already exists or nurse unavailable');
      await db.query(auditSql,[res.locals.actor.id,'assign','patient',patientId,res.get('X-Request-ID')]);
    });
    success(res,{staffId,patientId},201);
  });
}

