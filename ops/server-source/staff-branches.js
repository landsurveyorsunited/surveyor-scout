const STAFF_ROLES=['manager','recruiter','branch_recruiter','quote_handler','moderator'];
const STAFF_ROLE_LABELS={owner:'Organization owner',manager:'Manager',recruiter:'Recruiter (all offices)',branch_recruiter:'Branch recruiter',quote_handler:'Quote handler',moderator:'Moderator'};
let columnsReadyFor=null;
async function ensureBranchColumns(){
if(columnsReadyFor===ENV.DB)return;
const cols=(await all('PRAGMA table_info(org_coverage)')).map(c=>c.name);
if(!cols.includes('service')){try{await run('ALTER TABLE org_coverage ADD COLUMN service TEXT');}catch{}}
columnsReadyFor=ENV.DB;
}
async function officeScope(me,companyId){
if(!me.id||me.isAdmin)return null;
const owner=await one('SELECT 1 AS x FROM companies WHERE id=? AND owner_id=?',companyId,me.id);
if(owner)return null;
const s=await one('SELECT office_ids FROM member_scopes WHERE company_id=? AND user_id=?',companyId,me.id);
const ids=parse(s?.office_ids,[]);
return ids.length?new Set(ids):null;
}
async function jobInScope(me,companyId,jobData){
const scope=await officeScope(me,companyId);
return!scope||(!!jobData?.reportingOfficeId&&scope.has(jobData.reportingOfficeId));
}
async function applicationInScope(me,app){
const scope=await officeScope(me,app.company_id);
if(!scope)return true;
const j=await one('SELECT data FROM jobs WHERE id=?',app.job_id);
return!!j&&scope.has(parse(j.data).reportingOfficeId);
}
async function scopedApplications(me,companyId,rows){
const scope=await officeScope(me,companyId);
if(!scope)return rows;
const jobIds=[...new Set(rows.map(r=>r.job_id))];
const ok=new Set();
for(const id of jobIds){const j=await one('SELECT data FROM jobs WHERE id=?',id);if(j&&scope.has(parse(j.data).reportingOfficeId))ok.add(id);}
return rows.filter(r=>ok.has(r.job_id));
}
async function staffList(companyId){
return(await all(`SELECT m.user_id,m.role AS base_role,m.created_at,s.role AS scope_role,s.office_ids,p.username FROM ${CMJ} LEFT JOIN profiles p ON p.user_id=m.user_id WHERE m.company_id=? AND m.removed_at IS NULL ORDER BY m.created_at`,companyId)).map(m=>{
const role=m.scope_role||m.base_role;
return{userId:m.user_id,username:m.username,role,roleLabel:STAFF_ROLE_LABELS[role]||role,officeIds:parse(m.office_ids,[]),capabilities:ROLE_CAPABILITIES[role]||[],since:m.created_at};
});
}
async function setStaff(me,companyId,userId,body){
if(!(await canManage(me,companyId,'team')))return fail('Only the organization owner can change staff roles.',403);
const member=await one('SELECT role FROM company_members WHERE company_id=? AND user_id=? AND removed_at IS NULL',companyId,userId);
if(!member)return fail('That person is not on this organization\'s staff.',404);
if(member.role==='owner')return fail('Use ownership transfer to change the owner.',409);
const role=body.role;
if(!STAFF_ROLES.includes(role))return fail(`Choose one of: ${STAFF_ROLES.join(', ')}.`);
const offices=new Set((await all('SELECT id FROM org_offices WHERE company_id=?',companyId)).map(o=>o.id));
const officeIds=[...new Set(Array.isArray(body.officeIds)?body.officeIds:[])];
if(officeIds.some(id=>!offices.has(id)))return fail('Choose offices that belong to this organization.',403);
if(role==='branch_recruiter'&&!officeIds.length)return fail('A branch recruiter needs at least one office.');
const base=['manager','recruiter'].includes(role)?role:'recruiter';
const t=now();
await ENV.DB.batch([
q('UPDATE company_members SET role=? WHERE company_id=? AND user_id=?',base,companyId,userId),
(role===base&&!officeIds.length)
?q('DELETE FROM member_scopes WHERE company_id=? AND user_id=?',companyId,userId)
:q(`INSERT INTO member_scopes(company_id,user_id,role,office_ids,updated_at)VALUES(?,?,?,?,?)ON CONFLICT(company_id,user_id)DO UPDATE SET role=excluded.role,office_ids=excluded.office_ids,updated_at=excluded.updated_at`,companyId,userId,role,JSON.stringify(officeIds),t),
]);
await audit(me,'team.role','firm',companyId,userId,{role,officeIds});
return ok({staff:await staffList(companyId)});
}
async function coverageCopy(me,companyId,body){
if(!(await orgCan(me,companyId,'areas')))return fail('You cannot change this firm\'s service coverage.',403);
await ensureBranchColumns();
const offices=new Set((await all('SELECT id FROM org_offices WHERE company_id=?',companyId)).map(o=>o.id));
if(!offices.has(body.fromOfficeId)||!offices.has(body.toOfficeId)||body.fromOfficeId===body.toOfficeId)return fail('Choose two different offices of this firm.');
const rows=await all('SELECT*FROM org_coverage WHERE company_id=? AND office_id=?',companyId,body.fromOfficeId);
const existing=await all('SELECT kind,state,county,zip,service,radius_miles FROM org_coverage WHERE company_id=? AND office_id=?',companyId,body.toOfficeId);
const key=r=>[r.kind,r.state,normCounty(r.county),r.zip,r.service,r.radius_miles].join('|');
const have=new Set(existing.map(key));
const t=now();
const add=rows.filter(r=>!have.has(key(r)));
if(add.length)await ENV.DB.batch(add.map(r=>q(`INSERT INTO org_coverage(id,company_id,user_id,kind,state,county,zip,office_id,radius_miles,service,source,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,'firm-declared',?,?)`,uid('cov'),companyId,me.id,r.kind,r.state,r.county,r.zip,body.toOfficeId,r.radius_miles,r.service||null,t,t)));
return ok({copied:add.length,skipped:rows.length-add.length});
}
async function coveragePreview(me,companyId){
if(!(await orgCan(me,companyId,'areas')))return fail('Not allowed',403);
await ensureBranchColumns();
const f=(await loadDirectoryFirms(true)).find(x=>x.id===companyId);
if(!f)return ok({examples:[]});
const examples=[];
for(const r of f.rows.slice(0,12)){
const office=f.offices.find(o=>o.id===r.office_id);
const place=r.kind==='zip'?{kind:'zip',zip:r.zip,state:r.state,label:`ZIP ${r.zip}`}
:r.kind==='county'?{kind:'county',county:r.county,state:r.state,label:`${r.county} County, ${r.state}`}
:r.kind==='state'?{kind:'state',state:r.state,label:stateName(r.state)}
:office&&Number.isFinite(office.lat)?{kind:'point',lat:office.lat,lng:office.lng,state:office.state,label:`Near ${office.label}`}:null;
if(!place)continue;
const project=r.service||'not_sure';
const card=firmCard(f,place,project);
examples.push({search:place.label,project:PROPERTY_PROJECTS[project]?.label,group:card.coverage.group,label:card.coverage.label,fit:card.fit.level,office:office?.label||null});
}
return ok({examples});
}
async function activationState(row,d,access){
const cov=(await one('SELECT COUNT(*)AS n FROM org_coverage WHERE company_id=?',row.id)).n+(await one('SELECT COUNT(*)AS n FROM org_service_areas WHERE company_id=?',row.id)).n;
const intake=intakeView(d);
const steps=[
{key:'details',label:'Confirm business details (name, phone, website, main office)',done:!!d.detailsConfirmedAt,at:d.detailsConfirmedAt||null},
{key:'coverage',label:'Choose service areas (counties or ZIP codes you serve)',done:cov>0,at:null},
{key:'services',label:'Confirm project types and whether you are taking work',done:(d.services||[]).length>0&&intake.status!=='unknown',at:intake.updatedAt||null},
{key:'preview',label:'Preview your public listing',done:!!d.listingPreviewedAt,at:d.listingPreviewedAt||null},
];
const pending=[];
if(DRAFT_LISTING.has(d.listingStatus))pending.push({step:'Listing review',status:'waiting',note:'A moderator checks the listing and looks for duplicates.'});
const claim=await one("SELECT status FROM claims WHERE company_id=? AND status='pending' LIMIT 1",row.id);
if(claim)pending.push({step:'Ownership review',status:'waiting',note:'A moderator confirms you can manage this firm.'});
const creds=await all('SELECT status FROM org_credentials WHERE company_id=?',row.id);
pending.push(creds.some(c=>c.status==='verified')?{step:'License check',status:'done',note:'At least one credential was checked.'}
:creds.length?{step:'License check',status:'waiting',note:'Credentials are on file and waiting to be checked. This does not block publication.'}
:{step:'License check',status:'missing',note:'No license or registration on file. Add one so homeowners can verify it.'});
if(!cov)pending.push({step:'Service coverage',status:'missing',note:'Without coverage you appear only as “coverage not listed”.'});
return{checklist:access.role&&!DRAFT_LISTING.has(d.listingStatus)&&!['pending_claimant'].includes(access.role)?steps:null,beforePublication:pending};
}
async function activationStep(me,companyId,body){
if(!(await orgCan(me,companyId,'profile')))return fail('Not allowed',403);
if(!['details','preview'].includes(body.step))return fail('Unknown step');
const row=await one('SELECT data FROM companies WHERE id=?',companyId);
const d=parse(row.data);
if(body.step==='details'){d.detailsConfirmedAt=now();delete d.contactStale;d.contactConfirmedAt=now();}
else d.listingPreviewedAt=now();
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),companyId);
await invalidateDirectory();
return ok({success:true});
}
async function firmEvidence(row,d){
const claim=await one("SELECT created_at FROM claims WHERE company_id=? AND status='pending' LIMIT 1",row.id);
const managedSince=row.owner_id?(await one("SELECT MIN(created_at)AS t FROM company_members WHERE company_id=? AND role='owner'",row.id))?.t:null;
const creds=(await all("SELECT*FROM org_credentials WHERE company_id=? AND status!='rejected'",row.id)).map(credOut);
const firmRegs=creds.filter(c=>c.kind!=='individual_license'),people=creds.filter(c=>c.kind==='individual_license');
const state=String(d.address?.state||'').toUpperCase();
const rule=state?credentialRule(state):null;
const missing=[];
if(rule&&rule.kind!=='individual_license'&&!firmRegs.some(c=>c.jurisdiction===state))missing.push({kind:rule.kind,jurisdiction:state,label:rule.label,source:rule.source,sourceUrl:rule.sourceUrl,note:`No ${rule.label} on file.`});
if(!people.length)missing.push({kind:'individual_license',jurisdiction:state||'',label:'Individual surveyor license',note:'No individual license on file. Ask which licensed surveyor will sign your survey.'});
return{
ownership:row.owner_id?{status:'managed',label:'Managed by the firm on Surveyor Scout',since:managedSince}:claim?{status:'claim_pending',label:'Ownership claim under review',since:claim.created_at}:{status:'unclaimed',label:'Not claimed by the firm',since:null},
firmRegistration:firmRegs,individualLicenses:people,missing,
contact:{stale:!!d.contactStale,confirmedAt:d.contactConfirmedAt||d.detailsConfirmedAt||null},
};
}
async function fileDispute(me,key,body){
if(!me.id)return fail('Sign in to report a problem with this listing.',401);
const row=await resolveCompanyRow(key);
if(!row)return fail('Firm not found',404);
const reason=clean(body.reason,1000);
if(reason.length<10)return fail('Describe the problem (at least 10 characters).');
if(await one("SELECT id FROM moderation_items WHERE kind='claim_dispute' AND company_id=? AND user_id=? AND status='open'",row.id,me.id))return fail('Your report is already open.',409);
await run(`INSERT INTO moderation_items(id,kind,company_id,user_id,username,data,created_at)VALUES(?,'claim_dispute',?,?,?,?,?)`,
uid('mod'),row.id,me.id,me.username,JSON.stringify({reason,ownerAtReport:row.owner_username||null}),now());
return ok({success:true});
}
async function operatorHealth(me){
if(!me.isAdmin)return NA();
const disputes=await all("SELECT m.*,c.data AS firm,c.owner_username FROM moderation_items m LEFT JOIN companies c ON c.id=m.company_id WHERE m.kind='claim_dispute' AND m.status IN('open','revoked')ORDER BY m.created_at DESC LIMIT 100");
const firms=await all('SELECT id,data,owner_id,updated_at FROM companies LIMIT 5000');
const year=Date.now()-365*864e5;
const staleContacts=firms.map(f=>({f,d:parse(f.data)})).filter(({d})=>!d.hiddenFromDirectory&&!d.mergedInto&&(d.phone||d.email||d.website))
.filter(({d,f})=>d.contactStale||Date.parse(d.contactConfirmedAt||d.detailsConfirmedAt||f.updated_at||0)<year)
.slice(0,100).map(({f,d})=>({id:f.id,name:d.name,phone:d.phone||'',website:d.website||'',email:d.email||'',managed:!!f.owner_id,flagged:!!d.contactStale,
lastConfirmed:d.contactConfirmedAt||d.detailsConfirmedAt||null}));
const offices=await all('SELECT o.*,c.data AS firm FROM org_offices o JOIN companies c ON c.id=o.company_id');
const groups=new Map();
for(const o of offices){
const k=`${o.company_id}|${String(o.street||'').toLowerCase().replace(/[^a-z0-9]/g,'')}|${String(o.city||'').toLowerCase()}|${o.state}`;
if(!groups.has(k))groups.set(k,[]);
groups.get(k).push(o);
}
const duplicateOffices=[...groups.values()].filter(g=>g.length>1).map(g=>({companyId:g[0].company_id,firmName:parse(g[0].firm).name,
offices:g.map(o=>({id:o.id,label:o.label,street:o.street,city:o.city,state:o.state,isPrimary:!!o.is_primary}))}));
const merges=await all('SELECT*FROM org_merges ORDER BY created_at DESC LIMIT 50');
return ok({
disputes:disputes.map(m=>({id:m.id,companyId:m.company_id,firmName:parse(m.firm).name,owner:m.owner_username,by:m.username,status:m.status,at:m.created_at,...parse(m.data)})),
staleContacts,duplicateOffices,
merges:merges.map(m=>({id:m.id,kind:m.kind,fromId:m.from_id,toId:m.to_id,by:m.created_by,at:m.created_at,reversedAt:m.reversed_at,reason:m.reason})),
});
}
async function decideDispute(me,id,body){
if(!me.isAdmin)return NA();
const item=await one("SELECT*FROM moderation_items WHERE id=? AND kind='claim_dispute'",id);
if(!item)return NF();
const reason=clean(body.reason,500);
if(!reason)return fail('Give a reason.');
const t=now();
if(body.decision==='dismiss'&&item.status==='open'){
await run("UPDATE moderation_items SET status='dismissed',reason=?,resolved_by=?,resolved_at=? WHERE id=?",reason,me.username,t,id);
return ok({success:true});
}
if(body.decision==='revoke'&&item.status==='open'){
const c=await one('SELECT owner_id,owner_username FROM companies WHERE id=?',item.company_id);
const members=await all('SELECT user_id,role FROM company_members WHERE company_id=? AND removed_at IS NULL',item.company_id);
const data={...parse(item.data),snapshot:{owner_id:c.owner_id,owner_username:c.owner_username,members}};
await ENV.DB.batch([
q('UPDATE companies SET owner_id=NULL,owner_username=NULL,updated_at=? WHERE id=?',t,item.company_id),
q('UPDATE company_members SET removed_at=? WHERE company_id=? AND removed_at IS NULL',t,item.company_id),
q('UPDATE company_membership_periods SET ended_at=? WHERE company_id=? AND ended_at IS NULL',t,item.company_id),
q("UPDATE moderation_items SET status='revoked',data=?,reason=?,resolved_by=?,resolved_at=? WHERE id=?",JSON.stringify(data),reason,me.username,t,id),
]);
await audit(me,'claim.revoke','firm',item.company_id,reason);
await invalidateDirectory();
return ok({success:true});
}
if(body.decision==='reverse'&&item.status==='revoked'){
const snap=parse(item.data).snapshot;
await ENV.DB.batch([
q('UPDATE companies SET owner_id=?,owner_username=?,updated_at=? WHERE id=? AND owner_id IS NULL',snap.owner_id,snap.owner_username,t,item.company_id),
...snap.members.map(m=>q('UPDATE company_members SET removed_at=NULL,role=? WHERE company_id=? AND user_id=?',m.role,item.company_id,m.user_id)),
...snap.members.map(m=>q('INSERT INTO company_membership_periods(id,company_id,user_id,started_at)VALUES(?,?,?,?)',uid('period'),item.company_id,m.user_id,t)),
q("UPDATE moderation_items SET status='reinstated',reason=?,resolved_by=?,resolved_at=? WHERE id=?",reason,me.username,t,id),
]);
await audit(me,'claim.reinstate','firm',item.company_id,reason);
await invalidateDirectory();
return ok({success:true});
}
return fail('That decision does not apply.',409);
}
async function flagContact(me,companyId,body){
if(!me.isAdmin)return NA();
const row=await one('SELECT data,owner_id FROM companies WHERE id=?',companyId);
if(!row)return NF();
const d=parse(row.data);
if(body.stale===false)delete d.contactStale;else d.contactStale=now();
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),companyId);
if(body.stale!==false&&row.owner_id)await notify([row.owner_id],'Please confirm your contact details','Homeowners see a note that your phone or website may be out of date until you confirm them.',`/?mode=org&firm=${encodeURIComponent(companyId)}`,`contact:${companyId}:${d.contactStale}`);
await audit(me,body.stale===false?'contact.ok':'contact.stale','firm',companyId,d.name);
await invalidateDirectory();
return ok({success:true});
}
async function mergeOffices(me,body){
if(!me.isAdmin)return NA();
const keep=await one('SELECT*FROM org_offices WHERE id=?',body.keepId),drop=await one('SELECT*FROM org_offices WHERE id=?',body.dropId);
if(!keep||!drop||keep.id===drop.id||keep.company_id!==drop.company_id)return fail('Choose two offices of the same organization.');
const reason=clean(body.reason,500);
if(!reason)return fail('Give a reason.');
const cov=await all('SELECT id FROM org_coverage WHERE office_id=?',drop.id);
const jobs=(await all('SELECT id,data FROM jobs WHERE company_id=?',drop.company_id)).filter(j=>parse(j.data).reportingOfficeId===drop.id);
const scopes=(await all('SELECT company_id,user_id,office_ids FROM member_scopes WHERE company_id=?',drop.company_id)).filter(s=>parse(s.office_ids,[]).includes(drop.id));
const id=uid('merge'),t=now();
await ENV.DB.batch([
q('UPDATE org_coverage SET office_id=? WHERE office_id=?',keep.id,drop.id),
...jobs.map(j=>{const d=parse(j.data);d.reportingOfficeId=keep.id;return q('UPDATE jobs SET data=? WHERE id=?',JSON.stringify(d),j.id);}),
...scopes.map(s=>q('UPDATE member_scopes SET office_ids=? WHERE company_id=? AND user_id=?',JSON.stringify([...new Set(parse(s.office_ids,[]).map(x=>(x===drop.id?keep.id:x)))]),s.company_id,s.user_id)),
q('DELETE FROM org_offices WHERE id=?',drop.id),
q(`INSERT INTO org_merges(id,kind,from_id,to_id,moved,snapshot,reason,created_by,created_at)VALUES(?,'office',?,?,?,?,?,?,?)`,id,drop.id,keep.id,
JSON.stringify({coverage:cov.map(c=>c.id),jobs:jobs.map(j=>j.id),scopes:scopes.map(s=>({user_id:s.user_id,office_ids:parse(s.office_ids,[])}))}),JSON.stringify(drop),reason,me.username||me.id,t),
]);
await audit(me,'office.merge','firm',drop.company_id,`${drop.label} → ${keep.label}`);
return ok({mergeId:id});
}
async function mergeCompanies(me,body){
if(!me.isAdmin)return NA();
const from=await one('SELECT*FROM companies WHERE id=?',body.fromId),to=await one('SELECT*FROM companies WHERE id=?',body.toId);
if(!from||!to||from.id===to.id)return fail('Choose two different firms.');
if(parse(to.data).mergedInto)return fail('The target firm was itself merged; merge into its target instead.');
const reason=clean(body.reason,500);
if(!reason)return fail('Give a reason.');
const fd=parse(from.data);
const moved={};
for(const table of['org_offices','org_coverage','org_credentials','org_service_areas','jobs'])moved[table]=(await all(`SELECT ${table==='org_coverage'||table==='org_offices'||table==='org_credentials'||table==='org_service_areas'||table==='jobs'?'id':'id'} FROM ${table} WHERE company_id=?`,from.id)).map(r=>r.id);
const newAliases=[];
for(const a of[from.id,fd.slug].filter(Boolean))if(!(await one('SELECT alias FROM org_aliases WHERE alias=?',a)))newAliases.push(a);
const movedAliases=(await all('SELECT alias,kind FROM org_aliases WHERE company_id=?',from.id));
const id=uid('merge'),t=now();
const data={...fd,mergedInto:to.id,hiddenFromDirectory:true};
await ENV.DB.batch([
...Object.entries(moved).flatMap(([table,ids])=>ids.map(rid=>q(`UPDATE ${table} SET company_id=? WHERE id=?`,to.id,rid))),
...newAliases.map(a=>q("INSERT INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'merged',?)",a,to.id,t)),
q("UPDATE org_aliases SET company_id=?,kind='merged' WHERE company_id=?",to.id,from.id),
q('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(data),t,from.id),
q(`INSERT INTO org_merges(id,kind,from_id,to_id,moved,snapshot,reason,created_by,created_at)VALUES(?,'company',?,?,?,?,?,?,?)`,id,from.id,to.id,
JSON.stringify({...moved,newAliases,movedAliases}),from.data,reason,me.username||me.id,t),
]);
for(const j of moved.jobs)await enqueueRecoEvent('job',j);
await audit(me,'company.merge','firm',to.id,`${fd.name} → ${parse(to.data).name}`,{from:from.id,reason});
await invalidateDirectory();
return ok({mergeId:id});
}
async function reverseMerge(me,id,body){
if(!me.isAdmin)return NA();
const m=await one('SELECT*FROM org_merges WHERE id=?',id);
if(!m)return NF();
if(m.reversed_at)return fail('Already reversed',409);
const reason=clean(body.reason,500);
if(!reason)return fail('Give a reason.');
const moved=parse(m.moved,{}),t=now();
if(m.kind==='office'){
const office=parse(m.snapshot);
await ENV.DB.batch([
q(`INSERT INTO org_offices(id,company_id,user_id,label,street,city,state,zip,phone,lat,lng,is_primary,source,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
office.id,office.company_id,office.user_id,office.label,office.street,office.city,office.state,office.zip,office.phone,office.lat,office.lng,0,office.source,office.created_at,t),
...moved.coverage.map(cid=>q('UPDATE org_coverage SET office_id=? WHERE id=?',m.from_id,cid)),
...moved.scopes.map(s=>q('UPDATE member_scopes SET office_ids=? WHERE company_id=? AND user_id=?',JSON.stringify(s.office_ids),office.company_id,s.user_id)),
q('UPDATE org_merges SET reversed_at=?,reversed_by=? WHERE id=?',t,me.username||me.id,id),
]);
for(const jid of moved.jobs){const j=await one('SELECT data FROM jobs WHERE id=?',jid);if(j){const d=parse(j.data);d.reportingOfficeId=m.from_id;await run('UPDATE jobs SET data=? WHERE id=?',JSON.stringify(d),jid);}}
}else{
await ENV.DB.batch([
...['org_offices','org_coverage','org_credentials','org_service_areas','jobs'].flatMap(table=>(moved[table]||[]).map(rid=>q(`UPDATE ${table} SET company_id=? WHERE id=?`,m.from_id,rid))),
...(moved.newAliases||[]).map(a=>q('DELETE FROM org_aliases WHERE alias=? AND company_id=?',a,m.to_id)),
...(moved.movedAliases||[]).map(a=>q('UPDATE org_aliases SET company_id=?,kind=? WHERE alias=?',m.from_id,a.kind,a.alias)),
q('UPDATE companies SET data=?,updated_at=? WHERE id=?',m.snapshot,t,m.from_id),
q('UPDATE org_merges SET reversed_at=?,reversed_by=? WHERE id=?',t,me.username||me.id,id),
]);
for(const j of moved.jobs||[])await enqueueRecoEvent('job',j);
await invalidateDirectory();
}
await audit(me,`${m.kind}.unmerge`,'firm',m.to_id,reason);
return ok({success:true});
}
async function branchRoute(me,m,url,body,at,getP){
if(at('/api/org/:id/staff')&&m==='GET')return(await orgCan(me,getP().id,'access'))?ok({staff:await staffList(getP().id),roles:STAFF_ROLES.map(r=>({key:r,label:STAFF_ROLE_LABELS[r],capabilities:ROLE_CAPABILITIES[r]}))}):fail('Not allowed',403);
if(at('/api/org/:id/staff/:userId')&&m==='PUT')return setStaff(me,getP().id,getP().userId,body);
if(at('/api/org/:id/coverage/copy')&&m==='POST')return coverageCopy(me,getP().id,body);
if(at('/api/org/:id/coverage/preview')&&m==='GET')return coveragePreview(me,getP().id);
if(at('/api/org/:id/activation')&&m==='POST')return activationStep(me,getP().id,body);
if(at('/api/firms/:key/dispute')&&m==='POST')return fileDispute(me,getP().key,body);
if(at('/api/admin/org-health')&&m==='GET')return operatorHealth(me);
if(at('/api/admin/disputes/:id')&&m==='POST')return decideDispute(me,getP().id,body);
if(at('/api/admin/companies/:id/contact')&&m==='POST')return flagContact(me,getP().id,body);
if(at('/api/admin/offices/merge')&&m==='POST')return mergeOffices(me,body);
if(at('/api/admin/companies/merge')&&m==='POST')return mergeCompanies(me,body);
if(at('/api/admin/merges/:id/reverse')&&m==='POST')return reverseMerge(me,getP().id,body);
return undefined;
}
let inquiryColumnsFor=null;
async function ensureInquiryColumns(){
if(inquiryColumnsFor===ENV.DB)return;
const cols=(await all('PRAGMA table_info(inquiries)')).map(c=>c.name);
for(const[c,type]of[['office_id','TEXT'],['firm_unread','INTEGER NOT NULL DEFAULT 1'],['routing_note','TEXT'],['value_cents','INTEGER'],['follow_up_at','TEXT'],['lost_reason','TEXT'],['review_requested_at','TEXT']])
if(!cols.includes(c)){try{await run(`ALTER TABLE inquiries ADD COLUMN ${c} ${type}`);}catch{}}
inquiryColumnsFor=ENV.DB;
}
async function quoteDestination(companyId){
const row=await one('SELECT data,owner_id FROM companies WHERE id=?',companyId);
const q=parse(row?.data).quotes||{};
if(!q.enabled||!q.intakeOwnerId)return null;
const ok=q.intakeOwnerId===row.owner_id||!!(await inquiryMember({id:q.intakeOwnerId},companyId));
return ok?{intakeOwnerId:q.intakeOwnerId,email:q.email||''}:null;
}
async function quoteSettings(me,companyId,body){
if(!(await canManage(me,companyId,'team')))return fail('Only the organization owner can change how quote requests are received.',403);
const row=await one('SELECT data FROM companies WHERE id=?',companyId);
const d=parse(row.data);
const enabled=body.enabled===true;
const owner=clean(body.intakeOwnerId,100);
if(enabled&&!owner)return fail('Choose who receives requests that no single office covers.');
if(enabled&&!(await inquiryMember({id:owner},companyId))&&!(await one('SELECT 1 AS x FROM companies WHERE id=? AND owner_id=?',companyId,owner)))return fail('The intake owner must be the owner, a manager or a quote handler.');
const email=clean(body.email,200);
if(email&&!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email))return fail('Check the email address.');
d.quotes={enabled,intakeOwnerId:owner||null,email,updatedAt:now()};
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),companyId);
await invalidateDirectory();
await audit(me,'quotes.settings','firm',companyId,enabled?'enabled':'disabled');
return ok({quotes:d.quotes});
}
async function routeInquiry(companyId,site,project,dest){
await ensureBranchColumns();
let place={zip:site.zip||null,county:site.county||null,state:site.state,lat:null,lng:null};
if(site.zip&&!site.county){const p=await resolvePlace(site.zip).catch(()=>null);if(p&&!p.error)place={...place,county:p.county,lat:p.lat,lng:p.lng};}
const rows=await all('SELECT r.*,o.label AS office_label,g.lat AS glat,g.lng AS glng,o.lat AS olat,o.lng AS olng FROM org_coverage r LEFT JOIN org_offices o ON o.id=r.office_id LEFT JOIN office_geo g ON g.office_id=o.id WHERE r.company_id=? AND r.office_id IS NOT NULL',companyId);
const hit=new Map();
for(const r of rows){
if(r.service&&project&&project!=='not_sure'&&r.service!==project)continue;
const lat=r.glat??r.olat,lng=r.glng??r.olng;
const match=(r.kind==='zip'&&place.zip&&r.zip===place.zip)||(r.kind==='county'&&place.county&&r.state===place.state&&normCounty(r.county)===normCounty(place.county))
||(r.kind==='state'&&r.state===place.state)||(r.kind==='radius'&&Number.isFinite(lat)&&Number.isFinite(place.lat)&&milesBetween({lat,lng},place)<=r.radius_miles);
if(match)hit.set(r.office_id,{tier:r.kind==='zip'?3:r.kind==='state'?1:2,label:r.office_label});
}
const best=Math.max(0,...[...hit.values()].map(h=>h.tier));
const offices=[...hit.entries()].filter(([,h])=>h.tier===best).map(([id,h])=>({id,label:h.label}));
if(offices.length===1){
const office=offices[0];
const staff=(await all(`SELECT m.user_id,COALESCE(s.role,m.role)AS role,s.office_ids FROM ${CMJ} WHERE m.company_id=? AND m.removed_at IS NULL`,companyId)).filter(m=>ROLE_CAPABILITIES[m.role]?.includes('inquiries')&&parse(m.office_ids,[]).includes(office.id));
return{officeId:office.id,recipients:staff.length?staff.map(s=>s.user_id):[dest.intakeOwnerId],note:staff.length?`Routed to ${office.label} by its coverage`:`${office.label} covers this area; no one is assigned there, so the intake owner has it`};
}
return{officeId:null,recipients:[dest.intakeOwnerId],note:offices.length?`Several offices cover this area (${offices.map(o=>o.label).join(', ')}); the intake owner assigns it`:'No office lists this area; the intake owner assigns it'};
}
async function inquiryAccess(me,inq){
if(!(await inquiryMember(me,inq.company_id)))return false;
const scope=await officeScope(me,inq.company_id);
return!scope||(inq.office_id&&scope.has(inq.office_id))||inq.assigned_to===me.id;
}
async function directorySettings(){
const row=await one("SELECT value FROM kv_cache WHERE key='directory_settings'");
return{fallbackRadiusMiles:50,...parse(row?.value)};
}
async function putDirectorySettings(me,body){
if(!me.isAdmin)return NA();
const r=Number(body.fallbackRadiusMiles);
if(!(r>=5&&r<=300))return fail('Fallback radius must be 5–300 miles.');
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('directory_settings',?,?)${KVU}`,JSON.stringify({fallbackRadiusMiles:Math.round(r)}),now());
return ok({settings:await directorySettings()});
}
function placeOnly(where){
const w=clean(where,160);
const parts=w.split(',').map(x=>x.trim()).filter(Boolean);
if(parts.length>=2&&/^\d+[a-z]?\s+\S+/i.test(parts[0])&&!/^\d{5}(-\d{4})?$/.test(parts[0])){
const rest=parts.slice(1).join(', ');
const zip=rest.match(/\b(\d{5})\b/)?.[1];
return{where:zip||rest.replace(/\s*\b\d{5}(-\d{4})?\b/,'').trim(),stripped:true};
}
return{where:w,stripped:false};
}
async function recordDemand(place,project,covered){
await run(`INSERT INTO demand_daily(day,state,county,project,searches,no_coverage)VALUES(?,?,?,?,1,?)ON CONFLICT(day,state,county,project)DO UPDATE SET searches=searches+1,no_coverage=no_coverage+excluded.no_coverage`,
now().slice(0,10),place.state||'',place.county||'',project,covered?0:1);
if(/^\d{5}$/.test(place.zip||''))await run(`INSERT INTO demand_zip_daily(day,zip,project,searches,no_coverage)VALUES(?,?,?,1,?)ON CONFLICT(day,zip,project)DO UPDATE SET searches=searches+1,no_coverage=no_coverage+excluded.no_coverage`,now().slice(0,10),place.zip,project,covered?0:1);
}
async function directoryDemand(me){
if(!me.isAdmin)return NA();
const since=new Date(Date.now()-90*864e5).toISOString().slice(0,10);
return ok({settings:await directorySettings(),demand:await all(`SELECT state,county,project,SUM(searches)AS searches,SUM(no_coverage)AS noCoverage FROM demand_daily WHERE day>=? GROUP BY state,county,project ORDER BY noCoverage DESC,searches DESC LIMIT 100`,since)});
}
async function createWatch(me,body){
if(!me.id)return fail('Sign in to be told when a firm covers this area.',401);
const{where}=placeOnly(body.where);
const place=await resolvePlace(where);
if(place.error)return fail(place.error,422);
const project=PROPERTY_PROJECTS[body.project]?body.project:'not_sure';
if((await one('SELECT COUNT(*)AS n FROM coverage_watches WHERE user_id=?',me.id)).n>=20)return fail('You can watch up to 20 areas.',409);
const id=uid('watch');
await run('INSERT INTO coverage_watches(id,user_id,label,state,county,zip,project,created_at)VALUES(?,?,?,?,?,?,?,?)',
id,me.id,place.label,place.state,place.county||null,place.zip||null,project,now());
return ok({watch:{id,label:place.label,project}});
}
async function notifyWatches(companyId){
const firm=parse((await one('SELECT data FROM companies WHERE id=?',companyId))?.data);
if(firm.hiddenFromDirectory)return;
const cov=await all('SELECT kind,state,county,zip,service FROM org_coverage WHERE company_id=?',companyId);
const watches=await all('SELECT*FROM coverage_watches LIMIT 5000');
const hits=watches.filter(w=>cov.some(c=>(!c.service||w.project==='not_sure'||c.service===w.project)&&
((c.kind==='zip'&&w.zip&&c.zip===w.zip)||(c.kind==='county'&&w.county&&c.state===w.state&&normCounty(c.county)===normCounty(w.county))||(c.kind==='state'&&c.state===w.state))));
if(!hits.length)return;
await ENV.DB.batch(hits.map(w=>q(`INSERT OR IGNORE INTO notification_outbox(id,user_id,kind,title,body,path,status,attempts,created_at)VALUES(?,?,'coverage_watch',?,?,?,'pending',0,?)`,
`watch:${w.id}:${companyId}`,w.user_id,`A surveyor now covers ${w.label}`.slice(0,200),`${firm.name} lists your area.`,`/?company=${encodeURIComponent(firm.slug||companyId)}`,now())));
await later(deliverOutbox());
}
async function quoteRoute(me,m,url,body,at,getP){
if(at('/api/org/:id/quote-settings')&&m==='PUT')return quoteSettings(me,getP().id,body);
if(at('/api/directory/watch')&&m==='POST')return createWatch(me,body);
if(at('/api/admin/pilot')&&m==='GET')return pilotDashboard(me);
if(at('/api/admin/directory'))return m==='GET'?directoryDemand(me):m==='PUT'?putDirectorySettings(me,body):undefined;
if(at('/api/inquiries/:id/message')&&m==='POST')return requesterMessage(me,getP().id,body);
return undefined;
}
async function requesterMessage(me,id,body){
await ensureInquiryColumns();
const r=await one('SELECT*FROM inquiries WHERE id=?',id);
if(!r||r.user_id!==me.id)return NF();
if(['closed','withdrawn'].includes(r.status))return fail('This request is closed.',409);
const message=clean(body.message,3000);
if(!message)return fail('Write a message.');
const t=now(),eid=uid('iev');
const notifyTo=r.assigned_to||(await quoteDestination(r.company_id))?.intakeOwnerId;
await ENV.DB.batch([
q("INSERT INTO inquiry_events(id,inquiry_id,user_id,kind,message,created_at)VALUES(?,?,?,'requester_message',?,?)",eid,id,me.id,message,t),
q('UPDATE inquiries SET firm_unread=1,updated_at=? WHERE id=?',t,id),
...(notifyTo?[q(`INSERT OR IGNORE INTO notification_outbox(id,user_id,kind,title,body,path,status,attempts,created_at)VALUES(?,?,'inquiry_reply',?,NULL,?,'pending',0,?)`,
`inquiry-reply:${eid}`,notifyTo,`New message on ${r.reference}`,`/?mode=org&firm=${encodeURIComponent(r.company_id)}&tab=requests`,t)]:[]),
]);
await later(deliverOutbox());
return ok({success:true});
}
