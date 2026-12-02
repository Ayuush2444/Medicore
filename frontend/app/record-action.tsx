'use client';
import { useState } from 'react';

type Row = Record<string,string|number|boolean|null>;
const nextLab:Record<string,string>={ordered:'collected',collected:'reported',reported:'validated'};

export function RecordAction({role,section,row,send,complete}:{role:string;section:string;row:Row;send:(path:string,method:string,body:unknown)=>Promise<unknown>;complete:()=>void}) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const lab=role==='lab'&&section==='Lab orders';
  const invoice=role==='billing'&&section==='Invoices'&&row.status==='open';
  const reschedule=section==='Appointments'&&['admin','receptionist','patient'].includes(role)&&
    ['requested','confirmed'].includes(String(row.status))&&Date.parse(String(row.starts_at))>Date.now();
  const staff=role==='admin'&&section==='Staff'&&row.role!=='admin';
  const encounter=role==='doctor'&&section==='Encounters'&&row.status==='open';
  const next=lab?nextLab[String(row.status)]:undefined;
  if(!next&&!invoice&&!reschedule&&!staff&&!encounter) return null;
  if(!open) return <button onClick={()=>setOpen(true)}>{reschedule?'Reschedule':staff?(row.active?'Deactivate':'Activate'):encounter?'Close encounter':invoice?'Record payment':next==='reported'?'Enter result':'Mark '+next}</button>;
  return <form onSubmit={async event=>{
    event.preventDefault();
    const data=new FormData(event.currentTarget);setBusy(true);setError('');
    try{
      if(reschedule) await send('/appointments/'+row.id+'/schedule','PATCH',{startsAt:new Date(String(data.get('startsAt'))).toISOString(),durationMinutes:Number(data.get('durationMinutes'))});
      else if(staff) await send('/staff/'+row.id,'PATCH',{active:!row.active});
      else if(encounter) await send('/encounters/'+row.id,'PATCH',{status:'closed',released:data.get('released')==='on'});
      else if(invoice) await send('/invoices/'+row.id+'/payments','POST',{reference:data.get('reference')});
      else await send('/lab-orders/'+row.id,'PATCH',{status:next,...(next==='reported'?{value:Number(data.get('result')),unit:row.test_code==='SYN-A'?'unit/A':'unit/B'}:{})});
      setOpen(false);complete();
    }catch(err){setError(err instanceof Error?err.message:'Unable to save.');}
    finally{setBusy(false);}
  }}>
    {reschedule&&<><label>New start time<input name="startsAt" type="datetime-local" required/></label><label>Duration in minutes<input name="durationMinutes" type="number" min="5" max="120" defaultValue={20} required/></label></>}
    {encounter&&<label><input name="released" type="checkbox" defaultChecked={Boolean(row.released)}/>Release summary to patient</label>}
    {invoice&&<label>Simulated payment reference<input name="reference" required maxLength={80}/></label>}
    {next==='reported'&&<label>Synthetic result value<input name="result" type="number" step="any" required/></label>}
    {error&&<p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>Confirm</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setError('');}}>Cancel</button>
  </form>;
}
