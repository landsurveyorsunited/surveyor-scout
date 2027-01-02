const STUDIO_KINDS=['recruiter','vendor'];
const PROGRAM_DEFAULTS={recruiter:{liveJobs:5,firstMessagesPerWeek:25,proLiveJobs:50,proMessagesPerWeek:200,priceCents:0},
vendor:{products:25,proProducts:500,sponsoredSlots:3,priceCents:0,featuredPriceCents:0}};
const PARTNER_PLANS={recruiter:['beta','pro'],vendor:['beta','pro','featured']};
let studioTablesFor=null;
async function ensureStudioTables(){
if(studioTablesFor===ENV.DB)return;
for(const sql of[
`CREATE TABLE IF NOT EXISTS partner_orgs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE,company_id TEXT,owner_id TEXT NOT NULL,owner_username TEXT,application_id TEXT,status TEXT NOT NULL DEFAULT 'active',plan TEXT NOT NULL DEFAULT 'beta',plan_status TEXT,stripe_customer TEXT,stripe_subscription TEXT,plan_period_end TEXT,data TEXT NOT NULL DEFAULT '{}',created_at TEXT,updated_at TEXT)`,
'CREATE INDEX IF NOT EXISTS partner_orgs_owner ON partner_orgs(owner_id)',
'CREATE INDEX IF NOT EXISTS partner_orgs_company ON partner_orgs(company_id)',
"CREATE TABLE IF NOT EXISTS partner_members(org_id TEXT NOT NULL,user_id TEXT NOT NULL,username TEXT,role TEXT NOT NULL DEFAULT 'member',created_at TEXT,removed_at TEXT,PRIMARY KEY(org_id,user_id))",
"CREATE TABLE IF NOT EXISTS partner_programs(kind TEXT PRIMARY KEY,open INTEGER NOT NULL DEFAULT 0,opened_at TEXT,notified_at TEXT,settings TEXT NOT NULL DEFAULT '{}',updated_at TEXT)",
'CREATE TABLE IF NOT EXISTS talent_matches(job_id TEXT NOT NULL,user_id TEXT NOT NULL,score INTEGER NOT NULL,band TEXT NOT NULL,reasons TEXT NOT NULL,gaps TEXT NOT NULL,version TEXT NOT NULL,computed_at TEXT,PRIMARY KEY(job_id,user_id))',
`CREATE TABLE IF NOT EXISTS talent_pipeline(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,job_id TEXT NOT NULL,user_id TEXT NOT NULL,stage TEXT NOT NULL,hidden INTEGER NOT NULL DEFAULT 0,shortlisted INTEGER NOT NULL DEFAULT 0,note TEXT,invite_text TEXT,invited_by TEXT,invited_at TEXT,response TEXT,responded_at TEXT,interview_at TEXT,created_by TEXT,created_at TEXT,updated_at TEXT,UNIQUE(org_id,job_id,user_id))`,
'CREATE INDEX IF NOT EXISTS talent_pipeline_user ON talent_pipeline(user_id,invited_at)',
'CREATE TABLE IF NOT EXISTS partner_outreach(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,user_id TEXT NOT NULL,sender_id TEXT NOT NULL,kind TEXT NOT NULL,created_at TEXT)',
'CREATE INDEX IF NOT EXISTS partner_outreach_org ON partner_outreach(org_id,created_at)',
'CREATE TABLE IF NOT EXISTS partner_blocks(user_id TEXT NOT NULL,org_id TEXT NOT NULL,created_at TEXT,PRIMARY KEY(user_id,org_id))',
'CREATE TABLE IF NOT EXISTS recruiter_clients(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,name TEXT NOT NULL,company_id TEXT,confidential INTEGER NOT NULL DEFAULT 0,notes TEXT,created_at TEXT,updated_at TEXT)',
"CREATE TABLE IF NOT EXISTS partner_saved_searches(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,user_id TEXT NOT NULL,name TEXT,query TEXT NOT NULL,seen TEXT NOT NULL DEFAULT '[]',last_run_at TEXT,created_at TEXT)",
'CREATE TABLE IF NOT EXISTS partner_reviews(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,user_id TEXT NOT NULL,username TEXT,rating INTEGER NOT NULL,text TEXT,created_at TEXT,UNIQUE(org_id,user_id))',
])await run(sql);
const cols=(await all('PRAGMA table_info(partner_applications)')).map(c=>c.name);
for(const c of['notified_at','org_id'])if(!cols.includes(c)){try{await run(`ALTER TABLE partner_applications ADD COLUMN ${c} TEXT`);}catch{}}
studioTablesFor=ENV.DB;
await ensureVendorTables();
for(const r of await all(`SELECT*FROM recruiter_applications r WHERE r.status='approved' AND r.company_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM partner_orgs o WHERE o.company_id=r.company_id)LIMIT 100`).catch(()=>[])){
const c=await one('SELECT data FROM companies WHERE id=?',r.company_id);
if(!c)continue;
const d=parse(r.data),cd=parse(c.data);
await insertPartnerOrg({kind:'recruiter',name:cd.name||d.agencyName||'Agency',companyId:r.company_id,ownerId:r.user_id,ownerUsername:r.username,applicationId:`legacy:${r.id}`,
data:{website:d.website||cd.website||'',email:d.email||'',phone:d.phone||'',city:d.city||'',state:d.state||'',linkedin:d.linkedin||'',about:d.specialty||'',regions:d.state?[d.state]:[]}});
}
}
async function insertPartnerOrg({kind,name,companyId=null,ownerId,ownerUsername=null,applicationId=null,data={}}){
const id=uid(kind==='recruiter'?'rorg':'vorg'),t=now(),base=slugify(name).slice(0,50)||'partner';
let slug=base;
for(let i=2;await one('SELECT 1 AS y FROM partner_orgs WHERE slug=?',slug);i++)slug=i>20?`${base}-${id.slice(5,11)}`:`${base}-${i}`;
await run(`INSERT INTO partner_orgs(id,kind,name,slug,company_id,owner_id,owner_username,application_id,data,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,?)`,
id,kind,clean(name,120),slug,companyId,ownerId,ownerUsername,applicationId,JSON.stringify(data),t,t);
if(kind==='vendor')await run("INSERT OR REPLACE INTO partner_members(org_id,user_id,username,role,created_at)VALUES(?,?,?,'owner',?)",id,ownerId,ownerUsername,t);
return id;
}
const listFrom=v=>(Array.isArray(v)?v:String(v||'').split(/[,;\n]/)).map(x=>clean(x,80)).filter(Boolean).slice(0,30);
async function createPartnerOrgFromApplication(me,row){
await ensureStudioTables();
if(!row.user_id)return{error:'This applicant was not signed in when they applied, so there is no account to attach a studio to. Ask them to apply again while signed in.'};
const ex=await one('SELECT*FROM partner_orgs WHERE kind=? AND owner_id=? ORDER BY created_at LIMIT 1',row.kind,row.user_id);
if(ex){
await run("UPDATE partner_orgs SET status='active' WHERE id=?",ex.id);
await run('UPDATE partner_applications SET org_id=? WHERE id=?',ex.id,row.id);
return{orgId:ex.id,created:false};
}
const det=parse(row.details),name=clean(row.company,120)||clean(row.name,120)||'Partner';
const base={website:clean(row.website,300),email:row.email,phone:clean(row.phone,40),state:clean(row.state,2).toUpperCase(),city:'',about:clean(det.about,2000)};
let orgId;
if(row.kind==='recruiter'){
const companyId=`agency-${(await sha(row.user_id)).slice(0,16)}`,t=now();
if(!(await one('SELECT id FROM companies WHERE id=?',companyId))){
const agency={name,slug:`${slugify(name)}-${companyId.slice(7,13)}`,employerType:'recruiter',hiddenFromDirectory:true,tagline:'Surveying recruiter',
address:{street:'',city:'',state:base.state,zip:''},website:base.website,email:base.email,phone:base.phone,services:[],specialization:[],allowImportedJobs:'no'};
await run('INSERT INTO companies(id,user_id,data,owner_id,owner_username,created_at,updated_at)VALUES(?,?,?,?,?,?,?)',companyId,row.user_id,JSON.stringify(agency),row.user_id,row.username,t,t);
await invalidateDirectory();
}
await ENV.DB.batch([
q("INSERT INTO company_members(company_id,user_id,role,created_at)VALUES(?,?,'owner',?)ON CONFLICT(company_id,user_id)DO UPDATE SET role='owner',removed_at=NULL",companyId,row.user_id,t),
q('INSERT OR IGNORE INTO company_membership_periods(id,company_id,user_id,started_at)VALUES(?,?,?,?)',`studio:${companyId}:${row.user_id}`,companyId,row.user_id,t)]);
orgId=(await one('SELECT id FROM partner_orgs WHERE company_id=?',companyId))?.id||await insertPartnerOrg({kind:'recruiter',name,companyId,ownerId:row.user_id,ownerUsername:row.username,
applicationId:row.id,data:{...base,linkedin:clean(det.linkedin,300),specialties:listFrom(det.specialties),regions:listFrom(det.regions),recruiterType:clean(det.recruiterType,80)}});
}else orgId=await insertPartnerOrg({kind:'vendor',name,ownerId:row.user_id,ownerUsername:row.username,applicationId:row.id,
data:{...base,vendorType:clean(det.vendorType,80),categories:listFrom(det.categories),brands:listFrom(det.brands),shipsTo:clean(det.shipsTo,300)}});
await run('UPDATE partner_applications SET org_id=? WHERE id=?',orgId,row.id);
const open=(await programState(row.kind)).open,label=row.kind==='recruiter'?'Recruiter Studio':'Vendor Studio';
const text=open?`You're approved. Your ${label} is ready: ${PUBLIC_BASE}/?mode=studio-${row.kind}`:`You're approved. Your ${label} opens when the program launches; we'll let you know.`;
const title=open?`Your ${label} is ready`:`You're approved for the ${row.kind} program`;
await notify([row.user_id],title,text,`/studio/${row.kind}`,`partner-ok:${orgId}`);
await sendPartnerEmail(row.email,title,text,`partner-ok:${orgId}`);
await audit(me,'partner.studio_created','partner_org',orgId,name,{kind:row.kind});
return{orgId,created:true};
}
async function sendPartnerEmail(to,subject,text,idem){
try{
const k=await apiKeys();
if(!k.resendKey||!k.emailFrom||!PARTNER_EMAIL.test(String(to||'')))return false;
return(await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${k.resendKey}`,'Content-Type':'application/json',...(idem?{'Idempotency-Key':idem}:{})},
body:JSON.stringify({from:k.emailFrom,to:[to],subject:String(subject).slice(0,200),text})})).ok;
}catch{return false;}
}
async function programState(kind){
await ensureStudioTables();
const r=await one('SELECT*FROM partner_programs WHERE kind=?',kind);
return{kind,open:!!r?.open,openedAt:r?.opened_at||null,notifiedAt:r?.notified_at||null,settings:{...PROGRAM_DEFAULTS[kind],...parse(r?.settings)}};
}
const P_FIELDS=['logoUrl','about','website','email','phone','city','state','regions','specialties','linkedin','recruiterType','vendorType','categories','brands','shipsTo','locations','badges','booths'];
function partnerOrgOut(r,role=null){
const d=parse(r.data),out={id:r.id,kind:r.kind,name:r.name,slug:r.slug,status:r.status,plan:r.plan,planStatus:r.plan_status||null,planPeriodEnd:r.plan_period_end||null,
companyId:r.company_id||null,ownerId:r.owner_id,role,createdAt:r.created_at};
for(const k of P_FIELDS)out[k]=d[k]??(['regions','specialties','categories','brands','locations','booths'].includes(k)?[]:k==='badges'?{}:'');
return out;
}
function partnerLimits(org,prog){
const s=prog.settings,paid=org.plan!=='beta'&&['active','trialing','past_due','granted'].includes(org.plan_status||'granted');
return org.kind==='recruiter'?{liveJobs:paid?s.proLiveJobs:s.liveJobs,firstMessagesPerWeek:paid?s.proMessagesPerWeek:s.firstMessagesPerWeek,paid}
:{products:paid?s.proProducts:s.products,sponsoredSlots:org.plan==='featured'&&paid?s.sponsoredSlots:0,paid};
}
async function myPartnerOrgs(me){
if(!me.id)return[];
await ensureStudioTables();
return(await all(`SELECT o.*FROM partner_orgs o WHERE o.status='active' AND(o.owner_id=?1 OR EXISTS(SELECT 1 FROM partner_members m WHERE m.org_id=o.id AND m.user_id=?1 AND m.removed_at IS NULL)OR(o.company_id IS NOT NULL AND EXISTS(SELECT 1 FROM company_members cm WHERE cm.company_id=o.company_id AND cm.user_id=?1 AND cm.removed_at IS NULL)))ORDER BY o.created_at`,me.id))
.map(r=>partnerOrgOut(r,r.owner_id===me.id?'owner':'member'));
}
async function partnerAccess(me,orgId){
if(!me.id||!orgId)return null;
await ensureStudioTables();
const org=await one('SELECT*FROM partner_orgs WHERE id=?',orgId);
if(!org)return null;
const prog=await programState(org.kind);
if(me.isAdmin)return{org,role:org.owner_id===me.id?'owner':'admin',prog};
if(org.status!=='active')return null;
let role=org.owner_id===me.id?'owner':null;
if(!role&&org.kind==='recruiter'&&org.company_id){const m=await membership(me,org.company_id);if(m&&ROLE_CAPABILITIES[m.role]?.includes('jobs'))role=m.role==='owner'?'owner':'member';}
if(!role&&org.kind==='vendor')role=(await one('SELECT role FROM partner_members WHERE org_id=? AND user_id=? AND removed_at IS NULL',orgId,me.id))?.role||null;
return role?{org,role,prog,closed:!prog.open}:null;
}
async function studioGate(me,orgId,kind){
if(!me.id)return{res:fail('Sign in required',401)};
const a=await partnerAccess(me,orgId);
if(!a||(kind&&a.org.kind!==kind))return{res:fail('Studio not found or not yours.',404)};
if(a.closed)return{res:fail(`The ${a.org.kind} program has not launched yet. Your studio opens at launch.`,403)};
return a;
}
async function studioOverview(me,orgId){
const a=await studioGate(me,orgId);if(a.res)return a.res;
const limits=partnerLimits(a.org,a.prog),s=a.prog.settings,k=await apiKeys();
return ok({org:partnerOrgOut(a.org,a.role),program:{open:a.prog.open,settings:s},limits,
home:a.org.kind==='recruiter'?await recruiterHome(a.org,limits):await vendorHome(a.org,limits),
billing:{enabled:!!k.stripeKey&&s.priceCents>0,priceCents:s.priceCents,featuredPriceCents:s.featuredPriceCents||0,hasCustomer:!!a.org.stripe_customer}});
}
async function updatePartnerProfile(me,orgId,b){
const a=await studioGate(me,orgId);if(a.res)return a.res;
if(!['owner','admin'].includes(a.role))return fail('Only the owner can edit the profile.',403);
const d=parse(a.org.data);
for(const k of['about','website','email','phone','city','state','logoUrl','linkedin','recruiterType','vendorType','shipsTo'])if(b[k]!==undefined)d[k]=clean(b[k],k==='about'?2000:300);
d.state=String(d.state||'').slice(0,2).toUpperCase();
if(d.website&&!/^https?:\/\//i.test(d.website))d.website=`https://${d.website}`;
if(d.logoUrl&&!/^(https?:\/\/|\/)/i.test(d.logoUrl))return fail('The logo must be a web address.');
for(const k of['regions','specialties','categories','brands'])if(b[k]!==undefined)d[k]=listFrom(b[k]);
if(a.org.kind==='vendor'&&b.locations!==undefined)d.locations=await vendorLocations(b.locations);
if(a.org.kind==='vendor'&&b.booths!==undefined)d.booths=(Array.isArray(b.booths)?b.booths:[]).slice(0,20).map(x=>({eventId:clean(x?.eventId,120),booth:clean(x?.booth,40),note:clean(x?.note,200)})).filter(x=>x.eventId);
const name=b.name!==undefined?clean(b.name,120):a.org.name;
if(name.length<2)return fail('Enter a name.');
await run('UPDATE partner_orgs SET name=?,data=?,updated_at=? WHERE id=?',name,JSON.stringify(d),now(),orgId);
const c=a.org.company_id&&await one('SELECT data FROM companies WHERE id=?',a.org.company_id);
if(c)await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify({...parse(c.data),name,website:d.website,phone:d.phone,logoUrl:d.logoUrl}),now(),a.org.company_id);
return ok({org:partnerOrgOut({...a.org,name,data:JSON.stringify(d)},a.role)});
}
async function vendorTeam(me,orgId,m,body,userId){
const a=await studioGate(me,orgId,'vendor');if(a.res)return a.res;
if(m==='GET')return ok({limit:3,members:(await all('SELECT user_id,username,role,created_at FROM partner_members WHERE org_id=? AND removed_at IS NULL ORDER BY created_at',orgId))
.map(r=>({userId:r.user_id,username:r.username,role:r.role,since:r.created_at}))});
if(!['owner','admin'].includes(a.role))return fail('Only the owner can change the team.',403);
if(m==='DELETE'){
if(userId===a.org.owner_id)return fail('The owner cannot be removed.',409);
return(await run('UPDATE partner_members SET removed_at=? WHERE org_id=? AND user_id=? AND removed_at IS NULL',now(),orgId,userId)).meta?.changes?ok({success:true}):fail('Not found',404);
}
const p=await one('SELECT user_id,username FROM profiles WHERE lower(username)=lower(?)',clean(body.username,60).replace(/^@/,''));
if(!p)return fail('No member has that username. They need a Surveyor Scout profile first.',404);
if((await one("SELECT COUNT(*)AS n FROM partner_members WHERE org_id=? AND removed_at IS NULL AND role!='owner'",orgId)).n>=3)return fail('Up to 3 teammates besides the owner.',409);
await run(`INSERT INTO partner_members(org_id,user_id,username,role,created_at)VALUES(?,?,?,'member',?)ON CONFLICT(org_id,user_id)DO UPDATE SET removed_at=NULL`,orgId,p.user_id,p.username,now());
await notify([p.user_id],`You were added to ${a.org.name}`,'Open the Vendor Studio to help with products and inquiries.','/studio/vendor',`vteam:${orgId}:${p.user_id}`);
return ok({success:true});
}
const ownerGate=async(me,orgId)=>{const a=await studioGate(me,orgId);return a.res?a:['owner','admin'].includes(a.role)?a:{res:fail('Only the owner can change the plan.',403)};};
async function partnerCheckout(me,orgId,body){
const a=await ownerGate(me,orgId);if(a.res)return a.res;
const plan=body.plan!=='beta'&&PARTNER_PLANS[a.org.kind].includes(body.plan)?body.plan:null;
if(!plan)return fail('Choose a plan.');
const cents=plan==='featured'?a.prog.settings.featuredPriceCents:a.prog.settings.priceCents;
if(!(await apiKeys()).stripeKey||!(cents>0))return fail('Paid plans are not available yet. The free beta stays on.',503);
const back=`${PUBLIC_BASE}/?mode=studio-${a.org.kind}&org=${encodeURIComponent(orgId)}&tab=plan`,meta={partnerOrgId:orgId,plan,userId:me.id};
try{
const s=await stripeApi('POST','checkout/sessions',{mode:'subscription',client_reference_id:orgId,success_url:`${back}&checkout={CHECKOUT_SESSION_ID}`,cancel_url:back,
line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:cents,recurring:{interval:'month'},product_data:{name:`Surveyor Scout ${a.org.kind} ${plan}: ${a.org.name.slice(0,60)}`}}}],
metadata:meta,subscription_data:{metadata:meta},allow_promotion_codes:'true',...(a.org.stripe_customer?{customer:a.org.stripe_customer}:{})});
return ok({url:s.url});
}catch(e){return fail(e.message||'Could not start checkout.',502);}
}
async function partnerBillingPortal(me,orgId){
const a=await ownerGate(me,orgId);if(a.res)return a.res;
if(!a.org.stripe_customer)return fail('No billing account yet.',404);
try{return ok({url:(await stripeApi('POST','billing_portal/sessions',{customer:a.org.stripe_customer,return_url:`${PUBLIC_BASE}/?mode=studio-${a.org.kind}&tab=plan`})).url});}
catch(e){return fail(e.message||'Could not open billing.',502);}
}
async function routeSubscription(sub,meta){
const m={...(sub?.metadata||{}),...(meta||{})};
if(!m.partnerOrgId)return applySubscription(sub,meta);
await ensureStudioTables();
const org=await one('SELECT*FROM partner_orgs WHERE id=?',m.partnerOrgId);
if(!org)return null;
const plan=['active','trialing','past_due'].includes(sub.status)&&PARTNER_PLANS[org.kind].includes(m.plan)?m.plan:'beta';
await run('UPDATE partner_orgs SET plan=?,plan_status=?,stripe_customer=COALESCE(?,stripe_customer),stripe_subscription=?,plan_period_end=?,updated_at=? WHERE id=?',
plan,sub.status||null,typeof sub.customer==='string'?sub.customer:sub.customer?.id||null,sub.id||null,
sub.current_period_end?new Date(sub.current_period_end*1000).toISOString():null,now(),org.id);
return{plan,status:sub.status};
}
async function adminPrograms(me){
if(!me.isAdmin)return NA();
const programs={};
for(const kind of STUDIO_KINDS){
const w=await one("SELECT COUNT(*)AS n,SUM(CASE WHEN notified_at IS NULL THEN 1 ELSE 0 END)AS p FROM partner_applications WHERE kind=? AND type='waitlist'",kind);
programs[kind]={...(await programState(kind)),waitlist:w?.n||0,waitlistPending:w?.p||0};
}
return ok({programs,stripe:!!(await apiKeys()).stripeKey,email:!!(await apiKeys()).resendKey});
}
async function adminSetProgram(me,kind,body){
if(!me.isAdmin)return NA();
if(!STUDIO_KINDS.includes(kind))return NF();
const cur=await programState(kind),settings={...cur.settings};
for(const k of Object.keys(PROGRAM_DEFAULTS[kind]))if(body.settings?.[k]!==undefined){
const n=Math.round(Number(body.settings[k]));
if(!(n>=0&&n<=1e7))return fail(`Invalid ${k}.`);
settings[k]=n;
}
const open=body.open===undefined?cur.open:body.open===true,t=now();
await run(`INSERT INTO partner_programs(kind,open,opened_at,settings,updated_at)VALUES(?,?,?,?,?)ON CONFLICT(kind)DO UPDATE SET open=excluded.open,opened_at=COALESCE(excluded.opened_at,partner_programs.opened_at),settings=excluded.settings,updated_at=excluded.updated_at`,kind,open?1:0,open&&!cur.open?t:null,JSON.stringify(settings),t);
if(open&&!cur.open)for(const o of await all("SELECT id,owner_id FROM partner_orgs WHERE kind=? AND status='active'",kind))
await notify([o.owner_id],`Your ${kind==='recruiter'?'Recruiter':'Vendor'} Studio is open`,'The program has launched. Open your studio to get started.',`/studio/${kind}`,`studio-open:${o.id}`);
await audit(me,'partner.program','partner_program',kind,open?'open':'closed',{settings});
return adminPrograms(me);
}
async function adminNotifyWaitlist(me,kind){
if(!me.isAdmin)return NA();
if(!STUDIO_KINDS.includes(kind))return NF();
if(!(await programState(kind)).open)return fail('Open the program first.',409);
const k=await apiKeys();
if(!k.resendKey||!k.emailFrom)return fail('Save the Resend key and sender email in Admin → API keys first.',409);
let sent=0,failed=0;
const label=kind==='recruiter'?'Recruiters':'Vendors';
for(const r of await all("SELECT*FROM partner_applications WHERE kind=? AND type='waitlist' AND notified_at IS NULL ORDER BY created_at LIMIT 50",kind)){
if(await sendPartnerEmail(r.email,`${label} on Surveyor Scout: applications are open`,`You asked us to tell you when the ${kind} program opened. It's open now.\n\nApply here: ${PUBLIC_BASE}/?mode=join-${kind}s\n\nYou're receiving this because you joined the waiting list.`,`waitlist:${r.id}`)){
sent++;
await run('UPDATE partner_applications SET notified_at=? WHERE id=?',now(),r.id);
if(r.user_id)await notify([r.user_id],`${label}: applications are open`,'Apply now from the program page.',`/join/${kind}s`,`waitlist:${r.id}`);
}else failed++;
}
const remaining=(await one("SELECT COUNT(*)AS n FROM partner_applications WHERE kind=? AND type='waitlist' AND notified_at IS NULL",kind)).n;
if(!remaining)await run('UPDATE partner_programs SET notified_at=? WHERE kind=?',now(),kind);
await audit(me,'partner.waitlist_notify','partner_program',kind,`${sent} sent`,{failed,remaining});
return ok({sent,failed,remaining});
}
async function adminPartnerOrgs(me,url){
if(!me.isAdmin)return NA();
await ensureStudioTables();
const kind=STUDIO_KINDS.includes(url.searchParams.get('kind'))?url.searchParams.get('kind'):null;
return ok({orgs:(await all(`SELECT*FROM partner_orgs ${kind?'WHERE kind = ?':''} ORDER BY created_at DESC LIMIT 500`,...(kind?[kind]:[]))).map(r=>({...partnerOrgOut(r),ownerUsername:r.owner_username}))});
}
async function adminUpdatePartnerOrg(me,orgId,b){
if(!me.isAdmin)return NA();
await ensureStudioTables();
const org=await one('SELECT*FROM partner_orgs WHERE id=?',orgId);
if(!org)return NF();
const status=['active','suspended'].includes(b.status)?b.status:org.status,plan=PARTNER_PLANS[org.kind].includes(b.plan)?b.plan:org.plan;
const planStatus=plan!==org.plan?(plan==='beta'?null:'granted'):org.plan_status,d=parse(org.data);
if(b.badges&&typeof b.badges==='object')d.badges={...d.badges,...(b.badges.verified!==undefined?{verified:!!b.badges.verified}:{}),
...(b.badges.authorizedDealer!==undefined?{authorizedDealer:listFrom(b.badges.authorizedDealer)}:{})};
await run('UPDATE partner_orgs SET status=?,plan=?,plan_status=?,data=?,updated_at=? WHERE id=?',status,plan,planStatus,JSON.stringify(d),now(),orgId);
if(status==='suspended'&&org.status!=='suspended'&&org.kind==='vendor')await vendorSuspended(orgId);
await audit(me,'partner.org_update','partner_org',orgId,org.name,{status,plan});
return ok({org:partnerOrgOut({...org,status,plan,plan_status:planStatus,data:JSON.stringify(d)})});
}
const path0=url=>url.pathname.replace(/\/+$/,'');
async function studioRoute(me,m,url,body,at,getP){
if(!/^\/api\/(studio|admin\/partner-|partner-programs|me\/talent|me\/partner|vendors|recruiters)/.test(path0(url)))return undefined;
if(at('/api/partner-programs')&&m==='GET')return ok({recruiter:(await programState('recruiter')).open,vendor:(await programState('vendor')).open});
if(at('/api/studio/mine')&&m==='GET'){
if(!me.id)return NS();
return ok({orgs:await myPartnerOrgs(me),programs:{recruiter:(await programState('recruiter')).open,vendor:(await programState('vendor')).open},isAdmin:!!me.isAdmin});
}
if(at('/api/admin/partner-programs')&&m==='GET')return adminPrograms(me);
if(at('/api/admin/partner-programs/:kind')&&m==='PUT')return adminSetProgram(me,getP().kind,body);
if(at('/api/admin/partner-programs/:kind/notify')&&m==='POST')return adminNotifyWaitlist(me,getP().kind);
if(at('/api/admin/partner-orgs')&&m==='GET')return adminPartnerOrgs(me,url);
if(at('/api/admin/partner-orgs/:id')&&m==='POST')return adminUpdatePartnerOrg(me,getP().id,body);
if(at('/api/studio/:org')&&m==='GET')return studioOverview(me,getP().org);
if(at('/api/studio/:org/profile')&&m==='PATCH')return updatePartnerProfile(me,getP().org,body);
if(at('/api/studio/:org/team')&&(m==='GET'||m==='POST'))return vendorTeam(me,getP().org,m,body);
if(at('/api/studio/:org/team/:userId')&&m==='DELETE')return vendorTeam(me,getP().org,m,body,getP().userId);
if(at('/api/studio/:org/checkout')&&m==='POST')return partnerCheckout(me,getP().org,body);
if(at('/api/studio/:org/billing-portal')&&m==='POST')return partnerBillingPortal(me,getP().org);
{const r=await recruiterStudioRoute(me,m,url,body,at,getP);if(r!==undefined)return r;}
return vendorStudioRoute(me,m,url,body,at,getP);
}
const TM_VERSION='tm2';
const R_STAGES=['matched','contacted','interested','submitted','interview','offer','placed','not_placed'];
const ROLE_PATTERNS={party_chief:/party chief|crew chief|crew lead/,instrument_operator:/instrument (man|operator|person|tech)|gps (tech|operator)/,
rod_chain:/rod ?(man|person)|chain ?man|survey (helper|assistant)/,survey_technician:/survey(ing)? tech(nician)?|field tech(nician)?|field surveyor/,
cad_technician:/\bcad\b|draft(er|sman|ing|sperson)|civil ?3d|autocad|microstation/,project_surveyor:/project surveyor|project manager/,
licensed_surveyor:/\b(r?pls|psm|pps|r?ls|licensed (land )?surveyor|professional (land )?surveyor)\b/,survey_manager:/survey manager|director of survey|operations manager/,
gis_mapping:/\bgis\b|geospatial|photogramm/,uas_lidar:/\bdrones?\b|\buas\b|\buav\b|lidar|laser scann/,hydrographic:/hydrograph|bathymetr/,construction_layout:/construction (layout|staking|surveyor)|layout tech/};
const ROLE_GROUPS=[['party_chief','instrument_operator','rod_chain','survey_technician','construction_layout'],['cad_technician','project_surveyor','gis_mapping'],['licensed_surveyor','survey_manager','project_surveyor']];
const roleName=r=>(r==='gis_mapping'?'GIS & mapping':r==='uas_lidar'?'UAS / LiDAR':r==='cad_technician'?'CAD technician':r.replace(/_/g,' ').replace(/^./,c=>c.toUpperCase()));
const rolesIn=text=>Object.keys(ROLE_PATTERNS).filter(k=>ROLE_PATTERNS[k].test(String(text||'').toLowerCase()));
function talentLicense(label){
const[ty,st]=String(label||'').split('-'),t=String(ty||'').toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim();
const kind=/^(R?PLS|PSM|PPS|R?LS|PS)$/.test(t)?'PLS':/^(L?SIT|LSI)$/.test(t)?'SIT':/^CST/.test(t)?'CST':/107|FAA|DRONE/.test(t)?'FAA_PART_107':t;
return{kind,state:stateCode(st||'')||'',label:String(label||'')};
}
const SENIORITY_YEARS={entry:[0,2],mid:[3,5],senior:[6,10],lead:[10,60]};
const recruiterMayContact=t=>!!t?.visible&&(t.recruiterContact===undefined?!!t.openToWork:!!t.recruiterContact);
function scoreSeekerForJob(j,t){
const v=j.view,d=j.data,reasons=[],gaps=[];
let score=0,stretch=false;
const add=(pts,text)=>{score+=pts;if(text)reasons.push(text);};
const jobRoles=v.roleFamily&&v.roleFamily!==UNKNOWN&&v.roleFamily!=='other'?[v.roleFamily]:(rolesIn(d.title).length?rolesIn(d.title):rolesIn(String(d.description||'').slice(0,300))).slice(0,2);
const lic=(t.licenses||[]).map(talentLicense);
const theirs=[...rolesIn(`${t.headline} ${t.lookingFor}`),...(lic.some(l=>l.kind==='PLS')?['licensed_surveyor']:[])];
const exact=jobRoles.find(r=>theirs.includes(r));
if(exact)add(30,roleName(exact));
else if(jobRoles.some(r=>theirs.some(x=>ROLE_GROUPS.some(g=>g.includes(r)&&g.includes(x)))))add(15,`Related role (${roleName(theirs[0])})`);
else if(jobRoles.length&&theirs.length)gaps.push(`Different role: ${roleName(theirs[0])}`);
const yrs=Number(t.experienceYears)||0,band=SENIORITY_YEARS[v.seniority],Y=`${yrs} yr${yrs===1?'':'s'}`;
if(band&&yrs){
if(yrs>=band[0]&&yrs<=band[1])add(15,Y);
else if(yrs>band[1])add(9,`${Y} (more than asked)`);
else if(yrs>=band[0]-1){add(7,Y);gaps.push('A little less experience than asked');}
else gaps.push(`${Y}; the role asks for ${band[0]}+`);
}else if(yrs)add(7,Y);
const creds=Array.isArray(v.credentials)?v.credentials:[],req=creds.filter(c=>c.requirement==='required_at_start');
for(const c of req){
const hit=lic.find(l=>l.kind===c.kind&&(c.jurisdiction==='ANY'||!l.state||l.state===c.jurisdiction||!STATE_CREDENTIALS.has(c.kind)));
if(hit)add(15/req.length,hit.label.replace('-',' in '));
else{
stretch=true;
const other=lic.find(l=>l.kind===c.kind);
gaps.push(other?.state?`Licensed in ${other.state}, not ${c.jurisdiction}`:`No ${c.kind==='FAA_PART_107'?'drone licence (FAA Part 107)':c.kind}${c.jurisdiction&&c.jurisdiction!=='ANY'?` (${c.jurisdiction})`:''} listed`);
}
}
if(!req.length&&creds.some(c=>c.requirement==='preferred'&&lic.some(l=>l.kind===c.kind)))add(7,'Holds the preferred licence');
const here=Number.isFinite(t.geo?.lat)?t.geo:null,miles=here&&j.geo?Math.round(milesBetween(here,j.geo)):null;
const st=j.geo?.state||stateCode(String(d.location||'').split(',').pop())||'',pays=relocationOffered(d.relocation);
const willMove=!!t.willingToRelocate&&(!(t.preferredStates||[]).length||(st&&t.preferredStates.includes(st)));
if(v.workStyle==='remote')add(20,'Remote role');
else if(miles!==null){
const f=miles<=25?1:miles<=50?0.8:miles<=100?0.5:miles<=250?0.2:0;
if(f)add(20*f,`${miles<1?'Under 1':miles} mi away`);
if(miles>100){
if(willMove)add(pays?14:10,`Will relocate${st?` to ${st}`:''}${pays?' (you pay relocation)':''}`);
else gaps.push(`${miles} mi away and not open to relocating${t.willingToRelocate&&st?` to ${st}`:''}`);
}
}else if(willMove&&st)add(10,`Will relocate to ${st}`);
else gaps.push('Location unknown');
const tools=[...(d.equipmentStack||[]),...(v.equipment||[]),...(v.software||[])].map(x=>String(x).toLowerCase()).filter(Boolean);
const text=`${d.title} ${d.description||''}`.toLowerCase(),skills=(t.skills||[]).map(String).filter(s=>s.length>1);
const has=(x,s)=>x.includes(s.toLowerCase())||s.toLowerCase().includes(x);
const hits=skills.filter(s=>tools.some(x=>has(x,s))||(s.length>3&&text.includes(s.toLowerCase())));
if(hits.length)add(Math.min(10,hits.length*4),`Knows ${hits.slice(0,3).join(', ')}`);
const miss=tools.find(x=>!skills.some(s=>has(x,s)));
if(miss)gaps.push(`Doesn't list ${miss.replace(/\b\w/g,c=>c.toUpperCase())}`);
if(t.openToWork)add(10,'Actively seeking');
if(Date.parse(t.updatedAt)>Date.now()-30*864e5)add(5,null);
const total=Math.min(100,Math.round(score));
return{score:total,band:stretch?'stretch':total>=65?'strong':total>=40?'good':'stretch',reasons:reasons.slice(0,4),gaps:gaps.slice(0,3)};
}
async function talentPoolForOrg(orgId,skip=null){
const rows=(await all(`SELECT user_id,username,data,is_verified,updated_at FROM profiles WHERE json_extract(data,'$.talent.visible')=1 AND user_id NOT IN(SELECT user_id FROM partner_blocks WHERE org_id=?)ORDER BY updated_at DESC LIMIT 500`,orgId)).filter(r=>r.user_id!==skip&&recruiterMayContact(parse(r.data).talent));
await talentGeo(rows);
return rows;
}
function talentCardOut(r){
const d=parse(r.data),t=d.talent||{};
return{userId:r.user_id,username:r.username,name:d.name||r.username,avatarUrl:d.avatarUrl||`https://images.websim.com/avatar/${r.username}`,isVerified:!!r.is_verified,
headline:t.headline||'',summary:t.summary||'',skills:t.skills||[],licenses:t.licenses||[],city:t.city||'',state:t.state||'',experienceYears:t.experienceYears||0,
lookingFor:t.lookingFor||'',openToWork:!!t.openToWork,willingToRelocate:!!t.willingToRelocate,preferredStates:t.preferredStates||[]};
}
async function computeTalentMatches(org,job,force){
const last=await one('SELECT MIN(computed_at)AS at,MIN(version)AS v FROM talent_matches WHERE job_id=?',job.id);
const dirty=(await one("SELECT value FROM kv_cache WHERE key='talent_dirty_at'"))?.value||'';
if(!force&&last?.at&&last.v===TM_VERSION&&last.at>=(job.updated_at||'')&&last.at>=dirty&&Date.parse(last.at)>Date.now()-6*36e5)return;
const d=parse(job.data);
let g=await one('SELECT*FROM job_geo WHERE job_id=?',job.id);
if(!g&&d.location){await refreshJobGeo(job.id,d,job.company_id).catch(()=>null);g=await one('SELECT*FROM job_geo WHERE job_id=?',job.id);}
const j={data:d,view:structuredView(d),geo:g?{lat:g.lat,lng:g.lng,state:g.state}:null},t=now();
const w=[q('DELETE FROM talent_matches WHERE job_id=?',job.id)];
for(const r of await talentPoolForOrg(org.id)){
const s=scoreSeekerForJob(j,{...parse(r.data).talent,updatedAt:r.updated_at});
if(s.score>=10)w.push(q('INSERT OR REPLACE INTO talent_matches VALUES(?,?,?,?,?,?,?,?)',job.id,r.user_id,s.score,s.band,JSON.stringify(s.reasons),JSON.stringify(s.gaps),TM_VERSION,t));
}
w.push(q("INSERT OR REPLACE INTO talent_matches VALUES(?,'',0,'none','[]','[]',?,?)",job.id,TM_VERSION,t));
for(let i=0;i<w.length;i+=80)await ENV.DB.batch(w.slice(i,i+80));
}
const markTalentDirty=()=>run("INSERT INTO kv_cache(key,value,updated_at)VALUES('talent_dirty_at',?,?)ON CONFLICT(key)DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",now(),now());
const orgJob=(org,id)=>one('SELECT*FROM jobs WHERE id=? AND company_id=?',id,org.company_id||'-');
const jobLine=d=>[d.title,d.location].filter(Boolean).join(' – ');
const weekAgo=()=>new Date(Date.now()-7*864e5).toISOString();
const n1=async(sql,...a)=>(await one(sql,...a))?.n||0;
async function recruiterJobs(org){
const rows=await all('SELECT*FROM jobs WHERE company_id=? ORDER BY updated_at DESC LIMIT 200',org.company_id||'-');
const out=[];
for(const r of rows){
const d=parse(r.data),c=await one("SELECT SUM(band='strong')AS s,SUM(band='good')AS g FROM talent_matches WHERE job_id=?",r.id);
const ap=await one("SELECT COUNT(*)AS n,SUM(status='Applied')AS f FROM applications WHERE job_id=?",r.id);
out.push({id:r.id,title:d.title,slug:d.slug,location:d.location||'',status:d.status,live:isPublicJob(d),expiresAt:d.expiresAt||null,postedDate:d.postedDate||r.created_at,
clientName:d.confidentialClient?'Confidential client':d.clientName||'',confidential:!!d.confidentialClient,relocation:relocationOffered(d.relocation),
matches:{strong:c?.s||0,good:c?.g||0},applicants:ap?.n||0,newApplicants:ap?.f||0,
inPipeline:await n1("SELECT COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND job_id=? AND hidden=0 AND stage!='matched'",org.id,r.id),
placed:await n1("SELECT COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND job_id=? AND stage='placed'",org.id,r.id),raw:d});
}
return out;
}
async function recruiterHome(org,limits){
const jobs=await recruiterJobs(org),live=jobs.filter(j=>j.live),soon=new Date(Date.now()+7*864e5).toISOString(),todo=[];
for(const j of live){
const strong=await n1(`SELECT COUNT(*)AS n FROM talent_matches m WHERE m.job_id=? AND m.band='strong' AND NOT EXISTS(SELECT 1 FROM talent_pipeline p WHERE p.org_id=? AND p.job_id=m.job_id AND p.user_id=m.user_id AND(p.stage!='matched' OR p.hidden=1))`,j.id,org.id);
if(strong)todo.push({kind:'matches',jobId:j.id,text:`${strong} strong match${strong>1?"es for "+j.title+" haven't":' for '+j.title+" hasn't"} been contacted`});
else if(!j.inPipeline)todo.push({kind:'matches',jobId:j.id,text:`Review matches for ${j.title}`});
if(j.newApplicants)todo.push({kind:'pipeline',jobId:j.id,text:`${j.newApplicants} new applicant${j.newApplicants>1?'s':''} for ${j.title}`});
if(j.expiresAt&&j.expiresAt<soon)todo.push({kind:'jobs',jobId:j.id,text:`${j.title} expires ${j.expiresAt.slice(0,10)}`});
}
if(!jobs.length)todo.push({kind:'post',text:'Post your first job to start matching surveyors'});
return{liveJobs:live.length,jobs:jobs.length,liveLimit:limits.liveJobs,strongMatches:live.reduce((n,j)=>n+j.matches.strong,0),applicantsWaiting:jobs.reduce((n,j)=>n+j.newApplicants,0),
awaitingReply:await n1("SELECT COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND invited_at IS NOT NULL AND response IS NULL",org.id),
interestedThisWeek:await n1("SELECT COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND response='interested' AND responded_at>?",org.id,weekAgo()),
expiring:live.filter(j=>j.expiresAt&&j.expiresAt<soon).length,outreachUsed:await n1('SELECT COUNT(*)AS n FROM partner_outreach WHERE org_id=? AND created_at>?',org.id,weekAgo()),
outreachLimit:limits.firstMessagesPerWeek,todo:todo.slice(0,8)};
}
async function agencyLiveJobGate(companyId,skipJobId=null){
await ensureStudioTables();
const org=await one("SELECT*FROM partner_orgs WHERE company_id=? AND kind='recruiter'",companyId);
if(!org)return null;
const lim=partnerLimits(org,await programState('recruiter'));
const live=(await all('SELECT id,data FROM jobs WHERE company_id=?',companyId)).filter(r=>r.id!==skipJobId&&isPublicJob(parse(r.data))).length;
return live>=lim.liveJobs?fail(`Your plan allows ${lim.liveJobs} live jobs. Pause or close one first${lim.paid?'':', or upgrade in Recruiter Studio → Plan'}.`,409):null;
}
async function outreachGate(org,prog){
const limit=partnerLimits(org,prog).firstMessagesPerWeek;
return(await n1('SELECT COUNT(*)AS n FROM partner_outreach WHERE org_id=? AND created_at>?',org.id,weekAgo()))>=limit
?fail(`You've used this week's ${limit} first messages and invitations (a rolling 7 days).`,429):null;
}
async function recruiterMatches(me,orgId,jobId,url){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
const job=await orgJob(a.org,jobId);
if(!job)return fail('Job not found',404);
await computeTalentMatches(a.org,job,url.searchParams.get('refresh')==='1');
const rows=await all(`SELECT m.*,p.username,p.data,p.is_verified,t.id AS pid,t.stage,t.shortlisted,t.hidden,t.response,t.invited_at,t.note FROM talent_matches m JOIN profiles p ON p.user_id=m.user_id LEFT JOIN talent_pipeline t ON t.org_id=? AND t.job_id=m.job_id AND t.user_id=m.user_id WHERE m.job_id=? ORDER BY m.score DESC LIMIT 300`,a.org.id,jobId);
const d=parse(job.data),hidden=url.searchParams.get('hidden')==='1';
return ok({job:{id:job.id,title:d.title,location:d.location||'',live:isPublicJob(d)},
matches:rows.filter(r=>(hidden||!r.hidden)&&(r.pid||recruiterMayContact(parse(r.data).talent))).map(r=>({...talentCardOut(r),score:r.score,band:r.band,reasons:parse(r.reasons,[]),
gaps:parse(r.gaps,[]),pipeline:r.pid?{id:r.pid,stage:r.stage,shortlisted:!!r.shortlisted,hidden:!!r.hidden,response:r.response||null,invitedAt:r.invited_at||null,note:r.note||''}:null})),
outreach:{used:await n1('SELECT COUNT(*)AS n FROM partner_outreach WHERE org_id=? AND created_at>?',a.org.id,weekAgo()),limit:partnerLimits(a.org,a.prog).firstMessagesPerWeek}});
}
const pipeRow=(orgId,jobId,userId)=>one('SELECT*FROM talent_pipeline WHERE org_id=? AND job_id=? AND user_id=?',orgId,jobId,userId);
async function recruiterPipelineAction(me,orgId,b){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
const jobId=clean(b.jobId,100),userId=clean(b.userId,100),job=await orgJob(a.org,jobId);
if(!job)return fail('Job not found',404);
const prof=await one('SELECT user_id,username,data FROM profiles WHERE user_id=?',userId);
if(!prof)return fail('Member not found',404);
const d=parse(job.data),t=now(),act=String(b.action||'');
if(!['invite','shortlist','unshortlist','hide','unhide','stage','note','interview'].includes(act))return fail('Unknown action.');
if(act==='stage'&&!R_STAGES.includes(b.stage))return fail('Unknown stage.');
const row0=await pipeRow(a.org.id,jobId,userId),applied=await one('SELECT 1 AS y FROM applications WHERE job_id=? AND user_id=?',jobId,userId);
if(await one('SELECT 1 AS y FROM partner_blocks WHERE user_id=? AND org_id=?',userId,a.org.id))return fail("This surveyor isn't accepting contact from your agency.",403);
if(!row0&&!applied&&!recruiterMayContact(parse(prof.data).talent))return fail("This surveyor hasn't allowed recruiters to contact them.",403);
if((act==='interview'||act==='stage'&&['interview','offer','placed'].includes(b.stage))&&!applied&&row0?.response!=='interested')return fail('They need to apply or answer Interested first.',409);
if(act==='invite'){
if(!isPublicJob(d))return fail('Publish the job before inviting people to it.',409);
if((await pipeRow(a.org.id,jobId,userId))?.invited_at)return fail('Already invited to this job.',409);
const gate=await outreachGate(a.org,a.prog);if(gate)return gate;
}
await run("INSERT OR IGNORE INTO talent_pipeline(id,org_id,job_id,user_id,stage,created_by,created_at,updated_at)VALUES(?,?,?,?,'matched',?,?,?)",uid('tp'),a.org.id,jobId,userId,me.id,t,t);
const row=await pipeRow(a.org.id,jobId,userId),set=(sql,...v)=>run(`UPDATE talent_pipeline SET ${sql},updated_at=? WHERE id=?`,...v,t,row.id);
if(act==='invite'){
const note=clean(b.message,600),title=`${a.org.name} thinks you'd fit ${d.title}`;
await run('INSERT INTO partner_outreach(id,org_id,user_id,sender_id,kind,created_at)VALUES(?,?,?,?,?,?)',uid('out'),a.org.id,userId,me.id,'invite',t);
await set("stage = CASE WHEN stage = 'matched' THEN 'contacted' ELSE stage END, invited_at = ?, invited_by = ?, invite_text = ?, hidden = 0",t,me.id,note);
await notify([userId],title,`${jobLine(d)}. Tap Interested to talk, or Not interested. Nothing more is shared until you say yes.`,'/talent-invites',`tinvite:${row.id}`);
const email=parse(prof.data).email;
if(email)await sendPartnerEmail(email,title,`${a.org.name}, a recruiting agency on Surveyor Scout, thinks you'd fit ${jobLine(d)}.\n\n${note?`"${note}"\n\n`:''}Answer here: ${PUBLIC_BASE}/?mode=talent-invites\n\nYou get this because your résumé lets recruiters contact you. You can turn that off on your résumé.`,`tinvite:${row.id}`);
await audit(me,'recruiter.invite','user',userId,prof.username,{orgId:a.org.id,jobId});
}else if(act.endsWith('shortlist'))await set('shortlisted = ?, hidden = 0',act==='shortlist'?1:0);
else if(act.endsWith('hide'))await set('hidden = ?',act==='hide'?1:0);
else if(act==='note')await set('note = ?',clean(b.note,2000));
else if(act==='stage'){
await set('stage = ?, hidden = 0',b.stage);
if(b.stage==='placed'&&row.stage!=='placed')await notify([userId],'Congratulations on your new role',`${a.org.name} marked you as placed in ${d.title}. You can review the agency on its page.`,`/recruiters/${a.org.slug}`,`placed:${row.id}`);
}else{
const at=clean(b.at,40),iso=at&&Number.isFinite(Date.parse(at))?new Date(at).toISOString():null;
if(at&&!iso)return fail('Choose a valid date and time.');
await set(`interview_at = ?${iso?", stage = 'interview'":''}`,iso);
if(iso)await notify([userId],`Interview: ${d.title}`,`${a.org.name} scheduled an interview for ${new Date(iso).toUTCString()}. Add it to your calendar from your invitations.`,'/talent-invites',`tint:${row.id}:${iso}`);
}
return ok({pipeline:await pipeRow(a.org.id,jobId,userId)});
}
async function recruiterPipeline(me,orgId,url){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
const jobId=clean(url.searchParams.get('jobId'),100);
const jobs=jobId?[await orgJob(a.org,jobId)].filter(Boolean):await all('SELECT*FROM jobs WHERE company_id=? ORDER BY updated_at DESC LIMIT 100',a.org.company_id||'-');
if(!jobs.length)return jobId?fail('Job not found',404):ok({cards:[],stages:R_STAGES});
const ids=jobs.map(j=>j.id),ph=ids.map(()=>'?').join(','),title=Object.fromEntries(jobs.map(j=>[j.id,parse(j.data).title]));
const rows=await all(`SELECT t.*,p.username,p.data,p.is_verified,m.score,m.band FROM talent_pipeline t JOIN profiles p ON p.user_id=t.user_id LEFT JOIN talent_matches m ON m.job_id=t.job_id AND m.user_id=t.user_id WHERE t.org_id=? AND t.job_id IN(${ph})AND t.hidden=0 AND(t.stage!='matched' OR t.shortlisted=1)`,a.org.id,...ids);
const apps=await all(`SELECT a.id,a.user_id,a.job_id,a.status,p.username,p.data,p.is_verified FROM applications a JOIN profiles p ON p.user_id=a.user_id WHERE a.job_id IN(${ph})AND a.status!='Withdrawn'`,...ids);
const applied=r=>apps.some(x=>x.user_id===r.user_id&&x.job_id===r.job_id);
const cards=rows.map(r=>({id:r.id,jobId:r.job_id,jobTitle:title[r.job_id],stage:r.stage,shortlisted:!!r.shortlisted,response:r.response||null,invitedAt:r.invited_at,note:r.note||'',
score:r.score??null,band:r.band||null,applied:applied(r),interviewAt:r.interview_at||null,talent:talentCardOut(r)}));
for(const x of apps)if(!rows.some(r=>r.user_id===x.user_id&&r.job_id===x.job_id))cards.push({id:null,applicationId:x.id,jobId:x.job_id,jobTitle:title[x.job_id],applied:true,
stage:{Rejected:'not_placed',Hired:'placed',Interviewing:'interview',Offer:'offer'}[x.status]||'interested',note:'',talent:talentCardOut(x)});
return ok({cards,stages:R_STAGES});
}
async function recruiterClients(me,orgId,m,b,id){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
if(m==='GET'){
const jobs=(await all('SELECT id,data FROM jobs WHERE company_id=?',a.org.company_id||'-')).map(j=>({id:j.id,...parse(j.data)}));
const placed=await all("SELECT job_id,COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND stage='placed' GROUP BY job_id",a.org.id);
const list=(await all('SELECT*FROM recruiter_clients WHERE org_id=? ORDER BY name LIMIT 300',a.org.id)).map(r=>({id:r.id,name:r.name,companyId:r.company_id,confidential:!!r.confidential,notes:r.notes||''}));
for(const j of jobs)if(j.clientName&&!j.confidentialClient&&!list.some(c=>c.name.toLowerCase()===j.clientName.toLowerCase()))list.push({id:null,name:j.clientName,companyId:j.clientCompanyId||null,confidential:false,notes:'',fromJobs:true});
return ok({clients:list.map(c=>{
const mine=jobs.filter(j=>(j.clientName||'').toLowerCase()===c.name.toLowerCase());
return{...c,jobs:mine.length,openJobs:mine.filter(isPublicJob).length,placements:placed.filter(p=>mine.some(j=>j.id===p.job_id)).reduce((n,p)=>n+p.n,0)};
}).sort((x,y)=>x.name.localeCompare(y.name))});
}
if(m==='DELETE'){await run('DELETE FROM recruiter_clients WHERE id=? AND org_id=?',id,a.org.id);return ok({success:true});}
const name=clean(b.name,160),t=now();
if(name.length<2)return fail('Enter the client name.');
const firms=await loadFirmIndex().catch(()=>[]),hit=firms.length?matchFirm({company:name,state:clean(b.state,2).toUpperCase(),city:'',website:clean(b.website,300)},firms):null;
const companyId=hit?.action==='attach'?hit.companyId:null;
if(m==='PATCH')return(await run('UPDATE recruiter_clients SET name=?,confidential=?,notes=?,company_id=COALESCE(?,company_id),updated_at=? WHERE id=? AND org_id=?',
name,b.confidential?1:0,clean(b.notes,4000),companyId,t,id,a.org.id)).meta?.changes?ok({success:true}):fail('Not found',404);
if(await n1('SELECT COUNT(*)AS n FROM recruiter_clients WHERE org_id=?',a.org.id)>=300)return fail('Up to 300 clients.',409);
const cid=uid('rcl');
await run('INSERT INTO recruiter_clients VALUES(?,?,?,?,?,?,?,?)',cid,a.org.id,name,companyId,b.confidential?1:0,clean(b.notes,4000),t,t);
return ok({id:cid,companyId});
}
async function matchSummary(me,orgId,jobId,userId){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
const job=await orgJob(a.org,jobId),m=job&&await one('SELECT*FROM talent_matches WHERE job_id=? AND user_id=?',jobId,userId),p=m&&await one('SELECT*FROM profiles WHERE user_id=?',userId);
if(!p)return fail('Match not found',404);
const t=talentCardOut(p),d=parse(job.data);
try{
const{content}=await aiChat({messages:[{role:'system',content:'You help a recruiter judge a match between a surveying job and a surveyor. Write exactly 2 short sentences: why they fit, then the main thing to check. Use only the facts given; never invent pay, employers, licences or availability. If something is not listed, say so.'},
{role:'user',content:JSON.stringify({job:{title:d.title,location:d.location,level:d.experienceLevel,licence:d.licenseRequired,description:String(d.description||'').slice(0,900)},
surveyor:{...t,avatarUrl:undefined,userId:undefined,username:undefined,name:undefined},reasons:parse(m.reasons,[]),gaps:parse(m.gaps,[])})}]});
return ok({summary:String(content||'').replace(/\s+/g,' ').trim().slice(0,500)});
}catch{return fail('The summary is unavailable right now.',502);}
}
function talentFilter(rows,f){
return rows.filter(r=>{
const t=parse(r.data).talent||{};
return(!f.state||t.state===f.state||(f.relocate&&t.willingToRelocate&&(!(t.preferredStates||[]).length||t.preferredStates.includes(f.state))))
&&(!f.minYears||(Number(t.experienceYears)||0)>=f.minYears)&&(!f.license||(t.licenses||[]).some(l=>talentLicense(l).kind===f.license))&&(!f.seeking||t.openToWork)
&&(!f.q||`${t.headline} ${t.summary} ${(t.skills||[]).join(' ')} ${t.lookingFor}`.toLowerCase().includes(f.q.toLowerCase()));
});
}
async function recruiterSearches(me,orgId,m,b,id){
const a=await studioGate(me,orgId,'recruiter');if(a.res)return a.res;
if(m==='GET')return ok({searches:(await all('SELECT*FROM partner_saved_searches WHERE org_id=? AND user_id=? ORDER BY created_at DESC',a.org.id,me.id)).map(s=>({id:s.id,name:s.name,query:parse(s.query),lastRunAt:s.last_run_at}))});
if(m==='DELETE'){await run('DELETE FROM partner_saved_searches WHERE id=? AND org_id=? AND user_id=?',id,a.org.id,me.id);return ok({success:true});}
if(await n1('SELECT COUNT(*)AS n FROM partner_saved_searches WHERE org_id=? AND user_id=?',a.org.id,me.id)>=10)return fail('Up to 10 saved searches.',409);
const x=b.query||{},f={q:clean(x.q,80),state:stateCode(x.state||'')||'',minYears:Math.max(0,Math.min(40,Number(x.minYears)||0)),
license:['PLS','SIT','CST','FAA_PART_107','PE'].includes(x.license)?x.license:'',seeking:!!x.seeking,relocate:!!x.relocate};
const seen=talentFilter(await talentPoolForOrg(a.org.id,me.id),f).map(r=>r.user_id),sid=uid('tsearch');
const name=clean(b.name,80)||[f.q,f.state,f.license,f.minYears?`${f.minYears}+ yrs`:''].filter(Boolean).join(' · ')||'All surveyors';
await run('INSERT INTO partner_saved_searches VALUES(?,?,?,?,?,?,?,?)',sid,a.org.id,me.id,name,JSON.stringify(f),JSON.stringify(seen),now(),now());
return ok({id:sid,name,matching:seen.length});
}
let partnerTickAt=0;
async function partnerTick(limit=10){
if(Date.now()-partnerTickAt<36e5)return 0;
partnerTickAt=Date.now();
await ensureStudioTables();
let sent=0;
for(const s of await all('SELECT*FROM partner_saved_searches WHERE last_run_at<? ORDER BY last_run_at LIMIT ?',weekAgo(),limit)){
if(!(await one("SELECT 1 AS y FROM partner_orgs WHERE id=? AND status='active'",s.org_id))){await run('DELETE FROM partner_saved_searches WHERE id=?',s.id);continue;}
const ids=talentFilter(await talentPoolForOrg(s.org_id,s.user_id),parse(s.query)).map(r=>r.user_id),seen=new Set(parse(s.seen,[])),fresh=ids.filter(x=>!seen.has(x));
if(fresh.length&&++sent)await notify([s.user_id],`${fresh.length} new surveyor${fresh.length>1?'s':''} match "${s.name}"`,'Open Find talent to see them.','/talent',`tsearch:${s.id}:${now().slice(0,10)}`);
await run('UPDATE partner_saved_searches SET seen=?,last_run_at=? WHERE id=?',JSON.stringify([...new Set([...seen,...ids])].slice(-2000)),now(),s.id);
}
return sent;
}
async function myTalentInvites(me){
if(!me.id)return NS();
await ensureStudioTables();
const blocks=(await all('SELECT org_id FROM partner_blocks WHERE user_id=?',me.id)).map(r=>r.org_id);
const rows=await all(`SELECT t.*,o.name AS on_,o.slug AS os,o.data AS od,j.data AS job FROM talent_pipeline t JOIN partner_orgs o ON o.id=t.org_id LEFT JOIN jobs j ON j.id=t.job_id WHERE t.user_id=? AND t.invited_at IS NOT NULL ORDER BY t.invited_at DESC LIMIT 100`,me.id);
return ok({blockedOrgs:blocks,recruiterContact:recruiterMayContact(parse((await one('SELECT data FROM profiles WHERE user_id=?',me.id))?.data).talent),
invites:rows.map(r=>{const d=parse(r.job);return{id:r.id,orgId:r.org_id,orgName:r.on_,orgSlug:r.os,logoUrl:parse(r.od).logoUrl||'',message:r.invite_text||'',
job:{id:r.job_id,title:d.title||'A surveying role',slug:d.slug||'',location:d.location||'',employer:d.confidentialClient?'Confidential client':d.clientName||'',
salaryRange:d.salaryRange||'',open:isPublicJob(d),relocation:relocationOffered(d.relocation)},
invitedAt:r.invited_at,response:r.response||null,stage:r.stage,interviewAt:r.interview_at||null,blocked:blocks.includes(r.org_id)};})});
}
async function openConversation(fromId,toId,topic,text){
const[x,y]=pairKey(fromId,toId),t=now();
let c=await one('SELECT*FROM conversations WHERE a_id=? AND b_id=?',x,y);
if(!c){c={id:uid('conv'),a_id:x};await run('INSERT INTO conversations(id,a_id,a_name,b_id,b_name,topic,created_at)VALUES(?,?,?,?,?,?,?)',c.id,x,await displayName(x),y,await displayName(y),clean(topic,200),t);}
await ENV.DB.batch([q('INSERT INTO messages(id,conversation_id,sender_id,text,created_at)VALUES(?,?,?,?,?)',uid('msg'),c.id,fromId,clean(text,4000),t),
q(`UPDATE conversations SET last_text=?,last_sender=?,last_at=?,${c.a_id===fromId?'a_read_at':'b_read_at'}=? WHERE id=?`,clean(text,200),fromId,t,t,c.id)]);
return c.id;
}
async function respondTalentInvite(me,id,b){
if(!me.id)return NS();
await ensureStudioTables();
const r=await one('SELECT*FROM talent_pipeline WHERE id=? AND user_id=? AND invited_at IS NOT NULL',id,me.id);
if(!r)return fail('Invitation not found',404);
const res=b.response==='interested'||b.response==='declined'?b.response:null;
if(!res)return fail('Choose Interested or Not interested.');
if(r.response)return fail('You already answered this invitation.',409);
const d=parse((await one('SELECT data FROM jobs WHERE id=?',r.job_id))?.data),t=now(),who=await displayName(me.id);
await run(`UPDATE talent_pipeline SET response=?,responded_at=?,stage=CASE WHEN ?='declined' THEN 'not_placed' WHEN stage IN('matched','contacted')THEN 'interested' ELSE stage END,updated_at=? WHERE id=?`,res,t,res,t,id);
const conversationId=res==='interested'&&r.invited_by?await openConversation(me.id,r.invited_by,`Re: ${d.title||'your invitation'}`,`Hi, I'm interested in ${jobLine(d)||'the role'}. (Sent from my invitation.)`):null;
if(b.block===true)await run('INSERT OR IGNORE INTO partner_blocks VALUES(?,?,?)',me.id,r.org_id,t);
await notify([r.invited_by],res==='interested'?`${who} is interested in ${d.title||'your job'}`:`${who} passed on ${d.title||'your job'}`,res==='interested'?'They started a conversation with you.':'',
res==='interested'?'/?mode=inbox':'/studio/recruiter?tab=pipeline',`tresp:${id}`);
return ok({success:true,response:res,conversationId});
}
async function recruiterOrgsOf(userId){
await ensureStudioTables();
return all(`SELECT o.*FROM partner_orgs o WHERE o.kind='recruiter' AND(o.owner_id=?1 OR EXISTS(SELECT 1 FROM company_members m WHERE m.company_id=o.company_id AND m.user_id=?1 AND m.removed_at IS NULL))`,userId);
}
async function partnerBlocks(me,m,b,orgId){
if(!me.id)return NS();
await ensureStudioTables();
if(m==='GET')return ok({blocks:(await all('SELECT b.org_id,o.name FROM partner_blocks b LEFT JOIN partner_orgs o ON o.id=b.org_id WHERE b.user_id=?',me.id)).map(r=>({orgId:r.org_id,name:r.name||'Agency'}))});
if(m==='DELETE'){await run('DELETE FROM partner_blocks WHERE user_id=? AND org_id=?',me.id,orgId);return ok({success:true});}
const target=clean(b.orgId,100)||(b.userId?(await recruiterOrgsOf(clean(b.userId,100)))[0]?.id:'');
if(!target||!(await one('SELECT 1 AS y FROM partner_orgs WHERE id=?',target)))return fail('Agency not found',404);
await run('INSERT OR IGNORE INTO partner_blocks VALUES(?,?,?)',me.id,target,now());
await run("UPDATE talent_pipeline SET hidden=1,stage=CASE WHEN stage IN('matched','contacted')THEN 'not_placed' ELSE stage END WHERE user_id=? AND org_id=?",me.id,target);
return ok({success:true,orgId:target});
}
async function partnerReport(me,b){
if(!me.id)return NS();
await ensureStudioTables();
const id=clean(b.orgId,100)||(b.userId?(await recruiterOrgsOf(clean(b.userId,100)))[0]?.id:''),org=id&&await one('SELECT*FROM partner_orgs WHERE id=?',id);
if(!org)return fail('Agency not found',404);
const reason=clean(b.reason,1000);
if(reason.length<3)return fail('Tell us briefly what happened.');
if(await n1("SELECT COUNT(*)AS n FROM moderation_items WHERE kind='partner_report' AND user_id=? AND created_at>?",me.id,new Date(Date.now()-864e5).toISOString())>=10)return fail('Too many reports today.',429);
await run("INSERT INTO moderation_items(id,kind,company_id,related_id,user_id,username,data,status,reason,created_at)VALUES(?,'partner_report',?,?,?,?,?,'open',?,?)",
uid('mod'),org.company_id||null,org.id,me.id,me.username,JSON.stringify({orgName:org.name,orgKind:org.kind,conversationId:clean(b.conversationId,100)||null}),reason,now());
return ok({success:true});
}
async function recruiterMessageGate(me,toId,isNew){
const orgs=await recruiterOrgsOf(me.id);
if(!orgs.length)return null;
const ids=orgs.map(o=>o.id),ph=ids.map(()=>'?').join(',');
if(await one(`SELECT 1 AS y FROM partner_blocks WHERE user_id=? AND org_id IN(${ph})`,toId,...ids))return fail("This member isn't accepting messages from your agency.",403);
if(!isNew||me.isAdmin)return null;
const org=orgs.find(o=>o.status==='active')||orgs[0];
if(await one(`SELECT 1 AS y FROM applications WHERE user_id=? AND company_id IN(${ph})`,toId,...orgs.map(o=>o.company_id||'-'))
||await one("SELECT 1 AS y FROM talent_pipeline WHERE user_id=? AND org_id=? AND response='interested'",toId,org.id))return null;
if(!recruiterMayContact(parse((await one('SELECT data FROM profiles WHERE user_id=?',toId))?.data).talent)&&!(await one("SELECT 1 AS y FROM listings WHERE seller_id=? AND status='active' AND expires_at>?",toId,now())))
return fail("This surveyor hasn't allowed recruiters to contact them.",403);
const gate=await outreachGate(org,await programState('recruiter'));
if(gate)return gate;
await run('INSERT INTO partner_outreach VALUES(?,?,?,?,?,?)',uid('out'),org.id,toId,me.id,'message',now());
return null;
}
async function publicRecruiter(me,slug){
await ensureStudioTables();
const org=await one("SELECT*FROM partner_orgs WHERE slug=? AND kind='recruiter' AND status='active'",clean(slug,120));
if(!org)return fail('Agency not found',404);
const o=partnerOrgOut(org),reviews=await all('SELECT username,rating,text,created_at FROM partner_reviews WHERE org_id=? ORDER BY created_at DESC LIMIT 50',org.id);
const placedMe=me.id&&await one("SELECT 1 AS y FROM talent_pipeline WHERE org_id=? AND user_id=? AND stage='placed'",org.id,me.id);
return ok({agency:{name:o.name,slug:o.slug,logoUrl:o.logoUrl,about:o.about,website:o.website,city:o.city,state:o.state,regions:o.regions,specialties:o.specialties,linkedin:o.linkedin,since:o.createdAt},
jobs:(await all('SELECT id,data FROM jobs WHERE company_id=? ORDER BY updated_at DESC LIMIT 100',org.company_id||'-')).map(r=>({id:r.id,...parse(r.data)})).filter(isPublicJob)
.map(d=>({id:d.id,title:d.title,slug:d.slug,location:d.location||'',employmentType:d.employmentType||'',salaryRange:d.salaryRange||'',employer:d.confidentialClient?'Confidential client':d.clientName||''})),
placements:await n1("SELECT COUNT(*)AS n FROM talent_pipeline WHERE org_id=? AND stage='placed'",org.id),reviews:reviews.map(r=>({username:r.username,rating:r.rating,text:r.text||'',at:r.created_at})),
rating:reviews.length?Math.round(reviews.reduce((n,r)=>n+r.rating,0)/reviews.length*10)/10:null,
canReview:!!placedMe&&!(await one('SELECT 1 AS y FROM partner_reviews WHERE org_id=? AND user_id=?',org.id,me.id))});
}
async function reviewRecruiter(me,slug,b){
if(!me.id)return NS();
await ensureStudioTables();
const org=await one("SELECT*FROM partner_orgs WHERE slug=? AND kind='recruiter'",clean(slug,120)),rating=Math.round(Number(b.rating));
if(!org)return fail('Agency not found',404);
if(!(await one("SELECT 1 AS y FROM talent_pipeline WHERE org_id=? AND user_id=? AND stage='placed'",org.id,me.id)))return fail('Only surveyors this agency placed can review it.',403);
if(!(rating>=1&&rating<=5))return fail('Choose 1 to 5 stars.');
try{await run('INSERT INTO partner_reviews VALUES(?,?,?,?,?,?,?)',uid('prev'),org.id,me.id,me.username,rating,clean(b.text,2000),now());}
catch{return fail('You already reviewed this agency.',409);}
await notify([org.owner_id],`New review for ${org.name}`,`${rating} star${rating>1?'s':''}`,`/recruiters/${org.slug}`,`prev:${org.id}:${me.id}`);
return ok({success:true});
}
async function pipelineCalendar(me,id,seeker){
if(!me.id)return NS();
await ensureStudioTables();
const r=await one('SELECT*FROM talent_pipeline WHERE id=?',id);
if(!r||(seeker?r.user_id!==me.id:!(await partnerAccess(me,r.org_id))))return NF();
if(!r.interview_at)return fail('No interview scheduled',404);
const org=await one('SELECT name FROM partner_orgs WHERE id=?',r.org_id),job=await one('SELECT data FROM jobs WHERE id=?',r.job_id);
return new Response(interviewCalendar({id:r.id,data:JSON.stringify({jobTitle:parse(job?.data).title,companyName:org?.name}),updated_at:r.updated_at||now(),interview_date:r.interview_at}),
{headers:{'Content-Type':'text/calendar; charset=utf-8','Content-Disposition':`attachment; filename="interview-${r.id.slice(-8)}.ics"`}});
}
async function recruiterStudioRoute(me,m,url,body,at,getP){
if(at('/api/me/talent-invites')&&m==='GET')return myTalentInvites(me);
if(at('/api/me/talent-invites/:id')&&m==='POST')return respondTalentInvite(me,getP().id,body);
if(at('/api/me/talent-invites/:id/calendar')&&m==='GET')return pipelineCalendar(me,getP().id,true);
if(at('/api/me/partner-blocks')&&(m==='GET'||m==='POST'))return partnerBlocks(me,m,body);
if(at('/api/me/partner-blocks/:org')&&m==='DELETE')return partnerBlocks(me,m,body,getP().org);
if(at('/api/me/partner-reports')&&m==='POST')return partnerReport(me,body);
if(at('/api/recruiters/:slug')&&m==='GET')return publicRecruiter(me,getP().slug);
if(at('/api/recruiters/:slug/reviews')&&m==='POST')return reviewRecruiter(me,getP().slug,body);
if(at('/api/studio/:org/jobs')&&m==='GET'){
const a=await studioGate(me,getP().org,'recruiter');if(a.res)return a.res;
await later(partnerTick());
return ok({jobs:(await recruiterJobs(a.org)).map(({raw,...j})=>({...j,copy:{description:raw.description,employmentType:raw.employmentType,experienceLevel:raw.experienceLevel,
salaryRange:raw.salaryRange,licenseRequired:raw.licenseRequired,fieldOfficeSplit:raw.fieldOfficeSplit,equipmentStack:raw.equipmentStack,clientCompanyId:raw.clientCompanyId}})),
limits:partnerLimits(a.org,a.prog),companyId:a.org.company_id});
}
if(at('/api/studio/:org/jobs/:jobId/matches')&&m==='GET')return recruiterMatches(me,getP().org,getP().jobId,url);
if(at('/api/studio/:org/jobs/:jobId/matches/:userId/summary')&&m==='POST')return matchSummary(me,getP().org,getP().jobId,getP().userId);
if(at('/api/studio/:org/pipeline'))return m==='GET'?recruiterPipeline(me,getP().org,url):m==='POST'?recruiterPipelineAction(me,getP().org,body):undefined;
if(at('/api/studio/:org/pipeline/:id/calendar')&&m==='GET')return pipelineCalendar(me,getP().id,false);
if(at('/api/studio/:org/clients')&&(m==='GET'||m==='POST'))return recruiterClients(me,getP().org,m,body);
if(at('/api/studio/:org/clients/:id')&&(m==='PATCH'||m==='DELETE'))return recruiterClients(me,getP().org,m,body,getP().id);
if(at('/api/studio/:org/searches')&&(m==='GET'||m==='POST'))return recruiterSearches(me,getP().org,m,body);
if(at('/api/studio/:org/searches/:id')&&m==='DELETE')return recruiterSearches(me,getP().org,m,body,getP().id);
return undefined;
}
const V_COND=['New','Used','Refurbished','Rental'],V_STAT=['active','draft','sold','paused'],V_EXP='9999-12-31T00:00:00.000Z';
const V_STAGES=['new','replied','quoted','won','lost'];
const vendorOrgSql="json_extract(data, '$.vendor.orgId')";
let vendorTablesFor=null;
async function ensureVendorTables(){
if(vendorTablesFor===ENV.DB)return;
for(const sql of[
`CREATE TABLE IF NOT EXISTS vendor_inquiries(id TEXT PRIMARY KEY,org_id TEXT NOT NULL,listing_id TEXT,user_id TEXT NOT NULL,username TEXT,kind TEXT NOT NULL,message TEXT,stage TEXT NOT NULL DEFAULT 'new',conversation_id TEXT,asker_state TEXT,created_at TEXT,updated_at TEXT)`,
`CREATE TABLE IF NOT EXISTS vendor_stats_daily(listing_id TEXT NOT NULL,day TEXT NOT NULL,org_id TEXT NOT NULL,views INTEGER NOT NULL DEFAULT 0,clicks INTEGER NOT NULL DEFAULT 0,inquiries INTEGER NOT NULL DEFAULT 0,saves INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(listing_id,day))`,
])await run(sql);
vendorTablesFor=ENV.DB;
}
async function vendorLocations(list){
const out=[];
for(const raw of(Array.isArray(list)?list:String(list||'').split(/[;\n]/)).slice(0,10)){
const m=typeof raw==='object'?[0,raw?.city,raw?.state]:String(raw).trim().match(/^(.+?),\s*([A-Za-z]{2})$/);
const city=clean(m?.[1],100),state=clean(m?.[2],2).toUpperCase();
if(!city||!US_STATES_SRV[state])continue;
const loc=await geocodePlace(city,state).catch(()=>null);
out.push({city,state,lat:loc?Math.round(loc.lat*100)/100:null,lng:loc?Math.round(loc.lng*100)/100:null});
}
return out;
}
const vDay=(n=0)=>new Date(Date.now()-n*864e5).toISOString().slice(0,10);
async function vendorCount(id,orgId,f){
try{await ensureStudioTables();await run(`INSERT INTO vendor_stats_daily(listing_id,day,org_id,${f})VALUES(?,?,?,1)ON CONFLICT(listing_id,day)DO UPDATE SET ${f}=${f}+1`,id,vDay(),orgId);}
catch(e){console.warn('vendor stat:',e?.message||e);}
}
function vendorListingFields(d){
if(!d?.vendor?.orgId)return{};
const deal=d.deal?.label&&(!d.deal.endsAt||d.deal.endsAt>now())?d.deal:null;
return{vendor:d.vendor,productKind:d.kind==='service'?'service':'product',stock:d.stock??null,warranty:d.warranty||'',serves:d.serves||'',
specSheetUrl:d.specSheetUrl||'',hasBuyLink:!!d.buyUrl,sku:d.sku||'',deal,sponsored:!!d.sponsored,quoteOnly:d.kind==='service'||!d.price};
}
async function vendorEnrich(items,me={}){
const ids=[...new Set(items.filter(i=>i?.vendor?.orgId).map(i=>i.vendor.orgId))];
if(!ids.length)return items;
await ensureStudioTables();
const byId=new Map((await all(`SELECT*FROM partner_orgs WHERE id IN(${ids.map(()=>'?').join(',')})`,...ids)).map(o=>[o.id,o]));
const prog=await programState('vendor');
return items.filter(i=>!i?.vendor?.orgId||byId.get(i.vendor.orgId)?.status==='active'||me.isAdmin).map(i=>{
const o=i?.vendor?.orgId&&byId.get(i.vendor.orgId);
if(!o)return i;
const od=parse(o.data);
return{...i,sponsored:!!i.sponsored&&partnerLimits(o,prog).sponsoredSlots>0,vendor:{orgId:o.id,name:o.name,slug:o.slug,verified:!!od.badges?.verified,
logoUrl:od.logoUrl||'',locations:(od.locations||[]).filter(l=>l.lat!=null)}};
});
}
async function vendorCountView(row,me){const o=parse(row.data).vendor?.orgId;if(o&&me.id!==row.seller_id)await vendorCount(row.id,o,'views');}
async function vendorCountSave(slug){
const id=listingIdFromSlug(slug),o=id&&parse((await one('SELECT data FROM listings WHERE id=?',id))?.data).vendor?.orgId;
if(o)await vendorCount(id,o,'saves');
}
async function vendorMayMessage(me,toId){
try{
await ensureStudioTables();
return!!(await one(`SELECT 1 AS y FROM vendor_inquiries i JOIN partner_orgs o ON o.id=i.org_id WHERE i.user_id=?1 AND o.status='active' AND(o.owner_id=?2 OR EXISTS(SELECT 1 FROM partner_members m WHERE m.org_id=o.id AND m.user_id=?2 AND m.removed_at IS NULL))`,toId,me.id));
}catch{return false;}
}
async function vendorSuspended(orgId){await run(`UPDATE listings SET data=json_set(data,'$.sponsored',json('false'))WHERE ${vendorOrgSql}=?`,orgId);}
function vendorInput(b,prev={}){
const d={...prev},has=k=>b[k]!=null,pick=(l,v,x)=>l.find(c=>c.toLowerCase()===String(v).trim().toLowerCase())||x;
for(const[k,n]of[['title',120],['brand',60],['model',80],['description',8000],['warranty',200],['serves',300],['sku',80]])if(has(k))d[k]=clean(String(b[k]).replace(/<[^>]*>/g,''),n);
for(const k of['buyUrl','specSheetUrl'])if(has(k))d[k]=/^https?:\/\/[^\s"'<>]{3,1000}$/i.test(String(b[k]).trim())?String(b[k]).trim():'';
if(has('category'))d.category=pick(LISTING_CATEGORIES,b.category,'Other');
if(has('condition'))d.condition=pick(V_COND,b.condition,'New');
if(has('kind'))d.kind=/^service$/i.test(b.kind)?'service':'product';
if(has('price')){const p=Number(String(b.price).replace(/[^\d.]/g,''));d.price=p>0&&p<=1e7?Math.round(p*100)/100:0;}
if(has('stock')){const n=Math.floor(Number(b.stock));d.stock=b.stock===''||!(n>=0)?null:Math.min(1e5,n);}
if(has('photos'))d.photos=[...new Set((Array.isArray(b.photos)?b.photos:String(b.photos).split(/[\s,|]+/)).map(u=>String(u||'').trim()).filter(u=>/^https:\/\/[^\s"'<>]{5,600}$/.test(u)))].slice(0,10);
if(has('pickup'))d.pickup=!!b.pickup;
if(has('deal')){
const label=clean(b.deal?.label,60),e=String(b.deal?.endsAt||''),end=e&&Date.parse(/^\d{4}-\d\d-\d\d$/.test(e)?`${e}T23:59:59Z`:e);
if(label&&e&&!(end>Date.now()))return{error:'Choose a future end date for the deal.'};
d.deal=label?{label,endsAt:end?new Date(end).toISOString():null}:null;
}
Object.assign(d,{kind:d.kind||'product',condition:d.condition||'New',photos:d.photos||[],category:d.category||'Other',ships:true});
if(!(d.title?.length>=3))return{error:'Give the product a title.'};
if(SPAM.test(`${d.title} ${d.description||''}`))return{error:'This looks like spam.'};
return{data:d};
}
const vLive=async(orgId,except='')=>(await one(`SELECT COUNT(*)AS n FROM listings WHERE ${vendorOrgSql}=? AND status='active' AND id!=?`,orgId,except)).n;
const vRow=async(orgId,id)=>{const r=await one('SELECT*FROM listings WHERE id=?',id);return r&&parse(r.data).vendor?.orgId===orgId?r:null;};
async function vSave(org,d,status,id){
const t=now(),od=parse(org.data);
if(status==='active'&&!d.publishedAt)d.publishedAt=t;
const{title,category,price,...rest}=d;
if(id)return run('UPDATE listings SET status=?,title=?,category=?,price=?,data=?,updated_at=? WHERE id=?',status,title,category,price||0,JSON.stringify(rest),t,id);
const loc=(od.locations||[]).find(l=>l.lat!=null)||{city:od.city||'',state:od.state||'',...(await listingLocation({city:od.city,state:od.state}))};
Object.assign(rest,{city:loc.city,state:loc.state,vendor:{orgId:org.id,name:org.name,slug:org.slug}});
const user=org.owner_username||(await one('SELECT username FROM profiles WHERE user_id=?',org.owner_id))?.username||'vendor';
id=newListingId();
await run(`INSERT INTO listings(id,seller_id,seller_username,status,visibility,category,title,price,data,lat,lng,created_at,updated_at,expires_at)VALUES(?,?,?,?,'public',?,?,?,?,?,?,?,?,?)`,id,org.owner_id,user,status,category,title,price||0,JSON.stringify(rest),loc.lat??null,loc.lng??null,t,t,V_EXP);
return id;
}
const vOut=async(id,me,stats)=>{const r=await one('SELECT*FROM listings WHERE id=?',id);return{...listingOut(r,me,false),mine:true,buyUrl:parse(r.data).buyUrl||'',stats};};
async function vendorProducts(me,a){
const rows=await all(`SELECT id FROM listings WHERE ${vendorOrgSql}=? AND status!='removed' ORDER BY updated_at DESC LIMIT 1000`,a.org.id);
const st=new Map((await all('SELECT listing_id,SUM(views)AS views,SUM(clicks)AS clicks,SUM(inquiries)AS inquiries,SUM(saves)AS saves FROM vendor_stats_daily WHERE org_id=? AND day>=? GROUP BY listing_id',a.org.id,vDay(6))).map(s=>[s.listing_id,s]));
const products=[];
for(const r of rows)products.push(await vOut(r.id,me,st.get(r.id)||{}));
return ok({products,limits:partnerLimits(a.org,a.prog),categories:LISTING_CATEGORIES,conditions:V_COND,feed:parse(a.org.data).feed||null});
}
async function vendorSaveProduct(me,a,id,body,quiet){
const row=id&&await vRow(a.org.id,id);
if(id&&!row)return fail('Product not found',404);
if(row?.status==='removed')return fail('Removed by a moderator.',403);
const{data:d,error}=vendorInput(body||{},row?{...parse(row.data),title:row.title,category:row.category,price:row.price}:{});
if(error)return fail(error);
const status=body.status===undefined?row?.status||'active':V_STAT.includes(body.status)?body.status:null;
if(!status)return fail('Unknown status.');
const lim=partnerLimits(a.org,a.prog);
if(status==='active'&&row?.status!=='active'&&(await vLive(a.org.id,id||''))>=lim.products)return fail(`Your plan allows ${lim.products} live products. Pause one or save a draft.`,409);
d.sponsored=!!(row&&(body.sponsored??d.sponsored));
if(body.sponsored&&(await one(`SELECT COUNT(*)AS n FROM listings WHERE ${vendorOrgSql}=? AND id!=? AND json_extract(data,'$.sponsored')=1`,a.org.id,id||'')).n>=lim.sponsoredSlots)
return fail(lim.sponsoredSlots?`You can sponsor up to ${lim.sponsoredSlots} products.`:'Sponsored products come with the Featured plan.',403);
const pid=row?(await vSave(a.org,d,status,id),id):await vSave(a.org,d,status);
if(!row&&!quiet)await audit(me,'vendor.product_create','listing',pid,d.title,{orgId:a.org.id});
return ok({product:await vOut(pid,me)},row?200:201);
}
async function vendorDeleteProduct(me,a,id){
const row=await vRow(a.org.id,id);
if(!row)return fail('Product not found',404);
await ENV.DB.batch([q('DELETE FROM listings WHERE id=?',id),q('DELETE FROM listing_reports WHERE listing_id=?',id)]);
await audit(me,'vendor.product_delete','listing',id,row.title,{orgId:a.org.id});
return ok({success:true});
}
async function vendorImport(me,a,body){
if(!Array.isArray(body.rows))return fail('Send the rows to import.');
const lim=partnerLimits(a.org,a.prog).products,res={created:0,updated:0,drafts:0,errors:[]};
let live=await vLive(a.org.id);
for(const[i,f]of body.rows.slice(0,200).entries()){
const prev=f?.sku&&await one(`SELECT id,status FROM listings WHERE ${vendorOrgSql}=? AND json_extract(data,'$.sku')=? AND status!='removed'`,a.org.id,clean(f.sku,80));
const status=prev?undefined:V_STAT.includes(f?.status)&&f.status!=='active'?f.status:live<lim?'active':'draft';
const r=await vendorSaveProduct(me,a,prev?.id||null,{...(f||{}),status},true);
if(r.status>=400){res.errors.push({row:i+1,error:(await r.json()).error});continue;}
if(prev)res.updated++;else{res.created++;if(status==='active')live++;else res.drafts++;}
}
if(body.source==='feed'){
const od=parse((await one('SELECT data FROM partner_orgs WHERE id=?',a.org.id))?.data);
if(od.feed){od.feed.lastRunAt=now();od.feed.lastResult={...res,errors:res.errors.length};await run('UPDATE partner_orgs SET data=? WHERE id=?',JSON.stringify(od),a.org.id);}
}
await audit(me,'vendor.import','partner_org',a.org.id,`${res.created} new, ${res.updated} updated`,{});
return ok(res);
}
async function vendorFeed(me,a,m,body){
const od=parse(a.org.data);
if(m==='PUT'){
const u=clean(body.url,1000);
if(u&&!/^https:\/\/[^\s"'<>]+$/i.test(u))return fail('Use an https:// link to a CSV or RSS file.');
od.feed=u?{url:u,lastRunAt:null,lastResult:null}:null;
await run('UPDATE partner_orgs SET data=? WHERE id=?',JSON.stringify(od),a.org.id);
return ok({feed:od.feed});
}
if(!od.feed?.url)return fail('Add a feed link first.',409);
try{
const r=await fetch(od.feed.url,{headers:{'User-Agent':'SurveyorScout/1.0 (vendor feed)'},signal:AbortSignal.timeout(12000)});
if(!r.ok)return fail(`The feed answered HTTP ${r.status}.`,502);
return ok({text:(await r.text()).slice(0,1500000)});
}catch(e){return fail(`Could not read the feed: ${String(e?.message||e).slice(0,120)}`,502);}
}
async function vendorHome(org,limits){
await ensureStudioTables();
const od=parse(org.data);
const c=await one(`SELECT SUM(status='active')AS live,SUM(status='draft')AS drafts FROM listings WHERE ${vendorOrgSql}=?`,org.id);
const s=await one('SELECT SUM(views)AS views,SUM(clicks)AS clicks,SUM(inquiries)AS inquiries,SUM(saves)AS saves FROM vendor_stats_daily WHERE org_id=? AND day>=?',org.id,vDay(6));
return{liveProducts:c?.live||0,drafts:c?.drafts||0,productLimit:limits.products,
newInquiries:(await one("SELECT COUNT(*)AS n FROM vendor_inquiries WHERE org_id=? AND stage='new'",org.id)).n,
week:s||{},feed:od.feed||null};
}
async function vendorInquiries(me,a){
const rows=await all('SELECT i.*,l.title FROM vendor_inquiries i LEFT JOIN listings l ON l.id=i.listing_id WHERE i.org_id=? ORDER BY i.created_at DESC LIMIT 300',a.org.id);
return ok({inquiries:rows.map(r=>({...r,slug:r.title?marketSlug(r.listing_id,r.title):''})),stages:V_STAGES});
}
async function vendorInquiry(me,a,id,m,body){
const inq=await one('SELECT i.*,l.title FROM vendor_inquiries i LEFT JOIN listings l ON l.id=i.listing_id WHERE i.id=? AND i.org_id=?',id,a.org.id);
if(!inq)return NF();
let stage=V_STAGES.includes(body.stage)?body.stage:inq.stage;
if(m==='POST'){
const res=await sendMessage(me,null,{to:inq.user_id,text:body.text,topic:`${a.org.name}: ${inq.title||''}`.slice(0,200)});
if(res.status>=400)return res;
if(stage==='new')stage='replied';
}else if(!V_STAGES.includes(body.stage))return fail('Choose a stage.');
await run('UPDATE vendor_inquiries SET stage=?,updated_at=? WHERE id=?',stage,now(),id);
return ok({success:true,stage});
}
async function vendorAsk(me,body){
if(!me.id)return fail('Sign in to contact the vendor.',401);
await ensureStudioTables();
const row=await one('SELECT*FROM listings WHERE id=?',clean(body.listingId,40)),d=parse(row?.data);
const org=row?.status==='active'&&d.vendor?.orgId&&await one("SELECT*FROM partner_orgs WHERE id=? AND status='active'",d.vendor.orgId);
if(!org)return fail('Product not found',404);
if(org.owner_id===me.id)return fail('This is your own product.');
const message=clean(body.message,2000),kind=body.kind==='quote'?'quote':'question',t=now(),id=uid('vinq');
if(message.length<2)return fail('Write a message first.');
const res=await sendMessage(me,null,{to:org.owner_id,text:`${kind==='quote'?'Quote request':'Question'} about "${row.title}":\n${message}`,topic:`${org.name}: ${row.title}`.slice(0,200)});
if(res.status>=400)return res;
const{conversationId}=await res.json();
await run(`INSERT INTO vendor_inquiries(id,org_id,listing_id,user_id,username,kind,message,stage,conversation_id,asker_state,created_at,updated_at)VALUES(?,?,?,?,?,?,?,'new',?,?,?,?)`,
id,org.id,row.id,me.id,me.username,kind,message,conversationId,clean(parse((await one('SELECT data FROM profiles WHERE user_id=?',me.id))?.data).state,2).toUpperCase(),t,t);
await vendorCount(row.id,org.id,'inquiries');
const team=(await all('SELECT user_id FROM partner_members WHERE org_id=? AND removed_at IS NULL',org.id)).map(r=>r.user_id);
await notify(team.filter(u=>u!==me.id&&u!==org.owner_id),`New ${kind==='quote'?'quote request':'question'}: ${row.title}`.slice(0,200),message.slice(0,200),'/studio/vendor?tab=inquiries',`vinq:${id}`);
return ok({inquiry:{id,stage:'new'},conversationId},201);
}
async function vendorClick(id){
const row=await one('SELECT*FROM listings WHERE id=?',clean(id,40)),d=parse(row?.data);
if(!d.buyUrl||!['active','sold'].includes(row.status)||!(await one("SELECT 1 AS y FROM partner_orgs WHERE id=? AND status='active'",d.vendor?.orgId||'')))return NF();
let u;try{u=new URL(d.buyUrl);}catch{return NF();}
u.searchParams.set('utm_source','surveyorscout');u.searchParams.set('utm_medium','marketplace');
await vendorCount(row.id,d.vendor.orgId,'clicks');
return new Response(null,{status:302,headers:{Location:u.href,'Cache-Control':'no-store'}});
}
async function vendorPublic(me,slug){
await ensureStudioTables();
const org=await one("SELECT*FROM partner_orgs WHERE slug=? AND kind='vendor'",clean(slug,120));
if(!org||(org.status!=='active'&&!me.isAdmin))return fail('Vendor not found',404);
const rows=await all(`SELECT*FROM listings WHERE ${vendorOrgSql}=? AND status='active' ORDER BY json_extract(data,'$.sponsored')DESC,updated_at DESC LIMIT 200`,org.id);
const isMember=!!me.id&&!!(await one('SELECT 1 AS y FROM partner_members WHERE org_id=? AND user_id=? AND removed_at IS NULL',org.id,me.id));
return ok({vendor:{...partnerOrgOut(org),isMember},products:await vendorEnrich(rows.map(r=>listingOut(r,me,true)),me)});
}
async function vendorBooths(url){
await ensureStudioTables();
const ev=clean(url.searchParams.get('event'),120),booths=[];
if(ev)for(const r of await all("SELECT name,slug,data FROM partner_orgs WHERE kind='vendor' AND status='active' AND data LIKE ? LIMIT 200",`%${ev.replace(/[%_]/g,'')}%`)){
const d=parse(r.data);
for(const b of d.booths||[])if(b.eventId===ev)booths.push({vendor:r.name,slug:r.slug,logoUrl:d.logoUrl||'',booth:b.booth||'',note:b.note||''});
}
return ok({booths});
}
async function vendorStudioRoute(me,m,url,body,at,getP){
if(at('/api/vendors/booths')&&m==='GET')return vendorBooths(url);
if(at('/api/vendors/inquiries')&&m==='POST')return vendorAsk(me,body);
if(at('/api/vendors/click/:id')&&m==='GET')return vendorClick(getP().id);
if(at('/api/vendors/:slug')&&m==='GET')return vendorPublic(me,getP().slug);
const path=url.pathname.replace(/\/+$/,'');
if(!/^\/api\/studio\/[^/]+\/(products|inquiries|feed)/.test(path))return undefined;
const a=await studioGate(me,decodeURIComponent(path.split('/')[3]),'vendor');
if(a.res)return a.res;
if(at('/api/studio/:org/products'))return m==='GET'?vendorProducts(me,a):m==='POST'?vendorSaveProduct(me,a,null,body):undefined;
if(at('/api/studio/:org/products/import')&&m==='POST')return vendorImport(me,a,body);
if(at('/api/studio/:org/products/:id'))return m==='PATCH'?vendorSaveProduct(me,a,getP().id,body):m==='DELETE'?vendorDeleteProduct(me,a,getP().id):undefined;
if(at('/api/studio/:org/feed')&&(m==='PUT'||m==='GET'))return vendorFeed(me,a,m,body);
if(at('/api/studio/:org/inquiries')&&m==='GET')return vendorInquiries(me,a);
if(at('/api/studio/:org/inquiries/:id')&&m==='PATCH')return vendorInquiry(me,a,getP().id,m,body);
if(at('/api/studio/:org/inquiries/:id/reply')&&m==='POST')return vendorInquiry(me,a,getP().id,m,body);
return undefined;
}
