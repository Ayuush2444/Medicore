'use client';
import { RecordForm } from './record-form';
import { AppointmentChart } from './appointment-chart';
import { RecordAction } from './record-action';
import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

type User = { display_name:string; role:string; patient_id:string|null };
type Session = { user:User; accessToken:string; refreshToken:string };
type Row = Record<string, string | number | boolean | null>;
type Page = { items:Row[]; page:number; hasMore:boolean };
const roleNames:Record<string,string> = {patient:'Patient',receptionist:'Receptionist',doctor:'Doctor',nurse:'Nurse',lab:'Laboratory Technician',billing:'Billing Officer',admin:'Hospital Administrator'};
const sections:Record<string,string[]> = {
 patient:['Appointments','Patients','Encounters','Consents','Prescriptions','Lab results','Invoices','Notifications'],
 receptionist:['Appointments','Patients','Departments','Waiting list'],
 doctor:['Appointments','Encounters','Diagnoses','Prescriptions','Lab orders','Lab results'],
 nurse:['Appointments','Encounters','Observations','Lab results'],
 lab:['Lab orders','Lab results'],billing:['Invoices'],
 admin:['Appointments','Patients','Departments','Staff','Audit'],
};
const columnNames:Record<string,string> = {id:'Record ID',starts_at:'Start time',ends_at:'End time',full_name:'Name',display_name:'Name',birth_date:'Date of birth',created_at:'Created',patient_name:'Patient',provider_name:'Provider',amount_cents:'Amount'};
const excluded = new Set(['user_id','patient_id','provider_id','author_id','technician_id','actor_id','resource_id','request_id','order_id','encounter_id','appointment_id']);
const bookingRoles = ['patient','receptionist','admin'];
const transitions:Record<string,string[]> = {requested:['confirmed','cancelled'],confirmed:['checked_in','cancelled','no_show'],checked_in:['in_progress'],in_progress:['completed']};
const can = (role:string, status:string) => role==='admin' || (role==='patient' && status==='cancelled') || (role==='doctor' && ['in_progress','completed'].includes(status)) || (role==='receptionist' && ['confirmed','cancelled','checked_in','no_show'].includes(status));
async function request<T>(route:string, token?:string, method='GET', body?:unknown, key?:string):Promise<T> {
  const response = await fetch('/api/v1'+route,{method,headers:{
    ...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{}),...(key?{'Idempotency-Key':key}:{}),
  },body:body?JSON.stringify(body):undefined});
  const result = await response.json().catch(()=>null);
  if (!response.ok) throw new Error(result?.error ?? 'Unable to reach the service.');
  return result.data;
}
const actionLabels:Record<string,string>={confirmed:'Confirm',cancelled:'Cancel',checked_in:'Check in',in_progress:'Start visit',completed:'Complete',no_show:'Mark no-show'};
function human(value:string){return value.replaceAll('_',' ');}
function display(key:string,value:Row[string]) {
  if (value === null) return '—';
  if (typeof value === 'boolean') return value?'Yes':'No';
  if (key.endsWith('_at')) return new Date(String(value)).toLocaleString();
  if (key==='birth_date') return String(value).slice(0,10);
  if (key==='amount_cents') return (Number(value)/100).toFixed(2);
  return human(String(value));
}
function Login({onSession}:{onSession:(session:Session)=>void}) {
  const {register,handleSubmit,setError,formState:{errors}} = useForm<{email:string;password:string}>();
  const login = useMutation({mutationFn:(body:unknown)=>request<Session>('/auth/login',undefined,'POST',body),onSuccess:onSession});
  return <main className="login"><section className="intro"><div className="brand"><span className="mark">+</span> MEDICORE</div><div><p className="eyebrow">Hospital operations</p><h1>Hospital, Appointment & Patient Care Management Platform</h1></div><p className="subtle">Local demonstration with synthetic records.</p></section><section className="login-content"><form onSubmit={handleSubmit(data=>{
    const parsed=z.object({email:z.email(),password:z.string().min(1)}).safeParse(data);
    if(!parsed.success){for(const issue of parsed.error.issues)setError(issue.path[0] as 'email'|'password',{message:issue.message});return;}
    login.mutate(parsed.data);
  })}><h2>Sign in</h2><label>Email address<input type="email" autoComplete="username" {...register('email',{required:'Enter your email address'})}/></label>{errors.email&&<div className="error">{errors.email.message}</div>}
  <label>Password<input type="password" autoComplete="current-password" {...register('password',{required:'Enter your password'})}/></label>{errors.password&&<div className="error">{errors.password.message}</div>}
  {login.isError&&<p className="error" role="alert">{login.error.message}</p>}<button className="primary" disabled={login.isPending}>{login.isPending?'Signing in…':'Sign in'}</button></form></section></main>;
}
function Booking({session,onClose,onBooked}:{session:Session;onClose:()=>void;onBooked:()=>void}) {
  const token=session.accessToken;
  const [providerId,setProviderId]=useState('');
  const schedule=useQuery({queryKey:['schedule',providerId],queryFn:()=>request<Row[]>('/schedules?providerId='+providerId,token),enabled:!!providerId});
  const [key,setKey]=useState(() => crypto.randomUUID());
  const providers=useQuery({queryKey:['providers'],queryFn:()=>request<Row[]>('/providers',token)});
  const patients=useQuery({queryKey:['booking-patients'],queryFn:()=>request<Page>('/patients?limit=100',token),enabled:session.user.role!=='patient'});
  const mutation=useMutation({mutationFn:(body:unknown)=>request('/appointments',token,'POST',body,key),onSuccess:onBooked});
  return <form className="panel booking" onChange={()=>{setKey(crypto.randomUUID());mutation.reset();}} onSubmit={event=>{
    event.preventDefault(); const values=new FormData(event.currentTarget);
    const startsAt=new Date(String(values.get('startsAt')));
    if(!Number.isFinite(startsAt.getTime())) return;
    mutation.mutate({providerId:values.get('providerId'),startsAt:startsAt.toISOString(),durationMinutes:Number(values.get('durationMinutes')),...(session.user.role!=='patient'?{patientId:values.get('patientId')}: {})});
  }}>
    <h2>Request appointment</h2>
    {(providers.isError||patients.isError)&&<p className="error" role="alert">Unable to load booking options.</p>}
    <div className="fields">
      {session.user.role!=='patient'&&<label>Patient<select name="patientId" required><option value="">Choose a patient</option>{patients.data?.items.map(row=><option key={String(row.id)} value={String(row.id)}>{row.full_name}</option>)}</select></label>}
      <label>Provider<select name="providerId" required value={providerId} onChange={event=>setProviderId(event.target.value)}><option value="">Choose a provider</option>{providers.data?.map(row=><option key={String(row.id)} value={String(row.id)}>{row.display_name}</option>)}</select></label>
      <label>Start time ({Intl.DateTimeFormat().resolvedOptions().timeZone})<input required type="datetime-local" name="startsAt"/></label>
      <label>Duration in minutes<input required type="number" min="5" max="120" defaultValue="20" name="durationMinutes"/></label>
    </div>
    {schedule.data&&<p className="subtle">{schedule.data.length?("Next windows: "+schedule.data.slice(0,3).map(row=>display("starts_at",row.starts_at)+" to "+display("ends_at",row.ends_at)).join(" · ")):"No upcoming availability."}</p>}
    {mutation.isError&&<p className="error" role="alert">{mutation.error.message}</p>}
    <div className="actions"><button className="primary" disabled={mutation.isPending}>Submit request</button><button type="button" onClick={onClose}>Close</button></div>
  </form>;
}
function Dashboard({session,onExit}:{session:Session;onExit:()=>void}) {
  const {user,accessToken:token}=session;
  const [section,setSection]=useState(sections[user.role][0]);
  const [page,setPage]=useState(1);
  const [q,setQ]=useState('');
  const [booking,setBooking]=useState(false);
  const [notice,setNotice]=useState('');
  const [confirmation,setConfirmation]=useState<{id:string;status:string}|null>(null);
  const paginated=['Appointments','Patients'].includes(section);
  const actionColumn=(section==='Staff'&&user.role==='admin')||(section==='Encounters'&&user.role==='doctor')||section==='Appointments'||(section==='Invoices'&&user.role==='billing')||(section==='Lab orders'&&user.role==='lab');
  const route='/'+section.toLowerCase().replaceAll(' ','-');
  const rows=useQuery({queryKey:[section,page,q],queryFn:()=>request<Row[]|Page>(route+(paginated?'?'+new URLSearchParams({page:String(page),q}):''),token)});
  const change=useMutation({mutationFn:({id,status}:{id:string;status:string})=>request('/appointments/'+id,token,'PATCH',{status}),onSuccess:()=>{setNotice('Appointment updated.');setConfirmation(null);void rows.refetch();}});
  const logout=useMutation({mutationFn:()=>request('/auth/logout',token,'POST'),onSuccess:onExit});
  const items=Array.isArray(rows.data)?rows.data:rows.data?.items??[];
  const keys=Object.keys(items[0]??{}).filter(key=>!excluded.has(key));
  return <div className="shell">
    <aside><div className="brand"><span className="mark">+</span> MEDICORE</div><nav aria-label="Workspace">{sections[user.role].map(label=><button key={label} aria-current={label===section?'page':undefined} onClick={()=>{setSection(label);setPage(1);setQ('');setBooking(false);setNotice('');setConfirmation(null);change.reset();}}>{label}</button>)}</nav></aside>
    <main><header className="top"><div><strong>{user.display_name}</strong><span>{roleNames[user.role]}</span></div><button onClick={()=>logout.mutate()} disabled={logout.isPending}>Sign out</button></header>
    <div className="workspace"><div className="heading"><div><p className="eyebrow">{roleNames[user.role]} workspace</p><h1>{section==='Patients'&&user.role==='patient'?'My profile':section}</h1></div>{section==='Appointments'&&bookingRoles.includes(user.role)&&<button className="primary" onClick={()=>setBooking(!booking)}>Request appointment</button>}</div>
    {logout.isError&&<p className="error" role="alert">{logout.error.message} <button onClick={onExit}>Return to sign-in</button></p>}
    {notice&&<p className="notice" role="status">{notice}</p>}{booking&&<Booking session={session} onClose={()=>setBooking(false)} onBooked={()=>{setBooking(false);setNotice('Appointment requested.');void rows.refetch();}}/>}
    {section==='Appointments'&&items.length>0&&<AppointmentChart statuses={items.map(row=>String(row.status))}/>}
    <RecordForm key={section} section={section} role={user.role} send={(path,method,body)=>request(path,token,method,body)} onSuccess={message=>{setNotice(message);void rows.refetch();}}/>
<section className="panel results">
    {paginated&&<label className="search">Search<input type="search" value={q} onChange={event=>{setQ(event.target.value);setPage(1);}} placeholder={section==='Patients'?'Patient name':'Patient or provider'}/></label>}
    {rows.isPending&&<p role="status">Loading records…</p>}
    {rows.isError&&<p className="error" role="alert">{rows.error.message} <button onClick={()=>void rows.refetch()}>Try again</button></p>}
    {rows.isSuccess&&items.length===0&&<p className="subtle">No records found.</p>}
    {items.length>0&&<div className="table-wrap"><table aria-label={section}><thead><tr>{keys.map(key=><th key={key}>{columnNames[key]??human(key)}</th>)}{actionColumn&&<th>Actions</th>}</tr></thead><tbody>{items.map((row,index)=><tr key={String(row.id??index)}>{keys.map(key=><td key={key}>{key==='status'?<span className="badge">{display(key,row[key])}</span>:display(key,row[key])}</td>)}
    {section==='Appointments'&&<td>{transitions[String(row.status)]?.filter(status=>can(user.role,status)).map(status=><button key={status} onClick={()=>{change.reset();setConfirmation({id:String(row.id),status});}}>{actionLabels[status]}</button>)}<RecordAction role={user.role} section={section} row={row} send={(path,method,body)=>request(path,token,method,body)} complete={()=>{setNotice('Appointment rescheduled.');void rows.refetch();}}/></td>}{actionColumn&&section!=='Appointments'&&<td><RecordAction role={user.role} section={section} row={row} send={(path,method,body)=>request(path,token,method,body)} complete={()=>{setNotice('Record updated.');void rows.refetch();}}/></td>}</tr>)}</tbody></table></div>}
    {paginated&&rows.isSuccess&&<footer className="pagination"><button disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page}</span><button disabled={Array.isArray(rows.data)||!rows.data?.hasMore} onClick={()=>setPage(page+1)}>Next</button></footer>}
    </section>
    {confirmation&&<section className="panel booking" aria-label="Confirm appointment update"><h2>{human(confirmation.status)} appointment?</h2>{change.isError&&<p className="error" role="alert">{change.error.message}</p>}<div className="actions"><button className="primary" disabled={change.isPending} onClick={()=>change.mutate(confirmation)}>Confirm change</button><button disabled={change.isPending} onClick={()=>setConfirmation(null)}>Go back</button></div></section>}
    </div></main>
  </div>;
}
export default function Home(){
  const [session,setSession]=useState<Session|null>(null);
  const [cache]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false}}}));
  useEffect(()=>{
    if(!session) return;
    let active=true;
    const timer=setTimeout(()=>{
      void request<Session>('/auth/refresh',undefined,'POST',{refreshToken:session.refreshToken})
        .then(next=>{if(active)setSession(next);})
        .catch(()=>{if(active){cache.clear();setSession(null);}});
    },8*60*1000);
    return ()=>{active=false;clearTimeout(timer);};
  },[session,cache]);
  return <QueryClientProvider client={cache}>{session?<Dashboard session={session} onExit={()=>{cache.clear();setSession(null);}}/>:<Login onSession={setSession}/>}</QueryClientProvider>;
}
