import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';

const base=process.env.MEDICORE_TEST_URL ?? 'http://127.0.0.1:3000';
const password=process.env.DEMO_PASSWORD;
async function call(path,{token,method='GET',body,key}={}){
  const response=await fetch(base+'/api/v1'+path,{
    method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(6000),
  });
  return [response.status,await response.json()];
}
const tokens={};
test('local role authentication, privacy and workflow',async t=>{
  assert.ok(password,'Load the local DEMO_PASSWORD from .env');
  for(const role of ['patient','patient2','receptionist','doctor','nurse','lab','billing','admin']){
    await t.test(role+' can authenticate',async()=>{
      const [status,{data}]=await call('/auth/login',{method:'POST',body:{email:role+'@medicore.test',password}});
      assert.equal(status,200);
      tokens[role]=data;
      assert.equal(data.user.role,role==='patient2'?'patient':role);
    });
  }
  let appointment;
  await t.test('concurrent overlapping bookings are rejected and same-key retry is safe',async()=>{
    const token=tokens.patient.accessToken;
    const [,providers]=await call('/providers',{token});
    const providerId=providers.data[0].id;
    const [,schedules]=await call('/schedules?providerId='+providerId,{token});
    const schedule=schedules.data.filter(s=>Date.parse(s.starts_at)>Date.now()+86_400_000).at(-1);
    assert.ok(schedule);
    const [,booked]=await call('/appointments?limit=100',{token:tokens.receptionist.accessToken});
    const baseTime=Date.parse(schedule.starts_at);
    const free=Array.from({length:40},(_,offset)=>baseTime+10*60_000*(offset+1))
      .find(start=>booked.data.items.every(row=>row.status==='cancelled'||row.status==='no_show'||
        Date.parse(row.ends_at)<=start||Date.parse(row.starts_at)>=start+6*60_000));
    assert.ok(free,'Seeded schedule needs a free integration-test slot');
    const startsAt=new Date(free).toISOString();
    const body={providerId,startsAt,durationMinutes:5};
    const key=randomUUID();
    const request={token,method:'POST',body,key};
    const competitor={...request,key:randomUUID(),token:tokens.patient2.accessToken};
    const results=await Promise.all([call('/appointments',request),call('/appointments',competitor)]);
    assert.deepEqual(results.map(([status])=>status).sort(),[201,409]);
    appointment=results.find(([status])=>status===201)[1].data;
    const winner=appointment.patient_id===tokens.patient.user.patient_id?'patient':'patient2';
    const [retry,{data}]=await call('/appointments',winner==='patient'?request:competitor);
    assert.equal(retry,200);
    assert.equal(data.id,appointment.id);
  });
  await t.test('patient cannot mutate another patient appointment',async()=>{
    assert.ok(appointment);
    const other=appointment.patient_id===tokens.patient.user.patient_id?'patient2':'patient';
    const [status]=await call('/appointments/'+appointment.id,{token:tokens[other].accessToken,method:'PATCH',body:{status:'cancelled'}});
    assert.equal(status,404);
  });
  await t.test('receptionist cannot read clinical encounters or issue prescriptions',async()=>{
    const token=tokens.receptionist.accessToken;
    assert.equal((await call('/encounters',{token}))[0],403);
    assert.equal((await call('/prescriptions',{token,method:'POST',body:{}}))[0],403);
  });
  await t.test('invalid clinician prescription and incomplete lab payloads are rejected',async()=>{
    assert.equal((await call('/prescriptions',{token:tokens.doctor.accessToken,method:'POST',body:{}}))[0],422);
    assert.equal((await call('/lab-orders/'+randomUUID(),{token:tokens.lab.accessToken,method:'PATCH',body:{}}))[0],422);
  });
  await t.test('exchange consent controls FHIR and creates audit evidence',async()=>{
    const token=tokens.patient.accessToken;
    const path='/fhir/Patient/'+tokens.patient.user.patient_id;
    assert.equal((await call('/consents/exchange',{token,method:'PUT',body:{granted:false}}))[0],200);
    assert.equal((await call(path,{token}))[0],404);
    assert.equal((await call('/consents/exchange',{token,method:'PUT',body:{granted:true}}))[0],200);
    assert.equal((await call(path,{token}))[0],200);
    const [,audit]=await call('/audit',{token:tokens.admin.accessToken});
    assert.ok(audit.data.some(row=>row.resource==='fhir'&&row.action==='export'));
  });
  await t.test('FHIR exports four resource types and safely stages an identical retry',async()=>{
    const token=tokens.patient.accessToken;
    const examples={
      Patient:tokens.patient.user.patient_id,
      Appointment:'2bdc4604-bf0c-49af-95a8-bed13dd012df',
      Encounter:'8ef51792-f8e7-412a-a35d-e546abd98560',
      Observation:'098c9430-cc8c-408c-8826-3075f4b2a64f',
    };
    mkdirSync('evidence/fhir',{recursive:true});
    for(const [type,id] of Object.entries(examples)){
      const [status,body]=await call('/fhir/'+type+'/'+id,{token});
      assert.equal(status,200);
      assert.equal(body.resourceType,type);
      writeFileSync('evidence/fhir/'+type+'.json',JSON.stringify(body,null,2)+'\n');
    }
    const options={token:tokens.admin.accessToken,method:'POST',
      body:{resourceType:'Patient',id:randomUUID(),name:[{text:'Synthetic inbound record'}],birthDate:'1990-01-01'}};
    assert.equal((await call('/fhir/inbox',options))[0],201);
    assert.equal((await call('/fhir/inbox',options))[0],200);
    assert.equal((await call('/fhir/inbox',{...options,body:{...options.body,birthDate:'1991-01-01'}}))[0],409);
  });
  await t.test('sandbox worker delivers the persisted notification',async()=>{
    const owner=appointment.patient_id===tokens.patient.user.patient_id?'patient':'patient2';
    for(let attempt=0;attempt<10;attempt++){
      const [status,{data}]=await call('/notifications',{token:tokens[owner].accessToken});
      assert.equal(status,200);
      if(data.some(row=>row.status==='delivered')) return;
      await new Promise(resolve=>setTimeout(resolve,400));
    }
    assert.fail('Expected a sandbox delivery receipt');
  });
  await t.test('rescheduling retains appointment identity and changes duration',async()=>{
    const owner=appointment.patient_id===tokens.patient.user.patient_id?'patient':'patient2';
    const [status,{data}]=await call('/appointments/'+appointment.id+'/schedule',{
      token:tokens[owner].accessToken,method:'PATCH',body:{startsAt:appointment.starts_at,durationMinutes:6},
    });
    assert.equal(status,200);
    assert.equal(data.id,appointment.id);
    assert.equal(Date.parse(data.ends_at)-Date.parse(data.starts_at),360000);
  });
  await t.test('clinician and laboratory roles complete an authorized care workflow',async()=>{
    const desk=tokens.receptionist.accessToken;
    const doctor=tokens.doctor.accessToken;
    const lab=tokens.lab.accessToken;
    const path='/appointments/'+appointment.id;
    for(const status of ['confirmed','checked_in']){
      assert.equal((await call(path,{token:desk,method:'PATCH',body:{status}}))[0],200);
    }
    assert.equal((await call(path,{token:doctor,method:'PATCH',body:{status:'in_progress'}}))[0],200);
    const [created,{data:encounter}]=await call('/encounters',{token:doctor,method:'POST',body:{appointmentId:appointment.id,summary:'Synthetic integration test'}});
    assert.equal(created,201);
    const [,techs]=await call('/technicians',{token:doctor});
    const [ordered,{data:order}]=await call('/lab-orders',{token:doctor,method:'POST',body:{encounterId:encounter.id,technicianId:techs.data[0].id,testCode:'SYN-A'}});
    assert.equal(ordered,201);
    const workflow='/lab-orders/'+order.id;
    assert.equal((await call(workflow,{token:lab,method:'PATCH',body:{status:'collected'}}))[0],200);
    assert.equal((await call(workflow,{token:lab,method:'PATCH',body:{status:'reported'}}))[0],422);
    assert.equal((await call(workflow,{token:lab,method:'PATCH',body:{status:'reported',value:12,unit:'unit/A'}}))[0],200);
    assert.equal((await call(workflow,{token:lab,method:'PATCH',body:{status:'validated'}}))[0],200);
    assert.equal((await call('/encounters/'+encounter.id,{token:doctor,method:'PATCH',body:{status:'closed',released:true}}))[0],200);
    assert.equal((await call(path,{token:doctor,method:'PATCH',body:{status:'completed'}}))[0],200);
  });
  await t.test('administrator provisions and deactivates a synthetic staff account',async()=>{
    const token=tokens.admin.accessToken;
    const [,departments]=await call('/departments',{token});
    const [created,{data:staff}]=await call('/staff',{token,method:'POST',body:{
      email:randomUUID()+'@medicore.test',password:randomUUID(),displayName:'Synthetic review account',
      role:'nurse',departmentId:departments.data[0].id,
    }});
    assert.equal(created,201);
    const [deactivated,{data}]=await call('/staff/'+staff.id,{token,method:'PATCH',body:{active:false}});
    assert.equal(deactivated,200);
    assert.equal(data.active,false);
  });
  await t.test('refresh rotates and logout revokes access',async()=>{
    const old=tokens.billing;
    const refresh={method:'POST',body:{refreshToken:old.refreshToken}};
    const [status,{data}]=await call('/auth/refresh',refresh);
    assert.equal(status,200);
    assert.equal((await call('/auth/refresh',refresh))[0],401);
    assert.equal((await call('/auth/logout',{method:'POST',token:data.accessToken}))[0],200);
    assert.equal((await call('/me',{token:old.accessToken}))[0],401);
  });
});

