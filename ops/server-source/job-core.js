const UNKNOWN='unknown';
const PAY_LAW=new Set(['CA','CO','WA','NY','IL','MD','MN','HI','VT','MA','NJ','DC']);
const ROLE_FAMILIES=['party_chief','instrument_operator','rod_chain','survey_technician','cad_technician','project_surveyor',
'licensed_surveyor','survey_manager','gis_mapping','uas_lidar','hydrographic','construction_layout','other'];
const SENIORITY_LEVELS=['entry','mid','senior','lead'];
const PROJECT_TYPES=['boundary','alta','topographic','construction','subdivision','route_corridor','utility','transportation','energy',
'hydrographic','geodetic_control','mining','elevation_certificate','as_built','mapping_gis','cadastral','other'];
const WORK_STYLES=['field','office','hybrid','remote'];
const TRAVEL_LEVELS=['none','occasional','frequent','extensive'];
const RELOCATION_LEVELS=['none','partial','full','negotiable'];
const relocationOffered=r=>!!r&&['partial','full','negotiable'].includes(r.level);
function pickRelocation(r){
if(r===null)return{level:UNKNOWN};
if(typeof r!=='object')bad('Relocation must be an object.');
const level=enumOrUnknown(r.level,RELOCATION_LEVELS,'relocation')||UNKNOWN;
const amount=r.amount===undefined||r.amount===null||r.amount===''?undefined:Math.round(Number(r.amount));
if(amount!==undefined&&!(amount>0&&amount<=250000))bad('Relocation amount must be between $1 and $250,000.');
const note=clean(r.note,200);
return{level,...(relocationOffered({level})&&amount!==undefined?{amount}:{}),...(relocationOffered({level})&&note?{note}:{})};
}
const PAY_TYPES=['hourly','annual'];
const CRED_KINDS=['PLS','SIT','CST','PE','FAA_PART_107','CFEDS','GISP','CDL','OSHA_10','OTHER'];
const CRED_REQUIREMENTS=['required_at_start','preferred','obtainable_after_hire'];
const HOURS_PER_YEAR=2080;
const RECO_VERSION='reco-v1';
const ALERT_MIN_SCORE=50;
const JOB_TERM_DAYS=30;
const bad=message=>{throw Object.assign(new Error(message),{status:400});};
const enumOrUnknown=(v,list,name)=>{
if(v===undefined||v===null||v==='')return undefined;
if(v===UNKNOWN||list.includes(v))return v;
bad(`Unknown ${name}: ${String(v).slice(0,40)}.`);
};
const tagList=(v,name,max=30)=>{
if(v===undefined)return undefined;
if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=='string'||x.length>60))bad(`${name}: up to ${max} entries of 60 characters.`);
return[...new Set(v.map(x=>x.trim()).filter(Boolean))];
};
const stateCode=v=>{const s=clean(v,3).toUpperCase();return US_STATES_SRV[s]?s:null;};
function pickStructured(body){
const out={};
if(!body||typeof body!=='object')return out;
if('roleFamily'in body)out.roleFamily=enumOrUnknown(body.roleFamily,ROLE_FAMILIES,'role family');
if('seniority'in body)out.seniority=enumOrUnknown(body.seniority,SENIORITY_LEVELS,'seniority');
if('workStyle'in body)out.workStyle=enumOrUnknown(body.workStyle,WORK_STYLES,'work style');
if('projectTypes'in body){
const list=tagList(body.projectTypes,'Project types',16)||[];
for(const p of list)if(!PROJECT_TYPES.includes(p))bad(`Unknown project type: ${p}.`);
out.projectTypes=list;
}
if('equipment'in body)out.equipment=tagList(body.equipment,'Equipment');
if('software'in body)out.software=tagList(body.software,'Software');
if('reportingOfficeId'in body)out.reportingOfficeId=body.reportingOfficeId?clean(body.reportingOfficeId,120):null;
if('workLocation'in body){
const w=body.workLocation;
if(w===null)out.workLocation=null;
else{
if(typeof w!=='object')bad('Work location must have a city and state.');
const st=stateCode(w.state);
if(!st)bad('Work location needs a valid state.');
out.workLocation={city:clean(w.city,100),state:st};
}
}
if('workRegion'in body){
const r=body.workRegion||{};
const states=Array.isArray(r.states)?r.states.map(stateCode):[];
if(states.some(s=>!s)||states.length>20)bad('Work region: up to 20 valid states.');
out.workRegion={states:[...new Set(states)],description:clean(r.description,200)};
}
if('travel'in body){
const tr=body.travel||{};
const level=enumOrUnknown(tr.level,TRAVEL_LEVELS,'travel level')||UNKNOWN;
const percent=tr.percent===undefined||tr.percent===null||tr.percent===''?undefined:Number(tr.percent);
if(percent!==undefined&&!(percent>=0&&percent<=100))bad('Travel percent must be 0–100.');
out.travel={level,...(percent!==undefined?{percent}:{}),...(typeof tr.overnight==='boolean'?{overnight:tr.overnight}:{})};
}
if('relocation'in body)out.relocation=pickRelocation(body.relocation);
if('compensation'in body){
const c=body.compensation||{};
const type=enumOrUnknown(c.type,PAY_TYPES,'pay type')||UNKNOWN;
const num=x=>(x===undefined||x===null||x===''?undefined:Number(x));
const min=num(c.min),max=num(c.max);
if(type===UNKNOWN)out.compensation={type};
else{
const[lo,hi]=type==='hourly'?[7,500]:[10000,1000000];
for(const v of[min,max])if(v!==undefined&&!(v>=lo&&v<=hi))bad(`${type==='hourly'?'Hourly':'Annual'} pay must be between ${lo} and ${hi}.`);
if(min===undefined&&max===undefined)bad('Give at least a minimum or maximum pay, or mark pay as unknown.');
if(min!==undefined&&max!==undefined&&min>max)bad('Minimum pay is above the maximum.');
out.compensation={type,...(min!==undefined?{min}:{}),...(max!==undefined?{max}:{}),currency:'USD'};
}
}
if('credentials'in body){
const list=Array.isArray(body.credentials)?body.credentials:bad('Credentials must be a list.');
if(list.length>10)bad('Up to 10 credentials.');
out.credentials=list.map(c=>{
const kind=String(c?.kind||'').toUpperCase();
if(!CRED_KINDS.includes(kind))bad(`Unknown credential: ${kind||'(blank)'}.`);
const jurisdiction=String(c?.jurisdiction||'ANY').toUpperCase()==='ANY'?'ANY':stateCode(c.jurisdiction)||bad('Credential state is not valid.');
if(!CRED_REQUIREMENTS.includes(c?.requirement))bad('Mark each credential as required at start, preferred, or obtainable after hire.');
return{kind,jurisdiction,requirement:c.requirement,...(c.label?{label:clean(c.label,80)}:{})};
});
}
return out;
}
function structuredView(job){
if(job.schema===2)return job;
const v={...job};
if(!job.imported){
const lvl={Entry:'entry',Mid:'mid',Senior:'senior'}[job.experienceLevel];
if(lvl&&!v.seniority)v.seniority=lvl;
}
const ws={'Field-Heavy':'field','Office-Heavy':'office',Hybrid:'hybrid',Remote:'remote'}[job.fieldOfficeSplit];
if(ws&&!v.workStyle)v.workStyle=ws;
if(job.isRemote&&!v.workStyle)v.workStyle='remote';
if(job.licenseRequired&&!v.credentials){
const kind={'SIT/LSIT':'SIT','PLS/RPLS/PSM':'PLS',CST:'CST','FAA Part 107':'FAA_PART_107'}[job.licenseRequired];
const st=stateCode(String(job.location||'').split(',').pop());
if(job.licenseRequired==='None')v.credentials=[];
else if(kind)v.credentials=[{kind,jurisdiction:st||'ANY',requirement:'required_at_start'}];
}
return v;
}
const annualize=(c,which)=>{
if(!c||c.type===UNKNOWN||!PAY_TYPES.includes(c.type))return null;
const v=c[which]??c[which==='max'?'min':'max'];
return v===undefined?null:c.type==='hourly'?v*HOURS_PER_YEAR:v;
};
function milesBetween(a,b){
const R=3958.8,rad=d=>(d*Math.PI)/180;
const dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng);
const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
return 2*R*Math.asin(Math.sqrt(h));
}
async function geocodePlace(city,state){
city=clean(city,100);state=stateCode(state);
if(!city||!state)return null;
const key=`place:${city}|${state}`.toLowerCase();
const cached=await one('SELECT lat,lng FROM geocode_cache WHERE key=?',key);
if(cached)return{lat:cached.lat,lng:cached.lng};
await nomWait();
try{
const r=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&city=${encodeURIComponent(city)}&state=${encodeURIComponent(US_STATES_SRV[state][0])}`,
{headers:{'User-Agent':'SurveyorScout/1.0 (websim project directory)',Accept:'application/json'}});
if(!r.ok)return null;
const[hit]=await r.json();
if(!hit)return null;
const loc={lat:Number(hit.lat),lng:Number(hit.lon)};
if(!Number.isFinite(loc.lat)||!Number.isFinite(loc.lng))return null;
await run('INSERT OR REPLACE INTO geocode_cache(key,lat,lng)VALUES(?,?,?)',key,loc.lat,loc.lng);
return loc;
}catch{return null;}
}
const parseCityState=s=>{const m=String(s||'').match(/^\s*([^,]+?)\s*,\s*([A-Za-z]{2})\b/);return m?{city:m[1],state:m[2].toUpperCase()}:null;};
async function refreshJobGeo(jobId,job,companyId){
let place=job.workLocation?.city?job.workLocation:null,coords=null,source='work_location';
if(!place&&job.reportingOfficeId){
const o=await one('SELECT city,state,lat,lng FROM org_offices WHERE id=? AND company_id=?',job.reportingOfficeId,companyId);
if(o){place={city:o.city,state:o.state};source='reporting_office';if(Number.isFinite(o.lat)&&Number.isFinite(o.lng))coords={lat:o.lat,lng:o.lng};}
}
if(!place){place=parseCityState(job.location);source='listing_text';}
if(place&&!coords)coords=await geocodePlace(place.city,place.state);
if(!coords){await run('DELETE FROM job_geo WHERE job_id=?',jobId);return null;}
await run(`INSERT INTO job_geo(job_id,lat,lng,state,place,source,updated_at)VALUES(?,?,?,?,?,?,?)ON CONFLICT(job_id)DO UPDATE SET lat=excluded.lat,lng=excluded.lng,state=excluded.state,place=excluded.place,source=excluded.source,updated_at=excluded.updated_at`,
jobId,coords.lat,coords.lng,place.state,`${place.city}, ${place.state}`,source,now());
return coords;
}
const JOB_ACTIONS={
publish:{from:['draft'],to:'active',review:true},
pause:{from:['active'],to:'paused'},
resume:{from:['paused'],to:'active',review:true},
renew:{from:['active','paused'],to:'active',review:true},
fill:{from:['active','paused'],to:'filled'},
close:{from:['draft','active','paused','pending_owner'],to:'closed'},
};
const STATUS_EDGES={'draft>active':'publish','active>paused':'pause','paused>active':'resume','active>filled':'fill','paused>filled':'fill',
'draft>closed':'close','active>closed':'close','paused>closed':'close','pending_owner>closed':'close','pending_owner>active':'approve_import'};
function actionFor(from,to){return from===to?null:STATUS_EDGES[`${from}>${to}`]||'invalid';}
async function jobReviewProblems(job,companyId){
const problems=[];
const firm=parse((await one('SELECT data FROM companies WHERE id=?',companyId))?.data);
if(['pending_review','rejected','merged'].includes(firm.listingStatus))problems.push('The company listing must be approved before its jobs are published.');
if(String(job.title||'').trim().length<4)problems.push('Add a job title.');
if(job.schema===2){
if(String(job.description||'').trim().length<80)problems.push('Describe the role in at least 80 characters.');
if(!job.roleFamily||job.roleFamily===UNKNOWN)problems.push('Choose a survey role family.');
if(!job.workStyle||job.workStyle===UNKNOWN)problems.push('Choose the work style (field, office, hybrid or remote).');
if(job.workStyle!=='remote'&&!job.reportingOfficeId&&!job.workLocation?.city)problems.push('Choose a reporting office or a work location.');
if(!job.compensation)problems.push('Give the pay range, or mark pay as unknown.');
if(!Array.isArray(job.credentials))problems.push('List required credentials, or confirm that none are required.');
}
if(job.reportingOfficeId&&!(await one('SELECT id FROM org_offices WHERE id=? AND company_id=?',job.reportingOfficeId,companyId)))
problems.push('The reporting office does not belong to this company.');
if(job.expiresAt&&Date.parse(job.expiresAt)<=Date.now())problems.push('Choose a future expiry date, or renew.');
const pst=String(job.workLocation?.state||(String(job.location||'').match(/,\s*([A-Za-z]{2})\b/)||[])[1]||'').toUpperCase(),cp=job.compensation;
if(PAY_LAW.has(pst)&&!(cp?cp.type!==UNKNOWN&&(cp.min||cp.max):/\d/.test(job.salaryRange||'')||job.minSalary||job.maxSalary))problems.push(`${US_STATES_SRV[pst]?.[0]||pst} law requires a pay range in job posts. Add one.`);
return problems;
}
async function transitionJob(me,row,action,extra={}){
const before=parse(row.data);
const spec=JOB_ACTIONS[action];
if(!spec)return fail('Unknown action.',400);
const expired=before.status==='active'&&before.expiresAt&&Date.parse(before.expiresAt)<=Date.now();
if(!spec.from.includes(before.status))return fail(`A ${before.status} job cannot be ${action==='fill'?'marked filled':`${action}d`}.`,409);
const t=now();
const data={...before,...extra,status:spec.to,statusChangedAt:t};
if(action==='renew'||(action==='publish'&&!data.expiresAt)||(action==='resume'&&expired)){
const base=Math.max(Date.now(),action==='renew'&&!expired?Date.parse(before.expiresAt)||Date.now():Date.now());
data.expiresAt=new Date(Math.min(base+JOB_TERM_DAYS*864e5,Date.now()+90*864e5)).toISOString();
if(action==='renew')data.renewedAt=t;
}
if(action==='publish'){data.publishedAt=t;data.postedDate=t.slice(0,10);}
if(spec.review){
const problems=await jobReviewProblems(data,row.company_id);
if(problems.length)return ok({error:problems[0],problems},422);
}
const res=await run('UPDATE jobs SET data=?,updated_at=? WHERE id=? AND updated_at IS ?',JSON.stringify(data),t,row.id,row.updated_at);
if(!res.meta?.changes)return fail('This job changed. Refresh and try again.',409);
if(!isPublicJob(data))await cancelJobOutbox(row.id,`job ${spec.to}`);
if(data.status==='active')await refreshJobGeo(row.id,data,row.company_id);
await enqueueRecoEvent('job',row.id);
await audit(me,`job.${action}`,'job',row.id,data.title||'Job');
return{job:{...data,id:row.id,companyId:row.company_id,organizationId:row.company_id}};
}
async function jobTransitionRoute(me,id,body){
const row=await one('SELECT*FROM jobs WHERE id=?',id);
if(!row)return NF();
if(!(await canManage(me,row.company_id,'jobs')))return fail('You cannot manage this job.',403);
if(!(await jobInScope(me,row.company_id,parse(row.data))))return fail('This job belongs to another office.',403);
if(parse(row.data).imported&&body.action!=='close')return fail('Imported jobs can only be closed here.',409);
const out=await transitionJob(me,row,body.action);
if(out instanceof Response)return out;
await later(processRecoEvents());
return ok(out);
}
async function createStructuredJob(me,companyId,body){
if(!(await canManage(me,companyId,'jobs')))return fail('You cannot post jobs for this company.',403);
const firm=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!firm)return fail('Company not found',404);
let base,structured;
const{status:_s,applyUrl:_a,...rest}=body||{};
const filled=Object.fromEntries(Object.entries(rest).filter(([,v])=>v!==''&&v!==null&&v!==undefined));
try{base=pickJob(filled);structured=pickStructured(filled);}catch(e){return fail(e.message,e.status||400);}
if(!base.title)return fail('Add a job title.');
if(structured.reportingOfficeId&&!(await one('SELECT id FROM org_offices WHERE id=? AND company_id=?',structured.reportingOfficeId,companyId)))
return fail('The reporting office does not belong to this company.',403);
if(!(await jobInScope(me,companyId,structured)))return fail('Choose one of your offices as the reporting office.',403);
const id=uid('job'),t=now();
const data={...base,...structured,schema:2,status:'draft',organizationId:companyId,slug:`${slugify(base.title)}-${id.slice(4,12)}`,createdBy:me.username||me.id};
if(!data.location){
const where=structured.workLocation||(structured.reportingOfficeId?await one('SELECT city,state FROM org_offices WHERE id=?',structured.reportingOfficeId):null);
data.location=where?.city?`${where.city}, ${where.state}`:structured.workStyle==='remote'?'Remote':'';
}
if(!data.description)data.description='';
await run('INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at)VALUES(?,?,?,?,?,?)',id,me.id,companyId,JSON.stringify(data),t,t);
return ok({job:{...data,id,companyId,organizationId:companyId},problems:await jobReviewProblems(data,companyId)});
}
async function orgJobsList(me,companyId){
if(!(await canManage(me,companyId,'jobs')))return fail('You cannot manage jobs for this company.',403);
const rows=await all('SELECT j.*,(SELECT COUNT(*)FROM applications a WHERE a.job_id=j.id)AS applicants FROM jobs j WHERE j.company_id=? ORDER BY j.updated_at DESC LIMIT 300',companyId);
const scope=await officeScope(me,companyId);
const jobs=[];
for(const r of rows){
const d=parse(r.data);
if(scope&&!scope.has(d.reportingOfficeId))continue;
jobs.push({...structuredView(d),id:r.id,companyId,organizationId:companyId,applicants:r.applicants,updatedAt:r.updated_at,
expired:d.status==='active'&&!!d.expiresAt&&Date.parse(d.expiresAt)<=Date.now(),
problems:['draft','paused'].includes(d.status)?await jobReviewProblems(d,companyId):[]});
}
return ok({jobs});
}
async function jobPreview(me,id){
const row=await one('SELECT*FROM jobs WHERE id=?',id);
if(!row)return NF();
if(!(await canManage(me,row.company_id,'jobs')))return fail('Not allowed',403);
if(!(await jobInScope(me,row.company_id,parse(row.data))))return fail('This job belongs to another office.',403);
const d=parse(row.data);
const firm=parse((await one('SELECT data FROM companies WHERE id=?',row.company_id))?.data);
const office=d.reportingOfficeId?await one('SELECT label,city,state FROM org_offices WHERE id=?',d.reportingOfficeId):null;
return ok({job:{...publicJobOut(row,d,firm,office),status:d.status},problems:await jobReviewProblems(d,row.company_id)});
}
function freshnessLabel(d,lastSeen){
const days=iso=>Math.max(0,Math.floor((Date.now()-Date.parse(iso))/864e5));
const ago=n=>(n===0?'today':n===1?'yesterday':`${n} days ago`);
if(d.imported){
lastSeen=[lastSeen,d.lastCheckedAt].filter(Boolean).sort().at(-1)||null;
if(!lastSeen)return{label:'Imported · last check unknown',stale:true};
const n=days(lastSeen);
return{label:`Seen on ${d.source?.sourceName||'the source'} ${ago(n)}`,stale:n>14,lastSeenAt:lastSeen};
}
const ref=d.renewedAt||d.publishedAt||d.postedDate;
if(!ref||!Number.isFinite(Date.parse(ref)))return{label:'Posting date unknown',stale:false};
return{label:`${d.renewedAt?'Renewed':'Posted'} ${ago(days(ref))}`,stale:false};
}
function publicJobOut(r,d,firm,office,geo=null,lastSeen=null){
const v=structuredView(d);
const out={...v,id:r.id,companyId:r.company_id,organizationId:r.company_id,companyName:jobEmployerName(d,firm),companySlug:firm.slug,
companyLocation:firm.location,reportingOffice:office?{id:d.reportingOfficeId,label:office.label,city:office.city,state:office.state}:null,
sourcing:d.imported?{kind:'imported',label:`Imported from ${d.source?.sourceName||'another job board'}`,applyOn:d.source?.sourceName||'the original posting',externalApply:true}
:{kind:'native',label:`Posted on Surveyor Scout by ${firm.name||'the employer'}`,externalApply:false},
freshness:freshnessLabel(d,lastSeen),workPlace:geo?.place||null,
applyDestination:d.imported?{kind:'external',host:hostOf(d.applyUrl),url:d.applyUrl,original:d.originalUrl||d.source?.link||d.applyUrl}:{kind:'native',host:'Surveyor Scout'}};
if(!d.imported)delete out.applyUrl;
delete out.createdBy;
return out;
}
async function loadPublicJobs(limit=2000){
const rows=await all(`SELECT j.*,c.data AS firm,g.lat,g.lng,g.state AS geo_state,g.place,o.label AS office_label,o.city AS office_city,o.state AS office_state,(SELECT MAX(fi.last_seen_at)FROM feed_items fi WHERE fi.job_id=j.id)AS last_seen FROM jobs j JOIN companies c ON c.id=j.company_id LEFT JOIN job_geo g ON g.job_id=j.id LEFT JOIN org_offices o ON o.id=json_extract(j.data,'$.reportingOfficeId')AND o.company_id=j.company_id WHERE json_extract(j.data,'$.status')='active' AND(json_extract(j.data,'$.expiresAt')IS NULL OR json_extract(j.data,'$.expiresAt')='' OR json_extract(j.data,'$.expiresAt')>?)ORDER BY j.rowid DESC LIMIT ?`,now(),limit);
return rows.map(r=>{
const d=parse(r.data),firm=parse(r.firm);
const geo=Number.isFinite(r.lat)?{lat:r.lat,lng:r.lng,state:r.geo_state,place:r.place}:null;
const office=r.office_label!==null&&r.office_label!==undefined?{label:r.office_label,city:r.office_city,state:r.office_state}:null;
return{row:r,data:d,view:structuredView(d),geo,out:publicJobOut(r,d,firm,office,geo,r.last_seen)};
});
}
const TRAVEL_RANK=Object.fromEntries(TRAVEL_LEVELS.map((l,i)=>[l,i]));
function matchQuery(j,query,origin){
const v=j.view;
let distance=null;
if(origin&&j.geo)distance=milesBetween(origin,j.geo);
if(origin&&query.radius){
const remote=v.workStyle==='remote';
const moves=query.relocation&&relocationOffered(v.relocation);
if(!remote&&!moves&&(distance===null||distance>query.radius))return null;
}
if(query.relocation&&!relocationOffered(v.relocation))return null;
if(query.q){
const blob=`${v.title} ${j.out.companyName} ${v.description||''} ${v.roleFamily||''} ${(v.equipment||[]).join(' ')} ${(v.software||[]).join(' ')}`.toLowerCase();
if(!query.q.toLowerCase().split(/\s+/).filter(Boolean).every(w=>blob.includes(w)))return null;
}
if(query.roleFamily&&v.roleFamily!==query.roleFamily)return null;
if(query.workStyle&&v.workStyle!==query.workStyle)return null;
if(query.source&&j.out.sourcing.kind!==query.source)return null;
if(query.minPay){
const top=annualize(v.compensation,'max');
const floor=query.payType==='hourly'?query.minPay*HOURS_PER_YEAR:query.minPay;
if(top===null||top<floor)return null;
}
if(query.maxTravel&&v.travel?.level&&v.travel.level!==UNKNOWN&&TRAVEL_RANK[v.travel.level]>TRAVEL_RANK[query.maxTravel])return null;
if(query.seniority&&v.seniority!==query.seniority)return null;
if(query.payBasis&&v.compensation?.type!==query.payBasis)return null;
if(query.noOvernight&&v.travel?.overnight===true)return null;
if(query.projectType&&!(v.projectTypes||[]).includes(query.projectType))return null;
if(query.skill&&![...(v.equipment||[]),...(v.software||[])].some(x=>x.toLowerCase().includes(query.skill.toLowerCase())))return null;
if(query.noLicenseAtStart&&(!Array.isArray(v.credentials)||v.credentials.some(c=>c.requirement==='required_at_start')))return null;
return{distance};
}
function readQuery(src){
const g=k=>(src instanceof URLSearchParams?src.get(k):src?.[k]);
const num=k=>{const v=Number(g(k));return Number.isFinite(v)&&v>0?v:null;};
return{
q:clean(g('q'),120),near:clean(g('near'),120),lat:Number(g('lat')),lng:Number(g('lng')),
radius:Math.min(num('radius')||0,500)||null,minPay:num('minPay'),payType:g('payType')==='hourly'?'hourly':'annual',
maxTravel:TRAVEL_LEVELS.includes(g('maxTravel'))?g('maxTravel'):null,workStyle:WORK_STYLES.includes(g('workStyle'))?g('workStyle'):null,
roleFamily:ROLE_FAMILIES.includes(g('roleFamily'))?g('roleFamily'):null,source:['native','imported'].includes(g('source'))?g('source'):null,
seniority:SENIORITY_LEVELS.includes(g('seniority'))?g('seniority'):null,payBasis:PAY_TYPES.includes(g('payBasis'))?g('payBasis'):null,
noOvernight:g('noOvernight')==='1'||g('noOvernight')===true,projectType:PROJECT_TYPES.includes(g('projectType'))?g('projectType'):null,
skill:clean(g('skill'),60),noLicenseAtStart:g('noLicenseAtStart')==='1'||g('noLicenseAtStart')===true,
relocation:g('relocation')==='1'||g('relocation')===true,
};
}
async function resolveOrigin(query){
if(Number.isFinite(query.lat)&&Number.isFinite(query.lng)&&(query.lat||query.lng))return{lat:query.lat,lng:query.lng,label:query.near||'your location'};
if(!query.near)return null;
const p=parseCityState(query.near);
if(!p)return{error:'Enter a place as “City, ST”, for example Charlotte, NC.'};
const loc=await geocodePlace(p.city,p.state);
return loc?{...loc,label:`${p.city}, ${p.state}`,state:p.state}:{error:`We couldn't find ${p.city}, ${p.state}. Check the spelling or try a nearby city.`};
}
async function jobsSearch(url){
const query=readQuery(url.searchParams);
const origin=await resolveOrigin(query);
if(origin?.error)return ok({error:origin.error,field:'near'},422);
if(query.radius&&!origin)return ok({error:'Choose a place to search around.',field:'near'},422);
const jobs=await loadPublicJobs();
const hits=[];
for(const j of jobs){
const m=matchQuery(j,query,origin);
if(!m)continue;
hits.push({...j.out,distanceMiles:m.distance===null?null:Math.round(m.distance),crossState:!!(origin?.state&&j.geo?.state&&j.geo.state!==origin.state)});
}
hits.sort((a,b)=>(a.distanceMiles??1e9)-(b.distanceMiles??1e9)||String(b.publishedAt||b.postedDate||'').localeCompare(String(a.publishedAt||a.postedDate||'')));
const partners=await affBackfill(query,{directCount:hits.length,origin,offset:url.searchParams.get('partnerOffset')});
return ok({jobs:hits.slice(0,200),total:hits.length,origin:origin?{label:origin.label,lat:origin.lat,lng:origin.lng}:null,query,...(partners.jobs.length?{partnerJobs:partners.jobs,partnerNext:partners.next,partnerLabel:partners.label}:{})});
}
const signedIn=me=>(me.id?null:fail('Sign in required',401));
function pickPrefs(body){
const p={};
const b=body||{};
if(b.home!==undefined)p.home=b.home?{label:clean(b.home.label||b.home,120)}:null;
if(b.radius!==undefined){const r=Number(b.radius);p.radius=r>0?Math.min(r,500):null;}
if(b.roleFamilies!==undefined){p.roleFamilies=(Array.isArray(b.roleFamilies)?b.roleFamilies:[]).filter(x=>ROLE_FAMILIES.includes(x));}
if(b.seniority!==undefined)p.seniority=SENIORITY_LEVELS.includes(b.seniority)?b.seniority:null;
if(b.workStyles!==undefined)p.workStyles=(Array.isArray(b.workStyles)?b.workStyles:[]).filter(x=>WORK_STYLES.includes(x));
if(b.projectTypes!==undefined)p.projectTypes=(Array.isArray(b.projectTypes)?b.projectTypes:[]).filter(x=>PROJECT_TYPES.includes(x));
if(b.minPay!==undefined){
const m=b.minPay;
p.minPay=m&&Number(m.amount)>0?{type:m.type==='hourly'?'hourly':'annual',amount:Number(m.amount)}:null;
}
if(b.maxTravel!==undefined)p.maxTravel=TRAVEL_LEVELS.includes(b.maxTravel)?b.maxTravel:null;
if(b.skills!==undefined)p.skills=(Array.isArray(b.skills)?b.skills:String(b.skills||'').split(',')).map(x=>clean(x,60)).filter(Boolean).slice(0,30);
if(b.dealBreakers!==undefined){const d=b.dealBreakers||{};p.dealBreakers={noOvernight:d.noOvernight===true,onlyMyWorkStyles:d.onlyMyWorkStyles===true};}
if(b.alertFrequency!==undefined)p.alertFrequency=['instant','daily','weekly','in_app'].includes(b.alertFrequency)?b.alertFrequency:'instant';
if(b.credentials!==undefined){
p.credentials=b.credentials===null?null:(Array.isArray(b.credentials)?b.credentials:[]).slice(0,20).map(c=>({
kind:String(c?.kind||'').toUpperCase(),jurisdiction:String(c?.jurisdiction||'').toUpperCase()==='ANY'?'ANY':stateCode(c?.jurisdiction)||''}))
.filter(c=>CRED_KINDS.includes(c.kind)&&c.jurisdiction&&!(c.jurisdiction==='ANY'&&STATE_CREDENTIALS.has(c.kind)));
}
return mxPick(b,p);
}
async function seekerRow(userId){return one('SELECT*FROM seeker_prefs WHERE user_id=?',userId);}
async function seekerPrefs(me,method,body){
const deny=signedIn(me);if(deny)return deny;
const row=await seekerRow(me.id);
if(method==='GET')return ok({preferences:parse(row?.data),consent:{recommendations:!!row?.recommend,alerts:!!row?.alerts},home:row?.lat!==null&&row?.lat!==undefined?{lat:row.lat,lng:row.lng}:null,updatedAt:row?.updated_at||null});
const patch=pickPrefs(body.preferences||{});
const data={...parse(row?.data),...patch};
let lat=row?.lat??null,lng=row?.lng??null;
if('home'in patch){
lat=lng=null;
if(patch.home?.label){
const p=parseCityState(patch.home.label);
const loc=p&&await geocodePlace(p.city,p.state);
if(!loc)return fail('We could not find that home location. Use “City, ST”.',422);
lat=loc.lat;lng=loc.lng;data.home={label:`${p.city}, ${p.state}`,state:p.state};
}
}
const consent=body.consent||{};
const recommend='recommendations'in consent?(consent.recommendations?1:0):row?.recommend||0;
const alerts='alerts'in consent?(consent.alerts&&recommend?1:0):(recommend?row?.alerts||0:0);
const t=now();
const statements=[q(`INSERT INTO seeker_prefs(user_id,data,recommend,alerts,lat,lng,updated_at)VALUES(?,?,?,?,?,?,?)ON CONFLICT(user_id)DO UPDATE SET data=excluded.data,recommend=excluded.recommend,alerts=excluded.alerts,lat=excluded.lat,lng=excluded.lng,updated_at=excluded.updated_at`,
me.id,JSON.stringify(data),recommend,alerts,lat,lng,t)];
if(!recommend)statements.push(q('DELETE FROM job_recommendations WHERE user_id=?',me.id));
if(!alerts)statements.push(q("UPDATE notification_outbox SET status='cancelled',last_error='consent withdrawn' WHERE user_id=? AND status='pending' AND kind IN('match','search','digest')",me.id),
q('DELETE FROM alert_digest_items WHERE user_id=?',me.id));
await ENV.DB.batch(statements);
if(recommend)await enqueueRecoEvent('seeker',me.id);
await mxEnq('mx:seeker',me.id);
await later(processRecoEvents());
return seekerPrefs(me,'GET');
}
const SAVED_STATUSES=['saved','applied_external','interviewing','offer','not_selected','archived'];
async function savedJobs(me,method,jobId,body){
const deny=signedIn(me);if(deny)return deny;
if(method==='GET'){
const rows=await all(`SELECT s.*,j.data,j.company_id,c.data AS firm FROM saved_jobs s LEFT JOIN jobs j ON j.id=s.job_id LEFT JOIN companies c ON c.id=j.company_id WHERE s.user_id=? ORDER BY s.updated_at DESC LIMIT 300`,me.id);
const partner=await affSavedJobs(rows.filter(r=>String(r.job_id).startsWith('aff:')).map(r=>r.job_id)).catch(()=>new Map());
return ok({saved:rows.map(r=>{
const d=parse(r.data),firm=parse(r.firm);
if(partner.has(r.job_id))return{jobId:r.job_id,status:r.status,note:r.note,savedAt:r.created_at,updatedAt:r.updated_at,job:partner.get(r.job_id)};
return{jobId:r.job_id,status:r.status,note:r.note,savedAt:r.created_at,updatedAt:r.updated_at,
job:r.data?{title:d.title,slug:d.slug,location:d.location,companyName:jobEmployerName(d,firm),imported:!!d.imported,open:isPublicJob(d),applyUrl:d.imported?d.applyUrl:undefined}:null};
})});
}
if(method==='DELETE'){await run('DELETE FROM saved_jobs WHERE user_id=? AND job_id=?',me.id,jobId);return ok({success:true});}
if(String(jobId).startsWith('aff:')){const why=(await one('SELECT 1 AS y FROM saved_jobs WHERE user_id=? AND job_id=?',me.id,jobId))?null:await affCanSave(jobId);if(why)return fail(why,why==='Job not found'?404:409);}
else if(!(await one('SELECT id FROM jobs WHERE id=?',jobId)))return fail('Job not found',404);
const status=SAVED_STATUSES.includes(body.status)?body.status:'saved';
const n=(await one('SELECT COUNT(*)AS n FROM saved_jobs WHERE user_id=?',me.id)).n;
if(n>=300)return fail('You can save up to 300 jobs.',409);
const t=now();
await run(`INSERT INTO saved_jobs(user_id,job_id,status,note,created_at,updated_at)VALUES(?,?,?,?,?,?)ON CONFLICT(user_id,job_id)DO UPDATE SET status=excluded.status,note=COALESCE(excluded.note,saved_jobs.note),updated_at=excluded.updated_at`,
me.id,jobId,status,body.note===undefined?null:clean(body.note,1000),t,t);
return ok({success:true,status});
}
async function savedSearches(me,method,id,body){
const deny=signedIn(me);if(deny)return deny;
if(method==='GET')return ok({searches:(await all('SELECT*FROM saved_searches WHERE user_id=? ORDER BY created_at DESC',me.id)).map(s=>({id:s.id,name:s.name,query:parse(s.query),alert:!!s.alert,createdAt:s.created_at}))});
if(method==='DELETE'){await run('DELETE FROM saved_searches WHERE id=? AND user_id=?',id,me.id);return ok({success:true});}
if(method==='PATCH'){
const r=await run('UPDATE saved_searches SET alert=?,name=COALESCE(?,name),updated_at=? WHERE id=? AND user_id=?',body.alert?1:0,body.name?clean(body.name,80):null,now(),id,me.id);
if(!r.meta?.changes)return NF();
if(!body.alert)await run("UPDATE notification_outbox SET status='cancelled',last_error='alert turned off' WHERE user_id=? AND status='pending' AND id LIKE ?",me.id,`search:${id}:%`);
return ok({success:true});
}
const n=(await one('SELECT COUNT(*)AS n FROM saved_searches WHERE user_id=?',me.id)).n;
if(n>=20)return fail('You can save up to 20 searches.',409);
const query=readQuery(body.query||{});
const origin=await resolveOrigin(query);
if(origin?.error)return fail(origin.error,422);
const stored={...query,...(origin?{lat:origin.lat,lng:origin.lng,near:origin.label}:{})};
const sid=uid('search'),t=now();
await run('INSERT INTO saved_searches(id,user_id,name,query,alert,created_at,updated_at)VALUES(?,?,?,?,?,?,?)',
sid,me.id,clean(body.name,80)||stored.q||stored.near||'Saved search',JSON.stringify(stored),body.alert?1:0,t,t);
return ok({search:{id:sid,query:stored,alert:!!body.alert}});
}
const WEIGHTS={role:30,seniority:15,distance:20,pay:15,workStyle:10,credentials:5,projects:5,skills:5};
const MATERIAL_UNKNOWNS=new Set(['PAY_UNKNOWN','LOCATION_UNKNOWN','YOUR_CREDENTIALS_UNKNOWN','CREDENTIALS_UNKNOWN','OVERNIGHT_UNKNOWN','ROLE_UNKNOWN']);
const STATE_CREDENTIALS=new Set(['PLS','SIT','PE','CDL']);
function holds(creds,need){return(creds||[]).some(c=>c.kind===need.kind&&(need.jurisdiction==='ANY'||c.jurisdiction===need.jurisdiction||(c.jurisdiction==='ANY'&&!STATE_CREDENTIALS.has(c.kind))));}
function scoreJob(j,seeker){
const v=j.view,p=seeker.prefs,reasons=[];
const no=(code,detail)=>({eligible:false,score:0,version:RECO_VERSION,reasons:[{code,detail}]});
if(!isPublicJob(j.data))return no('JOB_NOT_OPEN');
const origin=seeker.lat!==null&&seeker.lat!==undefined?{lat:seeker.lat,lng:seeker.lng}:null;
const remote=v.workStyle==='remote';
const distance=origin&&j.geo?milesBetween(origin,j.geo):null;
if(origin&&p.radius&&!remote){
if(distance===null)return no('LOCATION_UNKNOWN','The work location is not known precisely enough for your radius.');
if(distance>p.radius)return no('OUTSIDE_RADIUS',`${Math.round(distance)} mi away; your radius is ${p.radius} mi.`);
}
const creds=Array.isArray(v.credentials)?v.credentials:null;
if(creds&&Array.isArray(p.credentials)){
const missing=creds.find(c=>c.requirement==='required_at_start'&&!holds(p.credentials,c));
if(missing)return no('REQUIRED_CREDENTIAL_MISSING',`${missing.kind}${missing.jurisdiction!=='ANY'?` (${missing.jurisdiction})`:''} required at start.`);
}
const top=annualize(v.compensation,'max');
const floor=p.minPay?(p.minPay.type==='hourly'?p.minPay.amount*HOURS_PER_YEAR:p.minPay.amount):null;
if(floor&&top!==null&&top<floor)return no('PAY_BELOW_MINIMUM');
if(p.maxTravel&&v.travel?.level&&v.travel.level!==UNKNOWN&&TRAVEL_RANK[v.travel.level]>TRAVEL_RANK[p.maxTravel])return no('TRAVEL_ABOVE_LIMIT');
if(p.dealBreakers?.noOvernight&&v.travel?.overnight===true)return no('DEAL_BREAKER_OVERNIGHT');
if(p.dealBreakers?.onlyMyWorkStyles&&p.workStyles?.length&&v.workStyle&&v.workStyle!==UNKNOWN&&!p.workStyles.includes(v.workStyle))return no('DEAL_BREAKER_WORK_STYLE');
let score=0;
const add=(pts,code,detail)=>{score+=pts;reasons.push({code,points:Math.round(pts),...(detail?{detail}:{})});};
const note=(code,detail)=>reasons.push({code,points:0,...(detail?{detail}:{})});
if(!v.roleFamily||v.roleFamily===UNKNOWN)note('ROLE_UNKNOWN');
else if(p.roleFamilies?.length){if(p.roleFamilies.includes(v.roleFamily))add(WEIGHTS.role,'ROLE_MATCH',v.roleFamily);}
if(!v.seniority||v.seniority===UNKNOWN)note('SENIORITY_UNKNOWN');
else if(p.seniority){
const gap=Math.abs(SENIORITY_LEVELS.indexOf(v.seniority)-SENIORITY_LEVELS.indexOf(p.seniority));
if(gap===0)add(WEIGHTS.seniority,'SENIORITY_MATCH',v.seniority);else if(gap===1)add(WEIGHTS.seniority/2,'SENIORITY_ADJACENT',v.seniority);
}
if(remote)add(WEIGHTS.distance,'REMOTE');
else if(distance!==null){
add(p.radius?WEIGHTS.distance*Math.max(0,1-distance/p.radius):0,'WITHIN_RADIUS',`${Math.round(distance)} mi${j.geo?.place?` · ${j.geo.place}`:''}`);
if(seeker.homeState&&j.geo?.state&&j.geo.state!==seeker.homeState)note('CROSS_STATE',`${j.geo.state} opening near your ${seeker.homeState} home`);
}else note('LOCATION_UNKNOWN');
if(top===null)note('PAY_UNKNOWN');
else if(floor)add(WEIGHTS.pay,'PAY_MEETS_MINIMUM');
if(!v.workStyle||v.workStyle===UNKNOWN)note('WORK_STYLE_UNKNOWN');
else if(p.workStyles?.includes(v.workStyle))add(WEIGHTS.workStyle,'WORK_STYLE_MATCH',v.workStyle);
if(!creds)note('CREDENTIALS_UNKNOWN');
else if(!creds.some(c=>c.requirement==='required_at_start'))note('NO_CREDENTIAL_REQUIRED_AT_START');
if(creds&&!Array.isArray(p.credentials)&&creds.some(c=>c.requirement==='required_at_start'))note('YOUR_CREDENTIALS_UNKNOWN','Add your licenses to check required credentials.');
if(creds?.some(c=>c.requirement==='preferred'&&holds(p.credentials,c)))add(WEIGHTS.credentials,'PREFERRED_CREDENTIAL_HELD');
if(creds?.some(c=>c.requirement==='obtainable_after_hire'))note('CREDENTIAL_OBTAINABLE_AFTER_HIRE');
if(p.projectTypes?.length&&v.projectTypes?.some(t=>p.projectTypes.includes(t)))add(WEIGHTS.projects,'PROJECT_TYPE_MATCH');
const tools=[...(v.equipment||[]),...(v.software||[])].map(x=>x.toLowerCase());
const skillHits=(p.skills||[]).filter(sk=>tools.some(t=>t.includes(sk.toLowerCase())));
if(skillHits.length)add(WEIGHTS.skills,'SKILL_MATCH',skillHits.slice(0,3).join(', '));
if(creds?.some(c=>c.requirement==='preferred'&&!holds(p.credentials,c)))note('PREFERRED_CREDENTIAL_NOT_HELD',creds.filter(c=>c.requirement==='preferred').map(c=>`${c.kind}${c.jurisdiction!=='ANY'?` (${c.jurisdiction})`:''}`).join(', '));
if(p.dealBreakers?.noOvernight&&v.travel?.overnight===undefined)note('OVERNIGHT_UNKNOWN');
for(const r of reasons)if(MATERIAL_UNKNOWNS.has(r.code))r.material=true;
return{eligible:true,score:Math.min(100,Math.round(score)),version:RECO_VERSION,reasons};
}
const seekerFromRow=r=>({id:r.user_id,prefs:parse(r.data),lat:r.lat,lng:r.lng,homeState:parse(r.data).home?.state,alerts:!!r.alerts});
async function enqueueRecoEvent(kind,subject){
await run(`INSERT INTO reco_events(id,kind,subject_id,created_at,attempts)SELECT ?,?,?,?,0 WHERE NOT EXISTS(SELECT 1 FROM reco_events WHERE kind=? AND subject_id=? AND processed_at IS NULL)`,uid('evt'),kind,subject,now(),kind,subject);
}
let recoRunning=false;
async function processRecoEvents(limit=5){
if(recoRunning)return{processed:0};
recoRunning=true;
let processed=0;
try{
const events=await all('SELECT*FROM reco_events WHERE processed_at IS NULL AND attempts<5 ORDER BY created_at LIMIT ?',limit);
for(const e of events){
await run('UPDATE reco_events SET attempts=attempts+1 WHERE id=?',e.id);
try{
if(e.kind==='job'){await recomputeForJob(e.subject_id);await mxEnq('mx:vac',e.subject_id);}
else if(e.kind==='seeker'){await recomputeForSeeker(e.subject_id);await mxEnq('mx:seeker',e.subject_id);}
else if(e.kind.startsWith('mx:'))await mxWork(e.kind,e.subject_id);
await run('UPDATE reco_events SET processed_at=?,last_error=NULL WHERE id=?',now(),e.id);
processed++;
}catch(err){
await run('UPDATE reco_events SET last_error=? WHERE id=?',String(err?.message||err).slice(0,300),e.id);
}
}
await deliverOutbox();
}finally{recoRunning=false;}
return{processed};
}
async function writeRecos(pairs,deletes){
const t=now();
const st=[
...pairs.map(({userId,jobId,r})=>q(`INSERT INTO job_recommendations(user_id,job_id,score,version,reasons,computed_at)VALUES(?,?,?,?,?,?)ON CONFLICT(user_id,job_id)DO UPDATE SET score=excluded.score,version=excluded.version,reasons=excluded.reasons,computed_at=excluded.computed_at`,
userId,jobId,r.score,r.version,JSON.stringify(r.reasons),t)),
...deletes.map(({userId,jobId})=>q('DELETE FROM job_recommendations WHERE user_id=? AND job_id=?',userId,jobId)),
];
for(let i=0;i<st.length;i+=200)await ENV.DB.batch(st.slice(i,i+200));
}
async function recomputeForJob(jobId){
const row=await one('SELECT j.*,c.data AS firm FROM jobs j JOIN companies c ON c.id=j.company_id WHERE j.id=?',jobId);
const d=parse(row?.data);
if(!row||!isPublicJob(d)){
await ENV.DB.batch([q('DELETE FROM job_recommendations WHERE job_id=?',jobId),
q("UPDATE notification_outbox SET status='cancelled',last_error='job no longer open' WHERE job_id=? AND status='pending'",jobId)]);
return;
}
let geoRow=await one('SELECT*FROM job_geo WHERE job_id=?',jobId);
if(!geoRow&&d.workStyle!=='remote'&&await refreshJobGeo(jobId,d,row.company_id))geoRow=await one('SELECT*FROM job_geo WHERE job_id=?',jobId);
const j={row,data:d,view:structuredView(d),geo:geoRow?{lat:geoRow.lat,lng:geoRow.lng,state:geoRow.state,place:geoRow.place}:null};
const firm=parse(row.firm);
const seekers=await all('SELECT*FROM seeker_prefs WHERE recommend=1 LIMIT 5000');
const pairs=[],deletes=[],alerts=[];
const digest=[],mxN=(await mxFlags()).notify;
for(const s of seekers.map(seekerFromRow)){
const r=scoreJob(j,s);
if(r.eligible){
pairs.push({userId:s.id,jobId,r});
if(s.alerts&&r.score>=ALERT_MIN_SCORE&&!mxN&&s.prefs.alertFrequency!=='in_app')((s.prefs.alertFrequency||'instant')==='instant'?alerts:digest).push({s,r});
}
else deletes.push({userId:s.id,jobId});
}
await writeRecos(pairs,deletes);
const where=j.geo?.place||d.location||'';
const path=d.slug?`/?job=${encodeURIComponent(d.slug)}`:'/?mode=jobs';
const title=`Match: ${d.title||'Surveying role'}`.slice(0,200);
const top=r=>r.reasons.filter(x=>x.points>0).sort((a,b)=>b.points-a.points)[0]?.code||'MATCH';
const outbox=alerts.map(({s,r})=>q(`${OB}?,?,'match',?,?,?,?,'pending',0,?)`,`match:${jobId}:${s.id}`,s.id,jobId,title,
`${jobEmployerName(d,firm)}${where?` · ${where}`:''} · score ${r.score} (${top(r).toLowerCase().replace(/_/g,' ')})`,path,now()));
const searches=await all(`SELECT s.*FROM saved_searches s JOIN seeker_prefs p ON p.user_id=s.user_id WHERE s.alert=1 AND p.alerts=1 LIMIT 5000`);
for(const s of searches){
const query=parse(s.query);
const origin=Number.isFinite(query.lat)&&query.lat?{lat:query.lat,lng:query.lng}:null;
if(!matchQuery({...j,out:{companyName:jobEmployerName(d,firm),sourcing:{kind:d.imported?'imported':'native'}}},query,origin))continue;
outbox.push(q(`${OB}?,?,'search',?,?,?,?,'pending',0,?)`,`search:${s.id}:${jobId}`,s.user_id,jobId,`New job for “${s.name}”`.slice(0,200),
`${d.title||'Surveying role'} · ${jobEmployerName(d,firm)}${where?` · ${where}`:''}`,path,now()));
}
if(digest.length)outbox.push(...digest.map(({s})=>q("INSERT OR IGNORE INTO alert_digest_items(user_id,job_id,kind,created_at)VALUES(?,?,'match',?)",s.id,jobId,now())));
for(let i=0;i<outbox.length;i+=200)await ENV.DB.batch(outbox.slice(i,i+200));
}
async function sendDigests(){
const users=await all('SELECT DISTINCT d.user_id,p.data,p.alerts FROM alert_digest_items d LEFT JOIN seeker_prefs p ON p.user_id=d.user_id LIMIT 200');
let sent=0;
for(const u of users){
const prefs=parse(u.data),freq=prefs.alertFrequency||'instant';
if(!u.alerts){await run('DELETE FROM alert_digest_items WHERE user_id=?',u.user_id);continue;}
const gap=freq==='weekly'?7*864e5:864e5;
if(freq!=='instant'&&prefs.lastDigestAt&&Date.now()-Date.parse(prefs.lastDigestAt)<gap)continue;
const items=await all(`SELECT d.job_id,j.data FROM alert_digest_items d JOIN jobs j ON j.id=d.job_id JOIN job_recommendations r ON r.job_id=d.job_id AND r.user_id=d.user_id WHERE d.user_id=?`,u.user_id);
const live=items.filter(i=>isPublicJob(parse(i.data)));
const t=now(),period=t.slice(0,freq==='weekly'?8:10);
const statements=[q('DELETE FROM alert_digest_items WHERE user_id=?',u.user_id)];
if(live.length)statements.push(q(`INSERT OR IGNORE INTO notification_outbox(id,user_id,kind,title,body,path,status,attempts,created_at)VALUES(?,?,'digest',?,?,'/?mode=seeker','pending',0,?)`,
`digest:${u.user_id}:${period}:${live.map(i=>i.job_id).sort().join(',').slice(0,300)}`,u.user_id,`${live.length} new matching job${live.length>1?'s':''}`,
live.slice(0,3).map(i=>parse(i.data).title).join(' · ').slice(0,300),t));
statements.push(q("UPDATE seeker_prefs SET data=json_set(data,'$.lastDigestAt',?)WHERE user_id=?",t,u.user_id));
await ENV.DB.batch(statements);
sent++;
}
return sent;
}
async function unsubscribeAlerts(me){
if(!me.id)return NS();
await ENV.DB.batch([
q('UPDATE seeker_prefs SET alerts=0,updated_at=? WHERE user_id=?',now(),me.id),
q("UPDATE notification_outbox SET status='cancelled',last_error='unsubscribed' WHERE user_id=? AND status='pending' AND kind IN('match','search','digest')",me.id),
q('DELETE FROM alert_digest_items WHERE user_id=?',me.id),
q('UPDATE saved_searches SET alert=0 WHERE user_id=?',me.id),
q("UPDATE user_data SET value='[]' WHERE user_id=? AND key='surveyorScoutJobAlerts'",me.id),
]);
return ok({success:true});
}
async function recomputeForSeeker(userId){
const row=await seekerRow(userId);
if(!row||!row.recommend){await run('DELETE FROM job_recommendations WHERE user_id=?',userId);return;}
const s=seekerFromRow(row);
const jobs=await loadPublicJobs();
const pairs=[],keep=new Set();
for(const j of jobs){
const r=scoreJob(j,s);
if(r.eligible){pairs.push({userId,jobId:j.row.id,r});keep.add(j.row.id);}
}
const existing=await all('SELECT job_id FROM job_recommendations WHERE user_id=?',userId);
await writeRecos(pairs,existing.filter(e=>!keep.has(e.job_id)).map(e=>({userId,jobId:e.job_id})));
}
async function cancelJobOutbox(jobId,why){
await ENV.DB.batch([q("UPDATE notification_outbox SET status='cancelled',last_error=? WHERE job_id=? AND status='pending'",why,jobId),
q('DELETE FROM job_recommendations WHERE job_id=?',jobId),q('DELETE FROM alert_digest_items WHERE job_id=?',jobId)]);
}
const obSent=id=>run("UPDATE notification_outbox SET status='sent',sent_at=?,attempts=attempts+1 WHERE id=? AND status='pending'",now(),id);
const obFail=(id,e)=>run("UPDATE notification_outbox SET attempts=attempts+1,last_error=?,status=CASE WHEN attempts+1>=5 THEN 'failed' ELSE status END WHERE id=?",String(e?.message||e).slice(0,300),id);
async function deliverOutbox(limit=20){
const rows=await all("SELECT*FROM notification_outbox WHERE status='pending' AND attempts<5 ORDER BY created_at LIMIT ?",limit);
let sent=0;
for(const n of rows){
if(/^mx/.test(n.kind)){const w=await mxDeliverWhy(n);if(w){await run("UPDATE notification_outbox SET status='cancelled',last_error=? WHERE id=? AND status='pending'",w,n.id);continue;}}
if(n.kind==='digest'){
const consent=await one('SELECT alerts FROM seeker_prefs WHERE user_id=?',n.user_id);
if(!consent?.alerts){await run("UPDATE notification_outbox SET status='cancelled',last_error='consent withdrawn' WHERE id=? AND status='pending'",n.id);continue;}
}
if(n.kind==='match'||n.kind==='search'){
const job=await one('SELECT data FROM jobs WHERE id=?',n.job_id);
const consent=await one('SELECT alerts FROM seeker_prefs WHERE user_id=?',n.user_id);
const stillMatches=n.kind==='search'?!!(await one('SELECT 1 AS x FROM saved_searches WHERE user_id=? AND alert=1 AND id=?',n.user_id,n.id.split(':')[1]))
:!!(await one('SELECT 1 AS x FROM job_recommendations WHERE user_id=? AND job_id=?',n.user_id,n.job_id));
const why=!job||!isPublicJob(parse(job.data))?'job no longer open':!consent?.alerts?'consent withdrawn':!stillMatches?'no longer a match':null;
if(why){await run("UPDATE notification_outbox SET status='cancelled',last_error=? WHERE id=? AND status='pending'",why,n.id);continue;}
}
if(n.kind==='inquiry_email'||n.kind==='owner_email'){
const keys=await apiKeys();
const to=parse(n.body).to;
if(!keys.resendKey||!keys.emailFrom||!to){await run("UPDATE notification_outbox SET status='cancelled',last_error='Email delivery not configured' WHERE id=?",n.id);continue;}
try{
const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${keys.resendKey}`,'Content-Type':'application/json','Idempotency-Key':n.id},
body:JSON.stringify({from:keys.emailFrom,to:[to],subject:n.title,text:parse(n.body).text||`${n.title}. Open your Surveyor Scout quote inbox to read it: ${PUBLIC_BASE}${n.path}`})});
if(!res.ok)throw new Error(`Email HTTP ${res.status}`);
await obSent(n.id);
}catch(e){await obFail(n.id,e);}
continue;
}
if(n.kind==='owner_sms'){
const b=parse(n.body);
if(!smsReady(await apiKeys())||!b.to){await run("UPDATE notification_outbox SET status='cancelled',last_error='Text messages not configured' WHERE id=?",n.id);continue;}
try{
await sendSms(b.to,b.text||n.title);
await obSent(n.id);
}catch(e){await obFail(n.id,e);}
continue;
}
if(!ENV.NOTIFICATIONS){await run("UPDATE notification_outbox SET attempts=attempts+1,last_error='notifications unavailable' WHERE id=?",n.id);continue;}
try{
await ENV.NOTIFICATIONS.send({recipients:[n.user_id],title:n.title,body:n.body||undefined,path:n.path,idempotencyKey:n.id});
await obSent(n.id);
sent++;
}catch(e){
await obFail(n.id,e);
}
}
await syncInquiryDelivery();
return sent;
}
async function jobsReconcile(){
const t=now();
await run('UPDATE reco_events SET attempts=0 WHERE processed_at IS NULL AND attempts>=5 AND created_at>?',new Date(Date.now()-864e5).toISOString());
const stale=await all(`SELECT DISTINCT r.job_id FROM job_recommendations r JOIN jobs j ON j.id=r.job_id WHERE json_extract(j.data,'$.status')!='active' OR(json_extract(j.data,'$.expiresAt')IS NOT NULL AND json_extract(j.data,'$.expiresAt')!='' AND json_extract(j.data,'$.expiresAt')<=?)LIMIT 50`,t);
const orphans=await all('SELECT DISTINCT r.job_id FROM job_recommendations r LEFT JOIN jobs j ON j.id=r.job_id WHERE j.id IS NULL LIMIT 50');
for(const s of[...stale,...orphans])await cancelJobOutbox(s.job_id,'job no longer open');
const old=await all('SELECT DISTINCT user_id FROM job_recommendations WHERE version!=? LIMIT 20',RECO_VERSION);
for(const o of old)await enqueueRecoEvent('seeker',o.user_id);
const result=await processRecoEvents(10);
const digests=await sendDigests();
if(digests)await deliverOutbox();
return{staleJobs:stale.length+orphans.length,reversioned:old.length,digests,...result};
}
async function myRecommendations(me){
const deny=signedIn(me);if(deny)return deny;
const row=await seekerRow(me.id);
if(!row?.recommend)return ok({consent:false,recommendations:[]});
const recs=await all('SELECT*FROM job_recommendations WHERE user_id=? ORDER BY score DESC,computed_at DESC LIMIT 50',me.id);
if(!recs.length)return ok({consent:true,recommendations:[],pending:!!(await one('SELECT 1 AS x FROM reco_events WHERE kind=? AND subject_id=? AND processed_at IS NULL','seeker',me.id))});
const jobs=new Map((await loadPublicJobs()).map(j=>[j.row.id,j]));
return ok({consent:true,version:RECO_VERSION,recommendations:recs.filter(r=>jobs.has(r.job_id)).map(r=>{
const j=jobs.get(r.job_id);
const distance=row.lat!==null&&j.geo?Math.round(milesBetween({lat:row.lat,lng:row.lng},j.geo)):null;
const reasons=parse(r.reasons,[]);
const top=reasons.filter(x=>x.points>0).sort((a,b)=>b.points-a.points).slice(0,3);
const extra=reasons.filter(x=>!x.points&&['NO_CREDENTIAL_REQUIRED_AT_START','CROSS_STATE','CREDENTIAL_OBTAINABLE_AFTER_HIRE','PREFERRED_CREDENTIAL_NOT_HELD'].includes(x.code)).slice(0,Math.max(0,3-top.length));
return{job:{...j.out,distanceMiles:distance},score:r.score,version:r.version,reasons,why:[...top,...extra],unknowns:reasons.filter(x=>x.material),computedAt:r.computed_at};
})});
}
async function applyOnce(me,jobId,body){
if(!me.id)return fail('Sign in to apply.',401);
const j=await one('SELECT*FROM jobs WHERE id=?',jobId);
if(!j)return fail('This job is no longer listed.',404);
const existingClaim=await one('SELECT*FROM application_keys WHERE user_id=? AND job_id=?',me.id,jobId);
if(existingClaim){
const app=await one('SELECT*FROM applications WHERE id=?',existingClaim.application_id);
if(app&&app.status!=='Withdrawn'){
const sameRequest=body.idempotencyKey&&body.idempotencyKey===existingClaim.idem_key;
return sameRequest?ok({application:appOut(app),duplicate:true}):fail('You already applied to this job.',409);
}
if(app||Date.parse(existingClaim.created_at)<Date.now()-60000||body.idempotencyKey===existingClaim.idem_key)await run('DELETE FROM application_keys WHERE user_id=? AND job_id=? AND application_id=?',me.id,jobId,existingClaim.application_id);
else return fail('Your application is still being submitted. Try again in a minute.',409);
}
const job=parse(j.data);
if(!isPublicJob(job))return fail('This job is not accepting applications.',409);
if(job.imported)return fail('Apply to this imported job on its original posting.',409);
const appId=uid('app');
const claim=await run('INSERT OR IGNORE INTO application_keys(user_id,job_id,application_id,idem_key,created_at)VALUES(?,?,?,?,?)',me.id,jobId,appId,clean(body.idempotencyKey,100)||null,now());
if(!claim.meta?.changes)return applyOnce(me,jobId,body);
const res=await apply(me,jobId,{...body,__appId:appId});
if(res.status!==200){await run('DELETE FROM application_keys WHERE application_id=?',appId);return res;}
const out=await res.json();
const files=[];
for(const f of(Array.isArray(body.attachments)?body.attachments:[]).slice(0,3)){
try{const fid=await saveFile(me,'app_attachment',j.company_id,f);if(fid)files.push({id:fid,name:clean(f.name,200)});}catch(e){files.push({error:e.message,name:clean(f?.name,200)});}
}
const saved=files.filter(f=>f.id);
if(saved.length)await ENV.DB.batch(saved.map(f=>q('INSERT OR IGNORE INTO application_files(file_id,application_id,user_id)VALUES(?,?,?)',f.id,appId,me.id)));
const receipt={number:`SS-${appId.slice(4,12).toUpperCase()}`,submittedAt:out.application.date,jobTitle:job.title,companyName:out.application.companyName,
attachments:[out.application.resumeFileName,...saved.map(f=>f.name)].filter(Boolean),failedAttachments:files.filter(f=>f.error).map(f=>f.name)};
const app=await one('SELECT*FROM applications WHERE id=?',appId);
const d={...parse(app.data),receipt,attachments:saved.map(f=>({name:f.name,url:`/api/files/${f.id}`}))};
await run('UPDATE applications SET data=? WHERE id=?',JSON.stringify(d),appId);
await run(`${OB}?,?,'receipt',?,?,?,'/?mode=seeker','pending',0,?)`,
`receipt:${appId}`,me.id,jobId,`Application received: ${job.title||'job'}`.slice(0,200),`Receipt ${receipt.number} · ${receipt.companyName}`,now());
await later(deliverOutbox());
return ok({application:appOut(await one('SELECT*FROM applications WHERE id=?',appId)),receipt});
}
async function importHealth(me){
if(!me.isAdmin)return NA();
const sources=await all(`SELECT s.id,s.name,s.kind,s.url,s.enabled,s.status,s.last_fetched_at,s.last_error,s.fail_count,t.listing,t.evidence,(SELECT COUNT(*)FROM feed_items fi WHERE fi.source_id=s.id)AS items,(SELECT MAX(fi.last_seen_at)FROM feed_items fi WHERE fi.source_id=s.id)AS last_seen,(SELECT COUNT(*)FROM jobs j WHERE json_extract(j.data,'$.source.sourceId')=s.id AND json_extract(j.data,'$.status')='active')AS open_jobs,(SELECT COUNT(*)FROM jobs j WHERE json_extract(j.data,'$.source.sourceId')=s.id AND json_extract(j.data,'$.status')='closed')AS closed_jobs FROM feed_sources s LEFT JOIN feed_source_terms t ON t.source_id=s.id WHERE s.kind='jobs' ORDER BY s.enabled DESC,s.name`);
const duplicateCounts=new Map();for(const src of sources){const key=jobSourceKey(src.url);if(key)duplicateCounts.set(key,(duplicateCounts.get(key)||0)+1);}
const lsu=sources.filter(s=>/land surveyors united/i.test(s.name));
return ok({
sources:sources.map(s=>({id:s.id,name:s.name,enabled:!!s.enabled,status:s.status,lastFetchedAt:s.last_fetched_at,lastError:s.last_error,failCount:s.fail_count||0,
items:s.items,lastSeenAt:s.last_seen,openJobs:s.open_jobs,closedJobs:s.closed_jobs,
rights:s.listing==='permitted'&&s.evidence?'permitted':s.listing==='not_permitted'?'not_permitted':'unverified',duplicateUrlCount:duplicateCounts.get(jobSourceKey(s.url))||0,
recommendation:s.listing==='not_permitted'?'Do not publish; review source permission':s.fail_count?'Review failure / replace or explicitly pause':duplicateCounts.get(jobSourceKey(s.url))>1?'Review duplicate URL; retain attribution':!s.listing||s.listing==='unknown'||!s.evidence?'Record permission evidence before publishing':'Review freshness and relevance',
health:!s.enabled?'disabled':s.fail_count?'failing':!s.last_fetched_at?'never_fetched':Date.parse(s.last_fetched_at)<Date.now()-2*864e5?'stale':'ok'})),
lsu:{publicFeeds:lsu.length,authorizedFeed:lsu.some(s=>s.listing==='permitted'&&s.evidence),note:'Public source registry; listing permission must be recorded per source. No partner credentials are returned.'},
outbox:Object.fromEntries((await all('SELECT status,COUNT(*)AS n FROM notification_outbox GROUP BY status')).map(r=>[r.status,r.n])),
events:{pending:(await one('SELECT COUNT(*)AS n FROM reco_events WHERE processed_at IS NULL')).n,failing:(await one('SELECT COUNT(*)AS n FROM reco_events WHERE processed_at IS NULL AND attempts>=5')).n},
});
}
// Public, review-gated RSS. This does not fetch or import any upstream feed.
const JOB_FEED_ORIGIN='https://www.surveyorscout.com';
const JOB_FEED_COUNTRIES={
us:['us','usa','united states','united states of america'],ca:['ca','canada'],gb:['gb','uk','united kingdom','great britain','england','scotland','wales'],ie:['ie','ireland'],
in:['in','india'],au:['au','australia'],nz:['nz','new zealand'],ng:['ng','nigeria'],ke:['ke','kenya'],za:['za','south africa'],gh:['gh','ghana'],tz:['tz','tanzania'],ug:['ug','uganda'],
ph:['ph','philippines'],sg:['sg','singapore'],my:['my','malaysia'],id:['id','indonesia'],pk:['pk','pakistan'],bd:['bd','bangladesh'],lk:['lk','sri lanka'],jp:['jp','japan'],cn:['cn','china'],kr:['kr','south korea'],th:['th','thailand'],vn:['vn','vietnam'],
ae:['ae','uae','united arab emirates'],sa:['sa','saudi arabia'],qa:['qa','qatar'],om:['om','oman'],kw:['kw','kuwait'],bh:['bh','bahrain'],
de:['de','germany'],fr:['fr','france'],es:['es','spain'],nl:['nl','netherlands'],pl:['pl','poland'],it:['it','italy'],pt:['pt','portugal'],be:['be','belgium'],se:['se','sweden'],no:['no','norway'],fi:['fi','finland'],dk:['dk','denmark'],
mx:['mx','mexico'],br:['br','brazil'],pe:['pe','peru'],ar:['ar','argentina'],cl:['cl','chile'],co:['co','colombia']};

// ISO alpha-2 catalog copied from the existing app's src/data/countries.js; exact codes and names only.
const JOB_FEED_ISO={"af":"Afghanistan","al":"Albania","dz":"Algeria","as":"American Samoa","ad":"Andorra","ao":"Angola","ai":"Anguilla","aq":"Antarctica","ag":"Antigua and Barbuda","ar":"Argentina","am":"Armenia","aw":"Aruba","au":"Australia","at":"Austria","az":"Azerbaijan","bs":"Bahamas","bh":"Bahrain","bd":"Bangladesh","bb":"Barbados","by":"Belarus","be":"Belgium","bz":"Belize","bj":"Benin","bm":"Bermuda","bt":"Bhutan","bo":"Bolivia","ba":"Bosnia and Herzegovina","bw":"Botswana","bv":"Bouvet Island","br":"Brazil","io":"British Indian Ocean Territory","vg":"British Virgin Islands","bn":"Brunei","bg":"Bulgaria","bf":"Burkina Faso","bi":"Burundi","kh":"Cambodia","cm":"Cameroon","ca":"Canada","cv":"Cape Verde","bq":"Caribbean Netherlands","ky":"Cayman Islands","cf":"Central African Republic","td":"Chad","cl":"Chile","cn":"China","cx":"Christmas Island","cc":"Cocos (Keeling) Islands","co":"Colombia","km":"Comoros","ck":"Cook Islands","cr":"Costa Rica","hr":"Croatia","cu":"Cuba","cw":"Curaçao","cy":"Cyprus","cz":"Czechia","ci":"Côte d'Ivoire (Ivory Coast)","cd":"DR Congo","dk":"Denmark","dj":"Djibouti","dm":"Dominica","do":"Dominican Republic","ec":"Ecuador","eg":"Egypt","sv":"El Salvador","gq":"Equatorial Guinea","er":"Eritrea","ee":"Estonia","sz":"Eswatini (Swaziland)","et":"Ethiopia","fk":"Falkland Islands","fo":"Faroe Islands","fj":"Fiji","fi":"Finland","fr":"France","gf":"French Guiana","pf":"French Polynesia","tf":"French Southern and Antarctic Lands","ga":"Gabon","gm":"Gambia","ge":"Georgia","de":"Germany","gh":"Ghana","gi":"Gibraltar","gr":"Greece","gl":"Greenland","gd":"Grenada","gp":"Guadeloupe","gu":"Guam","gt":"Guatemala","gg":"Guernsey","gn":"Guinea","gw":"Guinea-Bissau","gy":"Guyana","ht":"Haiti","hm":"Heard Island and McDonald Islands","hn":"Honduras","hk":"Hong Kong","hu":"Hungary","is":"Iceland","in":"India","id":"Indonesia","ir":"Iran","iq":"Iraq","ie":"Ireland","im":"Isle of Man","il":"Israel","it":"Italy","jm":"Jamaica","jp":"Japan","je":"Jersey","jo":"Jordan","kz":"Kazakhstan","ke":"Kenya","ki":"Kiribati","xk":"Kosovo","kw":"Kuwait","kg":"Kyrgyzstan","la":"Laos","lv":"Latvia","lb":"Lebanon","ls":"Lesotho","lr":"Liberia","ly":"Libya","li":"Liechtenstein","lt":"Lithuania","lu":"Luxembourg","mo":"Macau","mg":"Madagascar","mw":"Malawi","my":"Malaysia","mv":"Maldives","ml":"Mali","mt":"Malta","mh":"Marshall Islands","mq":"Martinique","mr":"Mauritania","mu":"Mauritius","yt":"Mayotte","mx":"Mexico","fm":"Micronesia","md":"Moldova","mc":"Monaco","mn":"Mongolia","me":"Montenegro","ms":"Montserrat","ma":"Morocco","mz":"Mozambique","mm":"Myanmar","na":"Namibia","nr":"Nauru","np":"Nepal","nl":"Netherlands","nc":"New Caledonia","nz":"New Zealand","ni":"Nicaragua","ne":"Niger","ng":"Nigeria","nu":"Niue","nf":"Norfolk Island","kp":"North Korea","mk":"North Macedonia","mp":"Northern Mariana Islands","no":"Norway","om":"Oman","pk":"Pakistan","pw":"Palau","ps":"Palestine","pa":"Panama","pg":"Papua New Guinea","py":"Paraguay","pe":"Peru","ph":"Philippines","pn":"Pitcairn Islands","pl":"Poland","pt":"Portugal","pr":"Puerto Rico","qa":"Qatar","cg":"Republic of the Congo","ro":"Romania","ru":"Russia","rw":"Rwanda","re":"Réunion","bl":"Saint Barthélemy","sh":"Saint Helena, Ascension and Tristan da Cunha","kn":"Saint Kitts and Nevis","lc":"Saint Lucia","mf":"Saint Martin","pm":"Saint Pierre and Miquelon","vc":"Saint Vincent and the Grenadines","ws":"Samoa","sm":"San Marino","sa":"Saudi Arabia","sn":"Senegal","rs":"Serbia","sc":"Seychelles","sl":"Sierra Leone","sg":"Singapore","sx":"Sint Maarten","sk":"Slovakia","si":"Slovenia","sb":"Solomon Islands","so":"Somalia","za":"South Africa","gs":"South Georgia","kr":"South Korea","ss":"South Sudan","es":"Spain","lk":"Sri Lanka","sd":"Sudan","sr":"Suriname","sj":"Svalbard and Jan Mayen","se":"Sweden","ch":"Switzerland","sy":"Syria","st":"São Tomé and Príncipe","tw":"Taiwan","tj":"Tajikistan","tz":"Tanzania","th":"Thailand","tl":"Timor-Leste","tg":"Togo","tk":"Tokelau","to":"Tonga","tt":"Trinidad and Tobago","tn":"Tunisia","tr":"Turkey","tm":"Turkmenistan","tc":"Turks and Caicos Islands","tv":"Tuvalu","ug":"Uganda","ua":"Ukraine","ae":"United Arab Emirates","gb":"United Kingdom","us":"United States","um":"United States Minor Outlying Islands","vi":"United States Virgin Islands","uy":"Uruguay","uz":"Uzbekistan","vu":"Vanuatu","va":"Vatican City (Holy See)","ve":"Venezuela","vn":"Vietnam","wf":"Wallis and Futuna","eh":"Western Sahara","ye":"Yemen","zm":"Zambia","zw":"Zimbabwe","ax":"Åland Islands"};
const JOB_FEED_REGIONS=Object.fromEntries(Object.entries({"north-america":"ag ai aw bb bl bm bq bs bz ca cr cu cw dm do gd gl gp gt hn ht jm kn ky lc mf mq ms mx ni pa pm pr sv sx tc tt us vc vg vi","south-america":"ar bo br cl co ec fk gf gy pe py sr uy ve","africa":"ao bf bi bj bw cd cf cg ci cm cv dj dz eg eh er et ga gh gm gn gq gw ke km lr ls ly ma mg ml mr mu mw mz na ne ng re rw sc sd sh sl sn so ss st sz td tg tn tz ug yt za zm zw","europe":"ad al at ax ba be bg by ch cz de dk ee es fi fo fr gb gg gi gr hr hu ie im is it je li lt lu lv mc md me mk mt nl no pl pt ro rs ru se si sj sk sm ua va xk","asia":"ae af am az bd bh bn bt cn cy ge hk id il in io iq ir jo jp kg kh kp kr kw kz la lb lk mm mn mo mv my np om ph pk ps qa sa sg sy th tj tl tm tr tw uz vn ye","oceania":"as au cc ck cx fj fm gu hm ki mh mp nc nf nr nu nz pf pg pn pw sb tk to tv um vu wf ws","antarctica":"aq bv gs tf","middle-east":"ae bh cy eg il iq ir jo kw lb om ps qa sa sy tr ye"}).map(([region,codes])=>[region,codes.split(' ')]));
function jobFeedCountry(value){const x=String(value||'').trim().toLowerCase();return Object.keys(JOB_FEED_COUNTRIES).find(c=>JOB_FEED_COUNTRIES[c].includes(x))||Object.keys(JOB_FEED_ISO).find(c=>c===x||JOB_FEED_ISO[c].toLowerCase()===x)||'';}
function jobFeedScope(scope,file){
if(!file)return{kind:'master',label:'Land surveying jobs',path:'/api/feeds/jobs.xml'};
if(!/^[a-z0-9_-]+\.xml$/.test(file))return null;
const slug=file.slice(0,-4),roleSlug=slug.replace(/-/g,'_');
if(scope==='role')return ROLE_FAMILIES.includes(roleSlug)&&roleSlug!=='other'?{kind:'role',value:roleSlug,label:roleSlug.replace(/_/g,' '),path:'/api/feeds/jobs/role/'+roleSlug+'.xml'}:null;
if(scope==='lane')return ['geospatial','adjacent'].includes(slug)?{kind:'lane',value:slug,label:slug,path:'/api/feeds/jobs/lane/'+file}:null;
if(scope==='region'||scope==='alias'&&JOB_FEED_REGIONS[slug])return JOB_FEED_REGIONS[slug]?{kind:'region',value:slug,label:slug,path:'/api/feeds/jobs/region/'+file}:null;
if(scope==='country'||scope==='alias'){const code=jobFeedCountry(slug.replace(/-/g,' '));return code?{kind:'country',value:code,label:JOB_FEED_ISO[code],path:'/api/feeds/jobs/country/'+code+'.xml'}:null;}
return null;
}
const jobFeedText=(value,max=160)=>String(value||'').replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[contact omitted]').replace(/(?:\+?\d[\d(). -]{7,}\d)/g,'[contact omitted]').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uD800-\uDFFF\uFFFE\uFFFF]/g,'').trim().slice(0,max);
function jobFeedRole(d,title){
if(ROLE_FAMILIES.includes(d.roleFamily)&&d.roleFamily!=='other')return d.roleFamily;
for(const [r,pattern]of [
['party_chief',/\b(party chief|survey crew chief)\b/i],['instrument_operator',/\b(instrument (operator|person|man))\b/i],['rod_chain',/\b(rod ?man|rod person|chain ?man)\b/i],
['survey_technician',/\b(survey(ing)? technician)\b/i],['cad_technician',/\b(survey(ing)? cad|cad survey(ing)?)\b/i],
['licensed_surveyor',/\b(licensed surveyor|professional land surveyor|pls|rpls|psm)\b/i],['project_surveyor',/\b(project surveyor)\b/i],
['survey_manager',/\b(survey manager)\b/i],['hydrographic',/\bhydrographic\b/i],['construction_layout',/\b(construction staking|construction layout)\b/i],
['gis_mapping',/\b(gis|geospatial analyst)\b/i],['uas_lidar',/\b(lidar|photogrammetry|uas)\b/i]])if(pattern.test(title))return r;
return null;
}
function jobFeedLane(d,title){
if(CIVIL_RE.test(title)||/\b(valuation|valuer|appraiser|building surveyor|insurance surveyor|market research|cost consultant)\b/i.test(title))return'adjacent';
if(['gis_mapping','uas_lidar'].includes(d.roleFamily)||GIS_RE.test(title)&&!/\b(land surveyor|survey crew|party chief|survey technician)\b/i.test(title))return'geospatial';
if(ROLE_FAMILIES.includes(d.roleFamily)&&d.roleFamily!=='other'||TITLE_SURVEY.test(title)&&/\b(land|survey(ing)? (crew|technician|engineer|manager|assistant|draft)|surveyor|party chief|instrument|rod ?man|chain ?man|geodetic|geomatic|hydrographic|cadastral|pls|rpls|lsit|psm)\b/i.test(title))return'core';
return'unknown';
}
async function jobsPublicFeed(scope,file){
const spec=jobFeedScope(scope,file);if(!spec)return NF();
const t=Date.now(),recent=new Date(t-CONFIRM_DAYS*864e5).toISOString();
// Query only active public records, with one source provenance row per job. Missing or ambiguous evidence fails closed.
const rows=await all(`SELECT j.id,j.data,c.data AS firm,c.owner_id,c.is_verified,fi.extracted,fi.raw AS source_raw,fi.excerpt AS source_excerpt,fi.published_at AS source_posted,fi.decision,fi.source_id,
r.state AS review_state,r.link_status,r.link_ok_at,r.link_checked_at,r.hold_reason,st.listing,st.evidence
FROM jobs j JOIN companies c ON c.id=j.company_id
LEFT JOIN feed_items fi ON fi.id=json_extract(j.data,'$.source.itemId') AND fi.job_id=j.id AND fi.source_id=json_extract(j.data,'$.source.sourceId')
LEFT JOIN job_reviews r ON r.item_id=fi.id LEFT JOIN feed_source_terms st ON st.source_id=fi.source_id
WHERE json_extract(j.data,'$.status')='active' AND json_extract(j.data,'$.expiresAt')>? ORDER BY COALESCE(fi.published_at,json_extract(j.data,'$.postedDate'),json_extract(j.data,'$.publishedAt')) DESC,j.id LIMIT 2000`,now());
const entries=[];
for(const row of rows){
const d=parse(row.data),firm=parse(row.firm),ex=parse(row.extracted,{});
if(!isPublicJob(d)||!Number.isFinite(Date.parse(d.expiresAt))||firm.hiddenFromDirectory||firm.mergedInto||['pending_review','rejected','merged'].includes(firm.listingStatus)||d.employerHidden||d.visibility&&d.visibility!=='public')continue;
if(d.imported){
if(row.decision!=='imported'||row.review_state!=='published'||row.hold_reason||row.listing!=='permitted'||!String(row.evidence||'').trim()||row.link_status!=='ok'||!row.link_ok_at||row.link_ok_at<recent||!Number.isFinite(Date.parse(row.link_ok_at))||Date.parse(row.link_ok_at)>t)continue;
}else if(!row.owner_id||!d.publishedAt)continue;
const posted=d.imported?row.source_posted:d.postedDate||d.publishedAt;
if(!Number.isFinite(Date.parse(posted))||Date.parse(posted)>t||Date.parse(posted)>Date.parse(d.expiresAt))continue;
const explicitCountry=d.workLocation?.country||d.country||ex.country;
const country=jobFeedCountry(explicitCountry)||(!explicitCountry?(()=>{const place=String(d.location||'').split(',').at(-1).trim();return place.length>2&&jobFeedCountry(place)||((d.workLocation?.state||ex.state||place)&&US_STATES_SRV[d.workLocation?.state||ex.state||place]?'us':'');})():'');
const lane=jobFeedLane(d,d.title||''),role=jobFeedRole(d,d.title||'');
if(lane==='unknown')continue;
if(spec.kind==='lane'?lane!==spec.value:spec.kind==='role'?(role!==spec.value||lane==='adjacent'):lane!=='core')continue;
if(spec.kind==='country'&&country!==spec.value||spec.kind==='region'&&!JOB_FEED_REGIONS[spec.value].includes(country))continue;
const title=jobFeedText(d.title);if(!title)continue;
const slug=typeof d.slug==='string'&&/^[a-z0-9_-]{1,200}$/i.test(d.slug)?d.slug:row.id;
if(!/^[a-z0-9_-]{1,200}$/i.test(slug))continue;
const link=JOB_FEED_ORIGIN+(d.imported?'/job/':'/jobs/')+encodeURIComponent(slug)+'?utm_source=rss&utm_medium=feed';
const organization=jobFeedText(jobEmployerName(d,firm));if(!organization)continue;
const location=jobFeedText(d.workStyle==='remote'||d.isRemote?'Remote':d.location||[d.workLocation?.city,d.workLocation?.state].filter(Boolean).join(', '));
const deadline=d.imported?deadlineIn(String(parse(row.source_raw,{}).text||'')+'\n'+String(row.source_excerpt||'')):null;
const expiry=new Date(Math.min(Date.parse(d.expiresAt),deadline?Date.parse(deadline):Infinity)).toISOString();if(Date.parse(expiry)<=t)continue;
entries.push({id:row.id,title,link,organization,location,country,posted:new Date(posted).toUTCString(),expiry,lane,role});
if(entries.length>=100)break;
}
const self=JOB_FEED_ORIGIN+spec.path;
const xml='<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:scout="https://www.surveyorscout.com/"><channel>'+
'<title>'+xmlEsc('Surveyor Scout · '+spec.label)+'</title><link>'+JOB_FEED_ORIGIN+'/jobs</link><description>Current public, approved jobs. Adjacent fields have separate feeds.</description><atom:link href="'+xmlEsc(self)+'" rel="self" type="application/rss+xml"/><ttl>15</ttl>'+
entries.map(e=>'<item><title>'+xmlEsc(e.title)+'</title><link>'+xmlEsc(e.link)+'</link><guid isPermaLink="false">'+xmlEsc('scout-job:'+e.id)+'</guid><pubDate>'+e.posted+'</pubDate><description>'+xmlEsc([e.organization,e.location,'Listing expires '+e.expiry.slice(0,10)].filter(Boolean).join(' · '))+'</description><category>'+xmlEsc(e.lane)+'</category>'+(e.role?'<category>'+xmlEsc(e.role)+'</category>':'')+(e.country?'<scout:country>'+xmlEsc(e.country.toUpperCase())+'</scout:country>':'')+'<scout:expiresAt>'+e.expiry+'</scout:expiresAt></item>').join('')+'</channel></rss>';
return new Response(xml,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'}});
}

function jobsFeedCatalog(){
const files=[jobFeedScope(),...Object.keys(JOB_FEED_ISO).map(c=>jobFeedScope('country',c+'.xml')),...Object.keys(JOB_FEED_REGIONS).map(c=>jobFeedScope('region',c+'.xml')),...ROLE_FAMILIES.filter(c=>c!=='other').map(c=>jobFeedScope('role',c+'.xml')),...['geospatial','adjacent'].map(c=>jobFeedScope('lane',c+'.xml'))];
const opml='<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>Surveyor Scout public job feeds</title></head><body>'+files.map(f=>'<outline type="rss" text="'+xmlEsc(f.label)+'" title="'+xmlEsc(f.label)+'" xmlUrl="'+xmlEsc(JOB_FEED_ORIGIN+f.path)+'" htmlUrl="'+JOB_FEED_ORIGIN+'/jobs"/>').join('')+'</body></opml>';
return new Response(opml,{headers:{'Content-Type':'text/x-opml; charset=utf-8','Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff'}});
}
async function jobsRoute(me,m,url,body,at,getP){
if(m==='GET'){if(at('/api/feeds/jobs.xml'))return jobsPublicFeed();
if(at('/api/feeds/jobs.opml'))return jobsFeedCatalog();
if(at('/api/feeds/jobs/:scope/:file'))return jobsPublicFeed(getP().scope,getP().file);
if(at('/api/feeds/jobs/:file'))return jobsPublicFeed('alias',getP().file);}
if(at('/api/jobs/search')&&m==='GET')return jobsSearch(url);
if(at('/api/jobs/taxonomy')&&m==='GET')return ok({roleFamilies:ROLE_FAMILIES,seniority:SENIORITY_LEVELS,projectTypes:PROJECT_TYPES,workStyles:WORK_STYLES,
travelLevels:TRAVEL_LEVELS,relocationLevels:RELOCATION_LEVELS,payTypes:PAY_TYPES,credentialKinds:CRED_KINDS,credentialRequirements:CRED_REQUIREMENTS,recoVersion:RECO_VERSION});
if(at('/api/org/:id/jobs'))return m==='GET'?orgJobsList(me,getP().id):m==='POST'?createStructuredJob(me,getP().id,body):undefined;
if(at('/api/jobs/:id/transition')&&m==='POST')return jobTransitionRoute(me,getP().id,body);
if(at('/api/jobs/:id/preview')&&m==='GET')return jobPreview(me,getP().id);
if(at('/api/jobs/:id/apply')&&m==='POST')return applyOnce(me,getP().id,body);
if(at('/api/seeker/preferences'))return m==='GET'||m==='PUT'?seekerPrefs(me,m,body):undefined;
if(at('/api/seeker/recommendations')&&m==='GET')return myRecommendations(me);
if(at('/api/seeker/unsubscribe')&&m==='POST')return unsubscribeAlerts(me);
if(at('/api/seeker/saved-jobs')&&m==='GET')return savedJobs(me,m);
if(at('/api/seeker/saved-jobs/:jobId'))return['PUT','DELETE'].includes(m)?savedJobs(me,m,getP().jobId,body):undefined;
if(at('/api/seeker/searches'))return m==='GET'||m==='POST'?savedSearches(me,m,null,body):undefined;
if(at('/api/seeker/searches/:id'))return m==='PATCH'||m==='DELETE'?savedSearches(me,m,getP().id,body):undefined;
if(at('/api/imports/health')&&m==='GET')return importHealth(me);
return undefined;
}
