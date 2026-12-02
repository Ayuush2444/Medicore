const operations: Array<[string,string,string,string,object?]> = [
  ['post','/auth/login','Create a session','public',{email:'patient@medicore.test',password:'{local-demo-password}'}],
  ['post','/auth/refresh','Rotate the refresh token','public',{refreshToken:'{refresh-token}'}],
  ['post','/auth/logout','Revoke the active session','authenticated'],
  ['get','/me','Read the current identity','authenticated'],
  ['get','/patients','List permitted patient demographics','patient, receptionist, admin'],
  ['post','/patients','Register a synthetic patient','receptionist, admin',{fullName:'Synthetic Person',birthDate:'1990-06-15'}],
  ['post','/staff','Provision a synthetic staff account','admin',{email:'new@medicore.test',password:'{local-staff-password}',displayName:'Synthetic Staff',role:'nurse',departmentId:'{department-id}'}],
  ['patch','/staff/{id}','Activate or deactivate a staff account','admin',{active:false}],
  ['get','/technicians','List active laboratory technicians','doctor, admin'],
  ['post','/schedules','Add provider availability','admin',{providerId:'{provider-id}',startsAt:'2026-12-03T08:00:00+05:30',endsAt:'2026-12-03T12:00:00+05:30'}],
  ['post','/care-assignments','Assign a nurse to a patient','admin',{staffId:'{staff-id}',patientId:'{patient-id}'}],
  ['patch','/appointments/{id}/schedule','Reschedule an appointment','patient, receptionist, admin',{startsAt:'2026-12-03T09:00:00+05:30',durationMinutes:20}],
  ['patch','/encounters/{id}','Update encounter release or close an encounter','doctor',{status:'closed',released:true}],
  ['get','/staff','List staff','admin'],
  ['get','/departments','List departments','receptionist, admin'],
  ['post','/departments','Create a department','admin',{name:'Synthetic Department',description:'Local demonstration'}],
  ['get','/providers','List active doctors','patient, receptionist, doctor, nurse, admin'],
  ['get','/schedules','List availability for a provider','patient, receptionist, doctor, nurse, admin'],
  ['get','/appointments','List authorized appointments','patient, receptionist, doctor, nurse, admin'],
  ['post','/appointments','Request an appointment','patient, receptionist, admin',{providerId:'{provider-id}',startsAt:'2026-12-03T08:00:00+05:30',durationMinutes:20}],
  ['patch','/appointments/{id}','Change appointment status','patient, doctor, receptionist, admin',{status:'cancelled'}],
  ['get','/waiting-list','List waiting entries','receptionist, admin'],
  ['post','/waiting-list','Add waiting entry','receptionist, admin',{patientId:'{patient-id}',providerId:'{provider-id}'}],
  ['get','/encounters','List permitted encounters','patient, doctor, nurse'],
  ['post','/encounters','Open encounter','doctor',{appointmentId:'{appointment-id}',summary:'Synthetic encounter',released:false}],
  ['get','/diagnoses','List clinician-entered diagnoses','doctor'],
  ['post','/diagnoses','Record a diagnosis','doctor',{encounterId:'{encounter-id}',code:'SYN',description:'Synthetic clinician entry'}],
  ['get','/prescriptions','List prescriptions','patient, doctor'],
  ['post','/prescriptions','Record a prescription','doctor',{encounterId:'{encounter-id}',medication:'Synthetic medication',instructions:'Synthetic entry'}],
  ['get','/observations','List nursing observations','nurse, doctor'],
  ['post','/observations','Record a nursing observation','nurse',{encounterId:'{encounter-id}',note:'Synthetic observation'}],
  ['get','/lab-orders','List permitted lab orders','doctor, lab'],
  ['post','/lab-orders','Request a synthetic lab test','doctor',{encounterId:'{encounter-id}',technicianId:'{staff-id}',testCode:'SYN-A'}],
  ['patch','/lab-orders/{id}','Advance an assigned lab order','lab',{status:'reported',value:14,unit:'unit/A'}],
  ['get','/lab-results','List permitted laboratory results','patient, doctor, nurse, lab'],
  ['get','/invoices','List permitted invoices','patient, billing'],
  ['post','/invoices','Create invoice','billing',{patientId:'{patient-id}',description:'Synthetic invoice',amountCents:2000}],
  ['post','/invoices/{id}/payments','Record simulated payment','billing',{reference:'SYN-PAY-001'}],
  ['get','/consents','Read own consents','patient'],
  ['put','/consents/{scope}','Update own consent','patient',{granted:true}],
  ['get','/audit','Review audit activity','admin'],
  ['get','/notifications','Read own sandbox notifications','patient'],
  ['get','/fhir/{type}/{id}','Export a consented FHIR subset','patient'],
  ['post','/fhir/inbox','Stage synthetic FHIR import','admin',{resourceType:'Patient',id:'sample',name:[{text:'Synthetic Person'}],birthDate:'1990-06-15'}],
];

