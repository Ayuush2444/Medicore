import type { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { pool, transaction } from './db.js';

const kinds = z.enum(['Patient','Appointment','Encounter','Observation']);
const fhirId = z.string().regex(/^[A-Za-z0-9.-]{1,64}$/);
const ref = z.object({reference:z.string().regex(/^Patient\/[A-Za-z0-9.-]{1,64}$/)}).strict();
const common = {id:fhirId};
const resource = z.discriminatedUnion('resourceType',[
  z.object({...common,resourceType:z.literal('Patient'),name:z.array(z.object({text:z.string().min(1).max(160)})).min(1),birthDate:z.iso.date()}).strict(),
  z.object({...common,resourceType:z.literal('Appointment'),status:z.enum(['proposed','booked','arrived','fulfilled','cancelled','noshow']),start:z.iso.datetime({offset:true}),end:z.iso.datetime({offset:true}),participant:z.array(z.object({actor:ref,status:z.literal('accepted')})).min(1)}).strict(),
  z.object({...common,resourceType:z.literal('Encounter'),status:z.enum(['in-progress','finished']),class:z.object({code:z.literal('AMB')}),subject:ref}).strict(),
  z.object({...common,resourceType:z.literal('Observation'),status:z.literal('final'),code:z.object({text:z.string().min(1).max(40)}),subject:ref,valueQuantity:z.object({value:z.number(),unit:z.string().min(1).max(40)})}).strict(),
]);
const exportQueries = {
  Patient: 'SELECT p.id,p.full_name,p.birth_date::text AS birth_date,p.id AS patient_id FROM patients p WHERE p.id=$1',
  Appointment: 'SELECT id,patient_id,status,starts_at,ends_at FROM appointments WHERE id=$1',
  Encounter: 'SELECT id,patient_id,status FROM encounters WHERE id=$1 AND released',
  Observation: "SELECT r.id,r.patient_id,r.value,r.unit,o.test_code FROM lab_results r JOIN lab_orders o ON o.id=r.order_id WHERE r.id=$1 AND o.status='validated'",
};
const appointmentStatus:Record<string,string> = {requested:'proposed',confirmed:'booked',checked_in:'arrived',in_progress:'arrived',completed:'fulfilled',cancelled:'cancelled',no_show:'noshow'};

export function registerFhir(
  router:Router, permit:(...roles:string[])=>(req:Request,res:Response,next:NextFunction)=>void,
  HttpError:new(status:number,message:string)=>Error,
) {
  router.get('/fhir/:type/:id',permit('patient'),async(req,res)=>{
    const type=kinds.parse(req.params.type);
    const recordId=z.uuid().parse(req.params.id);
    const actor=res.locals.actor;
    const row=await transaction(async db=>{
      const {rows:[record]}=await db.query(`SELECT r.* FROM (${exportQueries[type]}) r
        JOIN consents c ON c.patient_id=r.patient_id AND c.scope='exchange' AND c.granted
        WHERE r.patient_id=$2 FOR SHARE OF c`,[recordId,actor.patient_id]);
      if(!record) throw new HttpError(404,'Resource unavailable');
      await db.query("INSERT INTO audit_logs(actor_id,action,resource,resource_id,request_id) VALUES($1,'export','fhir',$2,$3)",[actor.id,recordId,res.get('X-Request-ID')]);
      return record;
    });
    const subject={reference:'Patient/'+row.patient_id};
    const base={resourceType:type,id:row.id};
    const payload=type==='Patient'?{...base,name:[{text:row.full_name}],birthDate:row.birth_date}
      :type==='Appointment'?{...base,status:appointmentStatus[row.status],start:row.starts_at.toISOString(),end:row.ends_at.toISOString(),participant:[{actor:subject,status:'accepted'}]}
      :type==='Encounter'?{...base,status:row.status==='open'?'in-progress':'finished',class:{code:'AMB'},subject}
      :{...base,status:'final',code:{text:row.test_code},subject,valueQuantity:{value:Number(row.value),unit:row.unit}};
    res.type('application/fhir+json').json(resource.parse(payload));
  });
  router.post('/fhir/inbox',permit('admin'),async(req,res)=>{
    const value=resource.parse(req.body);
    if(value.resourceType==='Appointment' && Date.parse(value.start)>=Date.parse(value.end)) throw new HttpError(422,'Appointment end must follow start');
    const actor=res.locals.actor;
    const inserted=await transaction(async db=>{
      const result=await db.query('INSERT INTO fhir_inbox(resource_type,resource_id,resource) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING resource_id',[value.resourceType,value.id,value]);
      if(!result.rowCount){
        const existing=await db.query('SELECT 1 FROM fhir_inbox WHERE resource_type=$1 AND resource_id=$2 AND resource=$3::jsonb',[value.resourceType,value.id,value]);
        if(!existing.rowCount) throw new HttpError(409,'A different resource already uses this identity');
        return false;
      }
      await db.query("INSERT INTO audit_logs(actor_id,action,resource,request_id) VALUES($1,'import','fhir',$2)",[actor.id,res.get('X-Request-ID')]);
      return true;
    });
    res.status(inserted?201:200).json({data:{resourceType:value.resourceType,id:value.id},requestId:res.get('X-Request-ID')});
  });
}

