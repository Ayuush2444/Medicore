'use client';
import { useState } from 'react';
type Field = [name:string,label:string,type:string];
type Form = { title:string; fields:Field[]; method?:string; route?:string };
const forms:Record<string,Form> = {
 'receptionist/Patients':{title:'Register patient',fields:[['fullName','Full name','text'],['birthDate','Date of birth','date']]},
 'admin/Patients':{title:'Register patient',fields:[['fullName','Full name','text'],['birthDate','Date of birth','date']]},
 'admin/Staff':{title:'Provision staff account',fields:[['displayName','Name','text'],['email','Synthetic email','email'],['password','Temporary password','password'],['role','Role (doctor, nurse, lab, billing, receptionist)','text'],['departmentId','Department record ID','text']]},
 'admin/Departments':{title:'Create department',fields:[['name','Department name','text'],['description','Description','text']]},
 'receptionist/Waiting list':{title:'Add waiting list entry',fields:[['patientId','Patient record ID','text'],['providerId','Provider record ID','text']]},
 'doctor/Encounters':{title:'Open encounter',fields:[['appointmentId','Appointment record ID','text'],['summary','Synthetic encounter summary','text']]},
 'doctor/Diagnoses':{title:'Record clinician-entered diagnosis',fields:[['encounterId','Encounter record ID','text'],['code','Code','text'],['description','Description','text']]},
 'doctor/Prescriptions':{title:'Record prescription',fields:[['encounterId','Encounter record ID','text'],['medication','Synthetic medication','text'],['instructions','Clinician-entered instructions','text']]},
 'doctor/Lab orders':{title:'Request laboratory test',fields:[['encounterId','Encounter record ID','text'],['technicianId','Technician record ID','text'],['testCode','Test code (SYN-A or SYN-B)','text']]},
 'nurse/Observations':{title:'Record observation',fields:[['encounterId','Encounter record ID','text'],['note','Observation','text']]},
 'billing/Invoices':{title:'Create invoice',fields:[['patientId','Patient record ID','text'],['description','Description','text'],['amountCents','Amount in cents','number']]},
};

export function RecordForm({section,role,send,onSuccess}:{section:string;role:string;send:(path:string,method:string,body:unknown)=>Promise<unknown>;onSuccess:(message:string)=>void}) {
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const form=forms[role+'/'+section];
  const isConsent=section==='Consents'&&role==='patient';
  if (!form&&!isConsent) return null;
  return <div>{!open?<button className="primary" onClick={()=>setOpen(true)}>{form?.title??'Change consent'}</button>:
    <form className="panel booking" onSubmit={async event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      setError('');setBusy(true);
      try {
        if(isConsent) await send('/consents/'+data.get('scope'),'PUT',{granted:data.get('decision')==='grant'});
        else if(form) {
          const body=Object.fromEntries(form.fields.map(([name,,type])=>[name,type==='number'?Number(data.get(name)):data.get(name)]));
          await send('/'+section.toLowerCase().replaceAll(' ','-'),'POST',body);
        }
        setOpen(false);onSuccess(isConsent?'Consent updated.':'Record created.');
      }catch(error){setError(error instanceof Error?error.message:'Unable to save the record.');}
      finally{setBusy(false);}
    }}><h2>{form?.title??'Change consent'}</h2><div className="fields">
      {isConsent?<><label>Scope<select name="scope"><option value="clinical">Clinical access</option><option value="exchange">FHIR exchange</option></select></label><label>Decision<select name="decision"><option value="grant">Grant consent</option><option value="withdraw">Withdraw consent</option></select></label></>:form?.fields.map(([name,label,type])=><label key={name}>{label}<input name={name} type={type} required maxLength={4000}/></label>)}
    </div>{error&&<p role="alert" className="error">{error}</p>}<div className="actions"><button className="primary" disabled={busy}>Save</button><button type="button" disabled={busy} onClick={()=>{setOpen(false);setError('');}}>Cancel</button></div></form>}</div>;
}