const paths:Record<string,Record<string,unknown>> = {};
for (const [method,path,summary,roles,example] of operations) {
  const parameters:unknown[] = [];
  for (const match of path.matchAll(/\{([^}]+)\}/g)) {
    parameters.push({name:match[1],in:'path',required:true,schema:{type:'string'}});
  }
  if(method==='get'&&['/patients','/appointments'].includes(path)) {
    parameters.push(...['page','limit','q'].map(name=>({name,in:'query',schema:{type:name==='q'?'string':'integer'}})));
  }
  if(path==='/schedules'&&method==='get') parameters.push({name:'providerId',in:'query',required:true,schema:{type:'string',format:'uuid'}});
  if(path==='/appointments'&&method==='post') parameters.push({name:'Idempotency-Key',in:'header',required:true,schema:{type:'string',minLength:8,maxLength:128}});
  (paths[path]??={})[method]={
    summary,description:'Authorized roles: '+roles,
    security:roles==='public'?[]:[{bearerAuth:[]}], parameters,
    ...(example?{requestBody:{required:true,content:{'application/json':{schema:{type:'object'},example}}}}:{}),
    responses:Object.fromEntries([[200,'Success'],[201,'Created'],[400,'Malformed JSON'],[401,'Authentication required'],[403,'Role access denied'],[404,'Related record unavailable'],[409,'Conflict'],[422,'Validation failed'],[429,'Rate limited'],[500,'Service error']].map(([code,description])=>[code,{description}])),
  };
}
export const openapi = {
  openapi:'3.0.3', info:{title:'MediCore Hospital API',version:'1.0.0'},
  servers:[{url:'/api/v1'}], paths,
  components:{securitySchemes:{bearerAuth:{type:'http',scheme:'bearer',bearerFormat:'JWT'}}},
};

export const postman = {
  info:{name:'MediCore Local API',schema:'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'},
  variable:['baseUrl','accessToken','id','scope','type','providerId','idempotencyKey'].map(key=>({key,value:key==='baseUrl'?'http://localhost:3000/api/v1':key==='scope'?'clinical':key==='type'?'Patient':''})),
  auth:{type:'bearer',bearer:[{key:'token',value:'{{accessToken}}',type:'string'}]},
  item:operations.map(([method,path,name,roles,example])=>({name,request:{
    method:method.toUpperCase(),
    url:'{{baseUrl}}'+path.replace(/\{([^}]+)\}/g,'{{$1}}')+(path==='/schedules'&&method==='get'?'?providerId={{providerId}}':''),
    ...(roles==='public'?{auth:{type:'noauth'}}:{}),
    ...(example?{body:{mode:'raw',raw:JSON.stringify(example,null,2),options:{raw:{language:'json'}}}}:{}),
    ...(path==='/appointments'&&method==='post'?{header:[{key:'Idempotency-Key',value:'{{idempotencyKey}}'}]}:{}),
  }})),
};

