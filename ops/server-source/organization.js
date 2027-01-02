const ORG_CAPS={
owner:[...ROLE_CAPABILITIES.owner,'offices','areas','credentials','job_drafts'],
manager:[...ROLE_CAPABILITIES.manager,'offices','areas','credentials','job_drafts'],
recruiter:[...ROLE_CAPABILITIES.recruiter,'job_drafts'],
branch_recruiter:[...ROLE_CAPABILITIES.branch_recruiter,'job_drafts'],
quote_handler:[...ROLE_CAPABILITIES.quote_handler],
moderator:[...ROLE_CAPABILITIES.moderator],
draft_creator:['profile','offices','areas','credentials','job_drafts'],
pending_claimant:['job_drafts'],
};
const DRAFT_LISTING=new Set(['draft','pending_review']);
const CREDENTIAL_STATUSES=['pending','verified','rejected','expired'];
const CREDENTIAL_RULES={
FL:{kind:'firm_authorization',label:'Florida Certificate of Authorization (LB number)',example:'LB 7654',
pattern:/^LB\s?#?\s?\d{2,6}$/i,source:'Florida Board of Professional Surveyors and Mappers (FDACS)',
sourceUrl:'https://www.fdacs.gov/Business-Services/Surveyors-and-Mappers'},
TX:{kind:'firm_registration',label:'Texas surveying firm registration number (TBPELS)',example:'10194000',
pattern:/^\d{8}$/,source:'Texas Board of Professional Engineers and Land Surveyors (TBPELS)',
sourceUrl:'https://pels.texas.gov/'},
};
function credentialRule(state,kind){
const st=String(state||'').toUpperCase();
const rule=CREDENTIAL_RULES[st];
if(rule&&(!kind||kind===rule.kind))return{jurisdiction:st,...rule,pattern:undefined,patternSource:rule.pattern.source};
return{jurisdiction:st,kind:'individual_license',label:`${stateName(st)||'State'} professional surveyor license (surveyor in responsible charge)`,
example:'PS 12345',patternSource:'^[A-Z0-9][A-Z0-9 #.-]{2,24}$',source:`${stateName(st)||'State'} surveying licensing board`,sourceUrl:''};
}
function checkCredential(state,kind,identifier){
const rule=credentialRule(state,kind);
const id=clean(identifier,40).toUpperCase();
if(!id)return{error:`Enter your ${rule.label}.`};
if(!new RegExp(rule.patternSource,'i').test(id))return{error:`That doesn't look like a ${rule.label}. Example: ${rule.example}.`};
return{rule,identifier:id};
}
const US_STATE_CODES=new Set(Object.keys(US_STATES_SRV));
async function orgAccess(me,companyId){
if(!me.id||!companyId)return{role:null,caps:[]};
if(me.isAdmin)return{role:'admin',caps:[...ORG_CAPS.owner]};
const member=await membership(me,companyId);
if(member)return{role:member.role,caps:ORG_CAPS[member.role]||[]};
const row=await one('SELECT user_id,owner_id,data FROM companies WHERE id=?',companyId);
if(row&&!row.owner_id&&row.user_id===me.id&&DRAFT_LISTING.has(parse(row.data).listingStatus))return{role:'draft_creator',caps:ORG_CAPS.draft_creator};
const claim=await one("SELECT id FROM claims WHERE company_id=? AND user_id=? AND status='pending'",companyId,me.id);
if(claim)return{role:'pending_claimant',caps:ORG_CAPS.pending_claimant};
return{role:null,caps:[]};
}
const orgCan=async(me,companyId,cap)=>(await orgAccess(me,companyId)).caps.includes(cap);
async function resolveCompanyRow(key){
key=clean(key,200);
if(!key)return null;
let row=await one("SELECT*FROM companies WHERE id=?1 OR json_extract(data,'$.slug')=?1",key);
if(!row){
const alias=await one('SELECT company_id FROM org_aliases WHERE alias=?',key);
if(alias)row=await one('SELECT*FROM companies WHERE id=?',alias.company_id);
}
for(let hops=0;row&&hops<3;hops++){
const into=parse(row.data).mergedInto;
if(!into)break;
row=(await one('SELECT*FROM companies WHERE id=?',into))||row;
if(row.id!==into)break;
}
return row;
}
async function rememberSlugAlias(companyId,oldSlug,newSlug){
const t=now();
await ENV.DB.batch([
...(oldSlug?[q("INSERT INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'previous-slug',?)ON CONFLICT(alias)DO UPDATE SET kind='previous-slug' WHERE company_id=excluded.company_id",oldSlug,companyId,t)]:[]),
...(newSlug?[q("INSERT OR IGNORE INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'slug',?)",newSlug,companyId,t)]:[]),
]);
}
async function orgCounts(){
const n=async(sql)=>((await one(sql))||{}).n||0;
return{
companies:await n('SELECT COUNT(*)AS n FROM companies'),
aliases:await n('SELECT COUNT(*)AS n FROM org_aliases'),
offices:await n('SELECT COUNT(*)AS n FROM org_offices'),
primaryOffices:await n('SELECT COUNT(*)AS n FROM org_offices WHERE is_primary=1'),
claims:await n('SELECT COUNT(*)AS n FROM claims'),
members:await n('SELECT COUNT(*)AS n FROM company_members WHERE removed_at IS NULL'),
};
}
function primaryOfficeStatement(companyId,d,t){
const a=d.address||{};
if(!a.city&&!a.state)return null;
return q(`INSERT OR IGNORE INTO org_offices(id,company_id,user_id,label,street,city,state,zip,phone,lat,lng,is_primary,source,created_at,updated_at)VALUES(?,?,NULL,'Main office',?,?,?,?,?,?,?,1,'legacy-listing',?,?)`,
`office-primary-${companyId}`,companyId,clean(a.street,200),clean(a.city,100),clean(a.state,2).toUpperCase(),clean(a.zip,20),
clean(d.phone,50),Number.isFinite(d.location?.lat)?d.location.lat:null,Number.isFinite(d.location?.lng)?d.location.lng:null,t,t);
}
async function runOrgMigration(me=null){
const before=await orgCounts();
const t=now();
let after='',scanned=0;
for(let page=0;page<30;page++){
const rows=await all('SELECT id,data FROM companies WHERE id>? ORDER BY id LIMIT 500',after);
if(!rows.length)break;
const statements=[];
for(const r of rows){
const d=parse(r.data);
if(d.slug)statements.push(q("INSERT OR IGNORE INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'slug',?)",d.slug,r.id,t));
const office=primaryOfficeStatement(r.id,d,t);
if(office)statements.push(office);
}
if(statements.length)await ENV.DB.batch(statements);
scanned+=rows.length;
after=rows.at(-1).id;
if(rows.length<500)break;
}
const result={before,after:await orgCounts(),scanned};
await run('INSERT INTO org_migrations(id,ran_at,counts)VALUES(?,?,?)',uid('orgmig'),t,JSON.stringify(result));
if(me)await audit(me,'org.migrate','system','org','Organization migration',result);
return result;
}
let orgMigrated=false;
async function ensureOrgMigration(){
if(orgMigrated)return;
if(!(await one('SELECT id FROM org_migrations LIMIT 1')))await runOrgMigration();
orgMigrated=true;
}
async function ensurePrimaryOffice(row){
const st=primaryOfficeStatement(row.id,parse(row.data),now());
if(st)await st.run();
}
async function orgSearch(me,url){
const text=clean(url.searchParams.get('q'),120);
const state=clean(url.searchParams.get('state'),2).toUpperCase();
if(text.length<2)return ok({results:[]});
const like=`%${text.replace(/[%_]/g,' ').trim()}%`;
const rows=state
?await all("SELECT id,data,owner_id,user_id FROM companies WHERE UPPER(json_extract(data,'$.address.state'))=? LIMIT 3000",state)
:await all("SELECT id,data,owner_id,user_id FROM companies WHERE json_extract(data,'$.name')LIKE ? LIMIT 300",like);
const needle=text.toLowerCase();
const scored=rows.map(r=>({r,d:parse(r.data)}))
.filter(({d})=>d.name&&!d.mergedInto&&d.employerType!=='recruiter'&&!/^Unlisted employer/.test(d.name)&&d.listingStatus!=='rejected')
.map(x=>({...x,score:Math.max(nameScore(x.d.name,text),String(x.d.name).toLowerCase().includes(needle)?0.9:0)}))
.filter(x=>x.score>=0.34)
.sort((a,b)=>b.score-a.score||String(a.d.name).localeCompare(String(b.d.name)))
.slice(0,8);
const ids=scored.map(x=>x.r.id);
const marks=ids.map(()=>'?').join(',');
const[claims,members,mine,myAccess]=ids.length?await Promise.all([
all(`SELECT company_id,COUNT(*)AS n FROM claims WHERE status='pending' AND company_id IN(${marks})GROUP BY company_id`,...ids),
all(`SELECT company_id,COUNT(*)AS n FROM company_members WHERE removed_at IS NULL AND company_id IN(${marks})GROUP BY company_id`,...ids),
me.id?all(`SELECT company_id,status FROM claims WHERE user_id=? AND company_id IN(${marks})`,me.id,...ids):[],
me.id?all(`SELECT company_id,status FROM org_access_requests WHERE user_id=? AND status='pending' AND company_id IN(${marks})`,me.id,...ids):[],
]):[[],[],[],[]];
const count=(list,id)=>list.find(x=>x.company_id===id)?.n||0;
return ok({results:scored.map(({r,d})=>{
const managed=!!r.owner_id||count(members,r.id)>0;
const status=DRAFT_LISTING.has(d.listingStatus)?'under_review':managed?'managed':count(claims,r.id)?'claim_pending':'unclaimed';
let relation=null;
if(me.id){
if(r.owner_id===me.id)relation='owner';
else if(mine.some(c=>c.company_id===r.id&&c.status==='pending'))relation='claim_pending';
else if(myAccess.some(a=>a.company_id===r.id))relation='access_pending';
else if(r.user_id===me.id&&DRAFT_LISTING.has(d.listingStatus))relation='draft_creator';
}
return{id:r.id,name:d.name,slug:d.slug,city:d.address?.city||'',state:d.address?.state||'',status,relation,
hidden:!!d.hiddenFromDirectory};
})});
}
async function onboardingDraft(me,method,body){
if(!me.id)return fail('Sign in to save your progress to your account.',401);
if(method==='GET'){
const row=await one('SELECT data,updated_at FROM onboarding_drafts WHERE user_id=?',me.id);
return ok({draft:row?parse(row.data,null):null,updatedAt:row?.updated_at||null});
}
if(method==='DELETE'){await run('DELETE FROM onboarding_drafts WHERE user_id=?',me.id);return ok({success:true});}
const draft=body?.draft;
if(!draft||typeof draft!=='object'||Array.isArray(draft))return fail('Nothing to save.');
const json=JSON.stringify(draft);
if(json.length>40000)return fail('This draft is too large.');
const t=now();
await run(`INSERT INTO onboarding_drafts(user_id,data,updated_at)VALUES(?,?,?)ON CONFLICT(user_id)DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`,me.id,json,t);
return ok({success:true,updatedAt:t});
}
async function insertCredential(me,companyId,state,kind,identifier,holderName){
const checked=checkCredential(state,kind,identifier);
if(checked.error)return checked;
const{rule}=checked;
const existing=await one('SELECT id FROM org_credentials WHERE company_id=? AND jurisdiction=? AND kind=? AND identifier=?',companyId,rule.jurisdiction,rule.kind,checked.identifier);
if(existing)return{id:existing.id,existed:true};
const id=uid('cred'),t=now();
await run(`INSERT INTO org_credentials(id,company_id,user_id,kind,jurisdiction,identifier,holder_name,source,source_url,status,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)`,id,companyId,me.id,rule.kind,rule.jurisdiction,checked.identifier,
clean(holderName,200),rule.source,rule.sourceUrl,t,t);
return{id};
}
async function onboardingClaim(me,body){
if(!me.id)return fail('Sign in to claim a firm.',401);
const company=await one('SELECT id,owner_id,data FROM companies WHERE id=?',body.companyId);
if(!company)return fail('Firm not found',404);
if(company.owner_id===me.id)return fail('You already manage this firm.',409);
if(company.owner_id||await one('SELECT 1 AS x FROM company_members WHERE company_id=? AND removed_at IS NULL',company.id))
return ok({error:'This firm is already managed. Request access from its team instead.',outcome:'request_access'},409);
const prior=await one("SELECT status FROM claims WHERE company_id=? AND user_id=? AND status IN('pending','approved')",company.id,me.id);
if(prior)return fail(prior.status==='pending'?'Your claim for this firm is already waiting for review.':'You have already claimed this firm.',409);
const firm=parse(company.data);
const state=clean(body.licenseState||firm.address?.state,2).toUpperCase();
const cred=checkCredential(state,body.credentialKind,body.licenseNumber);
if(cred.error)return fail(cred.error);
const res=await createClaim(me,{...body,companyId:company.id,licenseNumber:cred.identifier,licenseState:state});
if(res.status!==200)return res;
const{claim}=await res.json();
await insertCredential(me,company.id,state,cred.rule.kind,cred.identifier,body.contactName);
const rivals=await all("SELECT id,username FROM claims WHERE company_id=? AND status='pending' AND user_id!=?",company.id,me.id);
if(rivals.length)await run(`INSERT INTO moderation_items(id,kind,company_id,related_id,user_id,username,data,created_at)VALUES(?,'claim_conflict',?,?,?,?,?,?)`,uid('mod'),company.id,claim.id,me.id,me.username,
JSON.stringify({claims:[claim.id,...rivals.map(r=>r.id)],note:`${rivals.length+1} people are claiming this firm.`}),now());
return ok({claim,next:'review'});
}
async function onboardingAccess(me,body){
if(!me.id)return fail('Sign in to request access.',401);
const company=await one('SELECT id,owner_id,data FROM companies WHERE id=?',body.companyId);
if(!company)return fail('Firm not found',404);
if(await membership(me,company.id))return fail('You are already on this firm\'s team.',409);
if(!company.owner_id)return ok({error:'Nobody manages this firm yet. You can claim it instead.',outcome:'claim'},409);
const role=['manager','recruiter'].includes(body.role)?body.role:'recruiter';
if(await one("SELECT id FROM org_access_requests WHERE company_id=? AND user_id=? AND status='pending'",company.id,me.id))
return fail('Your request is already waiting for the firm\'s owner.',409);
const id=uid('access');
await run('INSERT INTO org_access_requests(id,user_id,username,company_id,role,message,created_at)VALUES(?,?,?,?,?,?,?)',
id,me.id,me.username,company.id,role,clean(body.message,1000),now());
await notifyOwner(company.id,'Someone asked to join your firm',`@${me.username} asked to join as ${role}.`,`access:${id}`,me.id);
return ok({request:{id,status:'pending',role}});
}
async function onboardingListing(me,body){
if(!me.id)return fail('Sign in to submit your listing.',401);
if(body.attest!==true)return fail('Please confirm that you are authorized to list this firm.');
const name=clean(body.name,200);
const a=body.address||{};
const state=clean(a.state,2).toUpperCase();
if(!name||!clean(a.city,100)||!US_STATE_CODES.has(state))return fail('Firm name, city and state are required.');
const cred=checkCredential(state,body.credentialKind,body.licenseNumber);
if(cred.error)return fail(cred.error);
{const bad=fixLinks(body);if(bad)return fail(bad);}
const recent=await one('SELECT COUNT(*)AS n FROM companies WHERE user_id=? AND created_at>?',me.id,new Date(Date.now()-864e5).toISOString());
if(recent.n>=5)return fail('You can add up to 5 firms per day.',429);
const candidates=await all("SELECT id,data,owner_id FROM companies WHERE UPPER(json_extract(data,'$.address.state'))=? LIMIT 3000",state);
const duplicates=candidates.map(c=>({id:c.id,...parse(c.data),claimed:!!c.owner_id}))
.filter(c=>!c.mergedInto&&(normalizeFirmName(c.name)===normalizeFirmName(name)||nameScore(c.name,name)>=0.8))
.map(c=>({id:c.id,name:c.name,slug:c.slug,city:c.address?.city||'',state:c.address?.state||'',claimed:c.claimed})).slice(0,5);
if(duplicates.length&&body.confirmDistinct!==true)return ok({error:'A firm with a similar name is already listed in this state.',duplicates},409);
const id=uid('comp'),t=now();
const services=(Array.isArray(body.services)?body.services:String(body.services||'').split(','))
.map(s=>clean(s,80)).filter(Boolean).slice(0,20);
const serviceStates=[...new Set((Array.isArray(body.serviceStates)?body.serviceStates:[]).map(s=>clean(s,2).toUpperCase()))].filter(s=>US_STATE_CODES.has(s)).slice(0,60);
const employeeCount=Math.min(100000,Math.max(0,parseInt(body.employeeCount,10)||0));
const data={
name,slug:`${slugify(name)}-${id.slice(5,13)}`,
address:{street:clean(a.street,200),city:clean(a.city,100),state,zip:clean(a.zip,20)},
phone:clean(body.phone,50),website:clean(body.website,300),email:clean(body.email,200),
description:clean(body.description,4000),services,specialization:[],serviceArea:serviceStates.map(stateName),certifications:[],portfolio:[],
...(employeeCount?{employeeCount}:{}),
hiddenFromDirectory:true,listingStatus:'pending_review',
provenance:{source:'self-submitted',submittedBy:me.username,submittedAt:t},
};
const claimId=uid('claim');
const claimData={kind:'new_listing',contactName:clean(body.contactName,200)||me.username,role:clean(body.role,100),
phone:data.phone,email:data.email,licenseNumber:cred.identifier,licenseState:state,note:'Submitted a new listing'};
claimData.signals=claimSignals(data,claimData);
await ENV.DB.batch([
q('INSERT INTO companies(id,user_id,data,created_at,updated_at)VALUES(?,?,?,?,?)',id,me.id,JSON.stringify(data),t,t),
q('INSERT INTO claims(id,user_id,username,company_id,status,data,created_at)VALUES(?,?,?,?,?,?,?)',claimId,me.id,me.username,id,'pending',JSON.stringify(claimData),t),
q("INSERT OR IGNORE INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'slug',?)",data.slug,id,t),
primaryOfficeStatement(id,data,t),
...serviceStates.map(st=>q("INSERT INTO org_coverage(id,company_id,user_id,kind,state,source,created_at,updated_at)VALUES(?,?,?,'state',?,'firm-declared',?,?)",uid('cov'),id,me.id,st,t,t)),
...serviceStates.map(st=>q("INSERT OR IGNORE INTO org_service_areas(id,company_id,user_id,jurisdiction,county,source,created_at)VALUES(?,?,?,?,'','firm-member',?)",uid('area'),id,me.id,st,t)),
q(`INSERT INTO moderation_items(id,kind,company_id,related_id,user_id,username,data,created_at)VALUES(?,'new_listing',?,?,?,?,?,?)`,
uid('mod'),id,claimId,me.id,me.username,JSON.stringify({name,state,duplicates}),t),
].filter(Boolean));
await insertCredential(me,id,state,cred.rule.kind,cred.identifier,claimData.contactName);
await run('DELETE FROM onboarding_drafts WHERE user_id=?',me.id);
return ok({company:{id,name,slug:data.slug,listingStatus:data.listingStatus},claim:{id:claimId,status:'pending'}});
}
async function onboardingStatus(me){
if(!me.id)return NS();
const[claims,requests,managed,drafts]=await Promise.all([
all("SELECT c.id,c.company_id,c.status,c.reason,c.created_at,c.reviewed_at,co.data FROM claims c JOIN companies co ON co.id=c.company_id WHERE c.user_id=? ORDER BY c.created_at DESC LIMIT 50",me.id),
all('SELECT r.id,r.company_id,r.role,r.status,r.reason,r.created_at,co.data FROM org_access_requests r JOIN companies co ON co.id=r.company_id WHERE r.user_id=? ORDER BY r.created_at DESC LIMIT 50',me.id),
all(`SELECT co.id,co.data,m.role FROM company_members m JOIN companies co ON co.id=m.company_id WHERE m.user_id=? AND m.removed_at IS NULL UNION SELECT co.id,co.data,'owner' AS role FROM companies co WHERE co.owner_id=?`,me.id,me.id),
all("SELECT company_id,COUNT(*)AS n FROM job_drafts WHERE user_id=? AND status='draft' GROUP BY company_id",me.id),
]);
const draftCount=id=>drafts.find(d=>d.company_id===id)?.n||0;
const firm=(id,data)=>{const d=parse(data);return{id,name:d.name,slug:d.slug,city:d.address?.city||'',state:d.address?.state||'',listingStatus:d.listingStatus||'published'};};
const seen=new Set();
return ok({
organizations:managed.filter(m=>!seen.has(m.id)&&seen.add(m.id)).map(m=>({...firm(m.id,m.data),role:m.role,jobDrafts:draftCount(m.id)})),
claims:claims.map(c=>({id:c.id,status:c.status,reason:c.reason,createdAt:c.created_at,reviewedAt:c.reviewed_at,
kind:parse(c.data).listingStatus&&DRAFT_LISTING.has(parse(c.data).listingStatus)?'new_listing':'claim',firm:firm(c.company_id,c.data),jobDrafts:draftCount(c.company_id)})),
accessRequests:requests.map(r=>({id:r.id,status:r.status,role:r.role,reason:r.reason,createdAt:r.created_at,firm:firm(r.company_id,r.data)})),
});
}
const officeOut=o=>({id:o.id,label:o.label,street:o.street,city:o.city,state:o.state,zip:o.zip,phone:o.phone,
isPrimary:!!o.is_primary,source:o.source,updatedAt:o.updated_at});
const credentialOut=c=>({id:c.id,kind:c.kind,jurisdiction:c.jurisdiction,identifier:c.identifier,holderName:c.holder_name,
source:c.source,sourceUrl:c.source_url,status:c.status,lastCheckedAt:c.last_checked_at,note:c.note,createdAt:c.created_at});
async function orgWorkspace(me,key){
if(!me.id)return NS();
const row=await resolveCompanyRow(key);
if(!row)return fail('Firm not found',404);
const access=await orgAccess(me,row.id);
if(!access.role)return fail('You do not have access to this firm.',403);
await ensurePrimaryOffice(row);
const d=parse(row.data);
const canSeeAllDrafts=access.caps.includes('jobs');
const[offices,areas,creds,jobDrafts,members,requests,claim]=await Promise.all([
all('SELECT*FROM org_offices WHERE company_id=? ORDER BY is_primary DESC,created_at',row.id),
all('SELECT jurisdiction,county FROM org_service_areas WHERE company_id=? ORDER BY jurisdiction,county',row.id),
all('SELECT*FROM org_credentials WHERE company_id=? ORDER BY created_at DESC',row.id),
canSeeAllDrafts?all("SELECT*FROM job_drafts WHERE company_id=? AND status='draft' ORDER BY updated_at DESC",row.id)
:all("SELECT*FROM job_drafts WHERE company_id=? AND user_id=? AND status='draft' ORDER BY updated_at DESC",row.id,me.id),
access.caps.includes('access')?all(`SELECT m.user_id,m.role,m.created_at,p.username FROM company_members m LEFT JOIN profiles p ON p.user_id=m.user_id WHERE m.company_id=? AND m.removed_at IS NULL ORDER BY m.created_at`,row.id):[],
access.caps.includes('team')?all("SELECT id,username,role,message,created_at FROM org_access_requests WHERE company_id=? AND status='pending' ORDER BY created_at",row.id):[],
one('SELECT id,status,reason,created_at FROM claims WHERE company_id=? AND user_id=? ORDER BY created_at DESC LIMIT 1',row.id,me.id),
]);
return ok({
organization:{id:row.id,name:d.name,slug:d.slug,phone:d.phone||'',website:d.website||'',email:d.email||'',
description:d.description||'',services:d.services||[],address:d.address||{},listingStatus:d.listingStatus||'published',
hiddenFromDirectory:!!d.hiddenFromDirectory,provenance:d.provenance||null,ownerUsername:row.owner_username||null,managed:!!row.owner_id,
quotes:access.caps.includes('team')?(d.quotes||{enabled:false}):{enabled:!!d.quotes?.enabled},
hiringDefaults:{relocation:d.hiringDefaults?.relocation||{level:UNKNOWN}}},
access,offices:offices.map(officeOut),serviceAreas:areas,credentials:creds.map(credentialOut),
credentialRule:credentialRule(d.address?.state),
jobDrafts:jobDrafts.map(j=>({id:j.id,...parse(j.data),status:j.status,updatedAt:j.updated_at,mine:j.user_id===me.id})),
team:{members:members.map(m=>({userId:m.user_id,username:m.username,role:m.role,since:m.created_at})),accessRequests:requests},
myClaim:claim?{id:claim.id,status:claim.status,reason:claim.reason,createdAt:claim.created_at}:null,
coverage:await(async()=>{await ensureBranchColumns();return all('SELECT kind,state,county,zip,service,office_id AS officeId,radius_miles AS radiusMiles,updated_at AS updatedAt FROM org_coverage WHERE company_id=? ORDER BY kind,state,county,zip',row.id);})(),
intake:intakeView(d),
...(await activationState(row,d,access)),
staff:access.caps.includes('access')?await staffList(row.id):[],
myOfficeIds:[...((await officeScope(me,row.id))||[])],
});
}
async function orgHiringDefaults(me,companyId,body){
if(!(await canManage(me,companyId,'jobs')))return fail('You cannot manage hiring for this company.',403);
const row=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!row)return fail('Company not found',404);
let relocation;
try{relocation=pickRelocation(body?.relocation??null);}catch(e){return fail(e.message,e.status||400);}
const d=parse(row.data);
d.hiringDefaults={...(d.hiringDefaults||{}),relocation};
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),companyId);
return ok({hiringDefaults:d.hiringDefaults});
}
async function orgUpdateProfile(me,companyId,body){
const access=await orgAccess(me,companyId);
if(!access.caps.includes('profile'))return fail('You cannot edit this firm.',403);
if(access.role!=='draft_creator')return updateCompany(me,companyId,body);
const row=await one('SELECT*FROM companies WHERE id=?',companyId);
const patch=stripLocked(body);
{const bad=fixLinks(patch);if(bad)return fail(bad);}
const current=parse(row.data);
const data={...current,...patch,name:clean(body.name,200)||current.name};
if(patch.address)data.address={...current.address,...patch.address,state:current.address?.state};
const json=JSON.stringify(data);
if(json.length>120000)return fail('Listing is too large.');
const t=nextTimestamp(row.updated_at);
await ENV.DB.batch([
q('INSERT INTO company_revisions(id,company_id,user_id,data,reason,created_at)VALUES(?,?,?,?,?,?)',uid('revision'),companyId,me.id,row.data,'Draft listing update',t),
q('UPDATE companies SET data=?,updated_at=? WHERE id=?',json,t,companyId),
]);
return ok({success:true});
}
const MAX_OFFICES=25;
function officeFields(body){
const state=clean(body.state,2).toUpperCase();
const f={label:clean(body.label,80)||'Office',street:clean(body.street,200),city:clean(body.city,100),state,zip:clean(body.zip,20),phone:clean(body.phone,50)};
if(!f.city||!US_STATE_CODES.has(state))return{error:'Office city and a valid state are required.'};
return f;
}
async function syncPrimaryAddress(me,companyId,f){
const row=await one('SELECT*FROM companies WHERE id=?',companyId);
const d=parse(row.data);
d.address={...d.address,street:f.street,city:f.city,state:f.state,zip:f.zip};
if(f.phone)d.phone=f.phone;
d.officeConfirmedAt=now();
const t=nextTimestamp(row.updated_at);
await ENV.DB.batch([
q('INSERT INTO company_revisions(id,company_id,user_id,data,reason,created_at)VALUES(?,?,?,?,?,?)',uid('revision'),companyId,me.id,row.data,'Main office update',t),
q('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),t,companyId),
]);
await invalidateDirectory();
}
async function orgOffices(me,companyId,method,body,officeId=null){
if(!(await orgCan(me,companyId,'offices')))return fail('You cannot change this firm\'s offices.',403);
const t=now();
if(method==='POST'){
const f=officeFields(body);
if(f.error)return fail(f.error);
const n=(await one('SELECT COUNT(*)AS n FROM org_offices WHERE company_id=?',companyId)).n;
if(n>=MAX_OFFICES)return fail(`A firm can list up to ${MAX_OFFICES} offices.`,409);
const id=uid('office');
await run(`INSERT INTO org_offices(id,company_id,user_id,label,street,city,state,zip,phone,is_primary,source,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,'firm-member',?,?)`,id,companyId,me.id,f.label,f.street,f.city,f.state,f.zip,f.phone,n?0:1,t,t);
if(!n)await syncPrimaryAddress(me,companyId,f);
await geocodeOffice({id,...f});
await audit(me,'org.office.add','firm',companyId,`${f.label} · ${f.city}, ${f.state}`);
return ok({office:officeOut(await one('SELECT*FROM org_offices WHERE id=?',id))});
}
const office=await one('SELECT*FROM org_offices WHERE id=? AND company_id=?',officeId,companyId);
if(!office)return fail('Office not found',404);
if(method==='DELETE'){
if(office.is_primary)return fail('Choose another main office before removing this one.',409);
await run('DELETE FROM org_offices WHERE id=? AND company_id=?',officeId,companyId);
await audit(me,'org.office.remove','firm',companyId,`${office.label} · ${office.city}, ${office.state}`);
return ok({success:true});
}
const f=officeFields({...officeOut(office),...body});
if(f.error)return fail(f.error);
const makePrimary=body.isPrimary===true&&!office.is_primary;
await ENV.DB.batch([
...(makePrimary?[q('UPDATE org_offices SET is_primary=0 WHERE company_id=?',companyId)]:[]),
q('UPDATE org_offices SET label=?,street=?,city=?,state=?,zip=?,phone=?,is_primary=?,updated_at=? WHERE id=? AND company_id=?',
f.label,f.street,f.city,f.state,f.zip,f.phone,makePrimary||office.is_primary?1:0,t,officeId,companyId),
]);
if(makePrimary||office.is_primary)await syncPrimaryAddress(me,companyId,f);
await geocodeOffice({id:officeId,...f});
return ok({office:officeOut(await one('SELECT*FROM org_offices WHERE id=?',officeId))});
}
async function orgServiceAreas(me,companyId,body){
if(!(await orgCan(me,companyId,'areas')))return fail('You cannot change this firm\'s service areas.',403);
const list=Array.isArray(body.areas)?body.areas:[];
if(list.length>100)return fail('Up to 100 service areas.');
const seen=new Set(),areas=[];
for(const a of list){
const st=clean(a?.jurisdiction,2).toUpperCase(),county=clean(a?.county,80);
if(!US_STATE_CODES.has(st))return fail('Each service area needs a valid state.');
const k=`${st}|${county.toLowerCase()}`;
if(!seen.has(k)){seen.add(k);areas.push({st,county});}
}
const t=now();
await ENV.DB.batch([
q('DELETE FROM org_service_areas WHERE company_id=?',companyId),
...areas.map(a=>q("INSERT INTO org_service_areas(id,company_id,user_id,jurisdiction,county,source,created_at)VALUES(?,?,?,?,?,'firm-member',?)",uid('area'),companyId,me.id,a.st,a.county,t)),
]);
const row=await one('SELECT data FROM companies WHERE id=?',companyId);
const d=parse(row.data);
d.serviceArea=areas.map(a=>(a.county?`${a.county} County, ${a.st}`:stateName(a.st)));
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),t,companyId);
await invalidateDirectory();
return ok({serviceAreas:areas.map(a=>({jurisdiction:a.st,county:a.county}))});
}
async function orgAddCredential(me,companyId,body){
if(!(await orgCan(me,companyId,'credentials')))return fail('You cannot add credentials for this firm.',403);
const n=(await one('SELECT COUNT(*)AS n FROM org_credentials WHERE company_id=?',companyId)).n;
if(n>=30)return fail('Up to 30 credentials per firm.',409);
const res=await insertCredential(me,companyId,clean(body.jurisdiction,2).toUpperCase(),body.kind,body.identifier,body.holderName);
if(res.error)return fail(res.error);
if(res.existed)return fail('This credential is already on file.',409);
return ok({credential:credentialOut(await one('SELECT*FROM org_credentials WHERE id=?',res.id))});
}
async function adminCheckCredential(me,id,body){
if(!me.isAdmin)return NA();
const status=body.status;
if(!CREDENTIAL_STATUSES.includes(status)||status==='pending')return fail('Choose verified, rejected or expired.');
const cred=await one('SELECT*FROM org_credentials WHERE id=?',id);
if(!cred)return NF();
const t=now();
await run('UPDATE org_credentials SET status=?,last_checked_at=?,checked_by=?,note=?,updated_at=? WHERE id=?',
status,t,me.username||me.id,clean(body.note,500),t,id);
await audit(me,`credential.${status}`,'firm',cred.company_id,`${cred.jurisdiction} ${cred.identifier}`,{credentialId:id,source:cred.source});
return ok({credential:credentialOut(await one('SELECT*FROM org_credentials WHERE id=?',id))});
}
const JOB_DRAFT_FIELDS={title:200,description:20000,location:200,salaryRange:200,employmentType:40,experienceLevel:40};
function jobDraftFields(body){
const out={};
for(const[k,max]of Object.entries(JOB_DRAFT_FIELDS))if(body?.[k]!==undefined)out[k]=clean(body[k],max);
if(out.employmentType&&!JOB_VALUES.employmentType?.includes(out.employmentType))delete out.employmentType;
if(out.experienceLevel&&!JOB_VALUES.experienceLevel?.includes(out.experienceLevel))delete out.experienceLevel;
return out;
}
async function orgJobDrafts(me,companyId,body){
if(!(await orgCan(me,companyId,'job_drafts')))return fail('You cannot prepare jobs for this firm.',403);
const n=(await one("SELECT COUNT(*)AS n FROM job_drafts WHERE company_id=? AND user_id=? AND status='draft'",companyId,me.id)).n;
if(n>=20)return fail('You have 20 job drafts for this firm. Publish or delete some first.',409);
const data=jobDraftFields(body);
if(!data.title)return fail('Give the job a title.');
const id=uid('jobdraft'),t=now();
await run('INSERT INTO job_drafts(id,user_id,company_id,data,created_at,updated_at)VALUES(?,?,?,?,?,?)',id,me.id,companyId,JSON.stringify(data),t,t);
return ok({draft:{id,...data,status:'draft',updatedAt:t,mine:true}});
}
async function jobDraftAction(me,id,method,body,action=null){
if(!me.id)return NS();
const draft=await one('SELECT*FROM job_drafts WHERE id=?',id);
if(!draft||draft.status!=='draft')return fail('Draft not found',404);
const access=await orgAccess(me,draft.company_id);
const own=draft.user_id===me.id&&access.caps.includes('job_drafts');
const team=access.caps.includes('jobs');
if(!own&&!team)return fail('Not allowed',403);
if(action==='publish'){
if(!team)return fail('Your draft is saved. It can be published once your claim is approved.',403);
const res=await createJob(me,draft.company_id,{status:'active',...parse(draft.data),...jobDraftFields(body)});
if(res.status!==200)return res;
const out=await res.json();
await run("UPDATE job_drafts SET status='published',job_id=?,updated_at=? WHERE id=?",out.job.id,now(),id);
return ok({job:out.job});
}
if(method==='DELETE'){await run('DELETE FROM job_drafts WHERE id=?',id);return ok({success:true});}
const data={...parse(draft.data),...jobDraftFields(body)};
if(!data.title)return fail('Give the job a title.');
const t=now();
await run('UPDATE job_drafts SET data=?,updated_at=? WHERE id=?',JSON.stringify(data),t,id);
return ok({draft:{id,...data,status:'draft',updatedAt:t,mine:draft.user_id===me.id}});
}
async function decideAccessRequest(me,companyId,id,body){
if(!(await canManage(me,companyId,'team')))return fail('Only the firm owner can answer access requests.',403);
const req=await one("SELECT*FROM org_access_requests WHERE id=? AND company_id=? AND status='pending'",id,companyId);
if(!req)return fail('Request not found or already answered.',404);
const t=now();
if(body.decision!=='approve'){
await run("UPDATE org_access_requests SET status='declined',decided_by=?,reason=?,decided_at=? WHERE id=?",me.id,clean(body.reason,300),t,id);
await notify([req.user_id],'Your firm access request was declined',clean(body.reason,300)||undefined,'/?mode=list',`access:${id}:declined`);
return ok({success:true});
}
if(await membership({id:req.user_id},companyId)){
await run("UPDATE org_access_requests SET status='approved',decided_by=?,decided_at=? WHERE id=?",me.id,t,id);
return ok({success:true});
}
const seats=await staffSeats(companyId);
if(seats.used>=STAFF_LIMIT)return fail(`Your firm can have up to ${STAFF_LIMIT} staff. Free a seat first.`,409);
await ENV.DB.batch([
q("UPDATE org_access_requests SET status='approved',decided_by=?,decided_at=? WHERE id=?",me.id,t,id),
q(`INSERT INTO company_members(company_id,user_id,role,invited_by,created_at,removed_at)VALUES(?,?,?,?,?,NULL)ON CONFLICT(company_id,user_id)DO UPDATE SET role=excluded.role,invited_by=excluded.invited_by,created_at=excluded.created_at,removed_at=NULL`,
companyId,req.user_id,req.role,me.id,t),
q('INSERT INTO company_membership_periods(id,company_id,user_id,started_at)VALUES(?,?,?,?)',uid('period'),companyId,req.user_id,t),
]);
await audit(me,'team.access_approved','firm',companyId,req.username||req.user_id,{role:req.role});
await notify([req.user_id],'You joined a firm on Surveyor Scout',`Your request to join as ${req.role} was approved.`,`/?mode=org&firm=${encodeURIComponent(companyId)}`,`access:${id}:approved`);
return ok({success:true});
}
async function moderationList(me){
if(!me.isAdmin)return NA();
const items=await all("SELECT*FROM moderation_items WHERE status='open' ORDER BY created_at LIMIT 200");
const creds=await all("SELECT cr.*,co.data AS firm FROM org_credentials cr JOIN companies co ON co.id=cr.company_id WHERE cr.status='pending' ORDER BY cr.created_at LIMIT 200");
const ids=[...new Set(items.map(i=>i.company_id).filter(Boolean))];
const firms=new Map();
for(let i=0;i<ids.length;i+=90){
const chunk=ids.slice(i,i+90);
for(const c of await all(`SELECT id,data,owner_username FROM companies WHERE id IN(${chunk.map(()=>'?').join(',')})`,...chunk))firms.set(c.id,{...parse(c.data),ownerUsername:c.owner_username});
}
return ok({
items:items.map(i=>{
const f=firms.get(i.company_id)||{};
return{id:i.id,kind:i.kind,companyId:i.company_id,relatedId:i.related_id,username:i.username,createdAt:i.created_at,...parse(i.data),
firm:{name:f.name||'Removed firm',slug:f.slug,city:f.address?.city||'',state:f.address?.state||'',listingStatus:f.listingStatus||'published',phone:f.phone||'',website:f.website||'',provenance:f.provenance||null}};
}),
credentials:creds.map(c=>({...credentialOut(c),companyId:c.company_id,firmName:parse(c.firm).name})),
});
}
async function moderationDecide(me,id,body){
if(!me.isAdmin)return NA();
const item=await one("SELECT*FROM moderation_items WHERE id=? AND status='open'",id);
if(!item)return fail('This item was already handled.',404);
const decision=body.decision,reason=clean(body.reason,500),t=now();
const close=status=>run('UPDATE moderation_items SET status=?,reason=?,resolved_by=?,resolved_at=? WHERE id=?',status,reason,me.username||me.id,t,id);
if(item.kind==='claim_conflict'){
if(decision!=='dismiss')return fail('Decide competing claims in the claims queue, then dismiss this item.');
await close('dismissed');
return ok({success:true});
}
if(item.kind!=='new_listing')return fail('Unknown item');
const row=await one('SELECT*FROM companies WHERE id=?',item.company_id);
if(!row){await close('dismissed');return ok({success:true});}
const d=parse(row.data);
const claim=item.related_id?await one("SELECT*FROM claims WHERE id=? AND status='pending'",item.related_id):null;
if(decision==='approve'){
delete d.hiddenFromDirectory;
d.listingStatus='published';
d.provenance={...(d.provenance||{}),reviewedBy:me.username||me.id,reviewedAt:t};
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),nextTimestamp(row.updated_at),row.id);
if(claim){const r=await decideClaim(me,claim.id,{decision:'approve'});if(r.status!==200)return r;}
await invalidateDirectory();
await close('approved');
await audit(me,'listing.approve','firm',row.id,d.name);
return ok({success:true});
}
if(decision==='reject'){
d.listingStatus='rejected';
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),nextTimestamp(row.updated_at),row.id);
if(claim)await decideClaim(me,claim.id,{decision:'reject',reason:reason||'The listing could not be confirmed.'});
await close('rejected');
await audit(me,'listing.reject','firm',row.id,d.name,{reason});
return ok({success:true});
}
if(decision==='merge'){
const target=await one('SELECT*FROM companies WHERE id=?',clean(body.targetId,100));
if(!target||target.id===row.id)return fail('Choose the existing firm to merge into.');
d.listingStatus='merged';d.mergedInto=target.id;d.hiddenFromDirectory=true;
const statements=[
q('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),nextTimestamp(row.updated_at),row.id),
q("INSERT INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'merged',?)ON CONFLICT(alias)DO UPDATE SET company_id=excluded.company_id,kind='merged'",row.id,target.id,t),
...(d.slug?[q("INSERT INTO org_aliases(alias,company_id,kind,created_at)VALUES(?,?,'merged',?)ON CONFLICT(alias)DO UPDATE SET company_id=excluded.company_id,kind='merged'",d.slug,target.id,t)]:[]),
q('UPDATE org_credentials SET company_id=? WHERE company_id=? AND NOT EXISTS(SELECT 1 FROM org_credentials x WHERE x.company_id=? AND x.jurisdiction=org_credentials.jurisdiction AND x.identifier=org_credentials.identifier)',target.id,row.id,target.id),
q("UPDATE job_drafts SET company_id=? WHERE company_id=? AND status='draft'",target.id,row.id),
];
if(claim){
statements.push(target.owner_id
?q("UPDATE claims SET status='rejected',reason='Merged into an existing managed firm; request access from its team.',reviewed_at=? WHERE id=?",t,claim.id)
:q('UPDATE claims SET company_id=? WHERE id=?',target.id,claim.id));
}
await ENV.DB.batch(statements);
await invalidateDirectory();
await close('merged');
await audit(me,'listing.merge','firm',target.id,`${d.name} → ${parse(target.data).name}`,{from:row.id});
if(claim)await notify([claim.user_id],'Your listing matched an existing firm',target.owner_id?'That firm is already managed: request access from its team.':'Your claim now points at the existing listing and is waiting for review.','/?mode=list',`merge:${id}`);
return ok({success:true});
}
return fail('Unknown decision');
}
async function jobsBoardStatus(){
const[active,ready,approved,last]=await Promise.all([
one("SELECT COUNT(*)AS n FROM jobs WHERE json_extract(data,'$.status')='active' AND(json_extract(data,'$.expiresAt')IS NULL OR json_extract(data,'$.expiresAt')='' OR json_extract(data,'$.expiresAt')>?)",now()),
one(`SELECT COUNT(*)AS n FROM feed_items fi JOIN import_batches b ON b.id=fi.batch_id LEFT JOIN job_reviews r ON r.item_id=fi.id WHERE fi.decision IN('ready','review')AND b.undone_at IS NULL AND COALESCE(r.state,'pending')IN('pending','held')`),
one("SELECT id FROM import_batches WHERE status IN('imported','auto')AND undone_at IS NULL LIMIT 1"),
one('SELECT created_at FROM import_batches ORDER BY created_at DESC LIMIT 1'),
]);
return ok({activeJobs:active?.n||0,awaitingReview:ready?.n||0,importsApproved:!!approved,lastImportAt:last?.created_at||null});
}
async function orgRoute(me,m,path,url,body,at,getP){
if(at('/api/jobs/status')&&m==='GET')return jobsBoardStatus();
if(at('/api/org/search')&&m==='GET')return orgSearch(me,url);
if(at('/api/onboarding/draft'))return['GET','PUT','DELETE'].includes(m)?onboardingDraft(me,m,body):null;
if(at('/api/onboarding/status')&&m==='GET')return onboardingStatus(me);
if(at('/api/onboarding/claim')&&m==='POST')return onboardingClaim(me,body);
if(at('/api/onboarding/access')&&m==='POST')return onboardingAccess(me,body);
if(at('/api/onboarding/listing')&&m==='POST')return onboardingListing(me,body);
if(at('/api/org/:id')&&m==='GET'){await ensureOrgMigration();return orgWorkspace(me,getP().id);}
if(at('/api/org/:id/profile')&&m==='PATCH')return orgUpdateProfile(me,getP().id,body);
if(at('/api/org/:id/offices')&&m==='POST')return orgOffices(me,getP().id,m,body);
if(at('/api/org/:id/offices/:officeId')&&(m==='PATCH'||m==='DELETE'))return orgOffices(me,getP().id,m,body,getP().officeId);
if(at('/api/org/:id/service-areas')&&m==='PUT')return orgServiceAreas(me,getP().id,body);
if(at('/api/org/:id/hiring-defaults')&&m==='PUT')return orgHiringDefaults(me,getP().id,body);
if(at('/api/org/:id/credentials')&&m==='POST')return orgAddCredential(me,getP().id,body);
if(at('/api/org/:id/job-drafts')&&m==='POST')return orgJobDrafts(me,getP().id,body);
if(at('/api/org/:id/access-requests/:reqId')&&m==='POST')return decideAccessRequest(me,getP().id,getP().reqId,body);
if(at('/api/job-drafts/:id'))return m==='PATCH'||m==='DELETE'?jobDraftAction(me,getP().id,m,body):null;
if(at('/api/job-drafts/:id/publish')&&m==='POST')return jobDraftAction(me,getP().id,m,body,'publish');
if(at('/api/credential-rules/:state')&&m==='GET')return ok({rule:credentialRule(clean(getP().state,2))});
if(at('/api/moderation')&&m==='GET')return moderationList(me);
if(at('/api/moderation/:id')&&m==='POST')return moderationDecide(me,getP().id,body);
if(at('/api/admin/credentials/:id')&&m==='POST')return adminCheckCredential(me,getP().id,body);
if(at('/api/admin/org-migration')){
if(!me.isAdmin)return NA();
if(m==='POST'){orgMigrated=true;return ok(await runOrgMigration(me));}
if(m==='GET')return ok({counts:await orgCounts(),runs:(await all('SELECT ran_at,counts FROM org_migrations ORDER BY ran_at DESC LIMIT 10')).map(r=>({ranAt:r.ran_at,...parse(r.counts)}))});
}
return undefined;
}
