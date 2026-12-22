// Organizations with branches: onboarding to activation, office-scoped staff, coverage tools, evidence and operator tools.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-branches.json',import.meta.url),'utf8'));
globalThis.fetch=async()=>new Response('[]',{status:200}); // geocoders find nothing: offices keep listing coordinates

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(){return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data,headers:r.headers};
  }
  const t='2026-01-01T00:00:00.000Z';
  for(const c of fx.companies){
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner||null,c.owner||null,JSON.stringify(c.data),t,t);
    if(c.owner){db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
      db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);}
  }
  for(const o of fx.offices)db.prepare("INSERT INTO org_offices(id,company_id,label,street,city,state,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,?,0,'staging-fixture',?,?)").run(o.id,o.company,o.label,o.street,o.city,o.state,t,t);
  for(const u of [...fx.staff,'txowner','flo','applicant','neighbor'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,t);
  // Staff joined as plain recruiters (the existing invitation flow); the owner then assigns roles and offices.
  for(const u of fx.staff){db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-txorg',?,'recruiter',?)").run(u,t);
    db.prepare("INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,'stg-txorg',?,?)").run(`p-${u}`,u,t);}
  return {db,request};
}
const LONG='Run a two-person crew on boundary and topographic surveys in the metro area. Truck, equipment and continuing education provided.';
const job=(office,title)=>({title,description:LONG,roleFamily:'party_chief',workStyle:'field',reportingOfficeId:office,compensation:{type:'hourly',min:28,max:36},credentials:[],seniority:'mid'});

test('a Florida owner finds or adds a firm, resumes after sign-in, declares coverage and drafts a job',async()=>{
  const {request}=harness();
  assert.equal((await request('/api/org/search?q=Sunshine%20Coast%20Survey&state=FL')).body.results.length,0);
  assert.equal((await request('/api/onboarding/draft','PUT',{draft:{step:'details'}})).status,401); // device-only until sign-in
  const draft={intent:'job',outcome:'create',step:'details',form:{name:'Sunshine Coast Survey',city:'Sarasota',state:'FL'},updatedAt:new Date().toISOString()};
  assert.equal((await request('/api/onboarding/draft','PUT',{draft},'flo')).status,200);
  assert.equal((await request('/api/onboarding/draft','GET',undefined,'flo')).body.draft.intent,'job');
  let r=await request('/api/onboarding/listing','POST',{name:'Sunshine Coast Survey',address:{street:'10 Bay Rd',city:'Sarasota',state:'FL',zip:'34236'},phone:'941-555-0100',contactName:'Flo',attest:true,licenseNumber:'LB 8123',services:'Boundary, Fence staking'},'flo');
  assert.equal(r.status,200);
  const firm=r.body.company.id;
  // Under review: a draft job can be prepared, and the steps before publication are listed.
  let ws=(await request(`/api/org/${firm}`,'GET',undefined,'flo')).body;
  assert.equal(ws.access.role,'draft_creator');
  assert.ok(ws.beforePublication.some(s=>s.step==='Listing review'&&s.status==='waiting'));
  assert.ok(ws.beforePublication.some(s=>s.step==='License check'&&s.status==='waiting'));
  assert.equal(ws.checklist,null);
  assert.equal((await request(`/api/org/${firm}/job-drafts`,'POST',{title:'Party Chief'},'flo')).status,200);
  const item=(await request('/api/moderation','GET',undefined,'admin')).body.items.find(i=>i.companyId===firm);
  await request(`/api/moderation/${item.id}`,'POST',{decision:'approve'},'admin');
  // Approved: activation checklist.
  ws=(await request(`/api/org/${firm}`,'GET',undefined,'flo')).body;
  assert.equal(ws.access.role,'owner');
  assert.deepEqual(ws.checklist.map(s=>s.done),[false,false,false,false]);
  const office=ws.offices[0].id;
  r=await request(`/api/org/${firm}/coverage`,'PUT',{areas:[{kind:'county',state:'FL',county:'Sarasota',officeId:office},{kind:'zip',zip:'34236',state:'FL'},{kind:'county',state:'FL',county:'Manatee',service:'fence'}]},'flo');
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.coverage.find(c=>c.county==='Manatee').service,'fence');
  await request(`/api/org/${firm}/intake`,'PUT',{status:'accepting',acceptingProjects:['boundary','fence']},'flo');
  await request(`/api/org/${firm}/activation`,'POST',{step:'details'},'flo');
  await request(`/api/org/${firm}/activation`,'POST',{step:'preview'},'flo');
  ws=(await request(`/api/org/${firm}`,'GET',undefined,'flo')).body;
  assert.deepEqual(ws.checklist.map(s=>s.done),[true,true,true,true]);
  const ex=(await request(`/api/org/${firm}/coverage/preview`,'GET',undefined,'flo')).body.examples;
  assert.ok(ex.some(e=>e.search==='Sarasota County, FL'&&e.group==='covered'));
  assert.ok(ex.some(e=>e.search==='Manatee County, FL'&&/fence/.test(e.label)));
  // Job draft from the dashboard: organization and reporting office prefilled.
  r=await request(`/api/org/${firm}/jobs`,'POST',{title:'Survey Party Chief',reportingOfficeId:office},'flo');
  assert.equal(r.status,200);assert.equal(r.body.job.organizationId,firm);assert.equal(r.body.job.reportingOfficeId,office);
  // Public page shows ownership, firm registration and individual licenses separately, and what is missing.
  const page=(await request(`/api/firms/${firm}/page`)).body;
  assert.equal(page.evidence.ownership.status,'managed');
  assert.equal(page.evidence.firmRegistration[0].kind,'firm_authorization');assert.equal(page.evidence.firmRegistration[0].jurisdiction,'FL');
  assert.ok(page.evidence.firmRegistration[0].source&&page.evidence.firmRegistration[0].evidenceLabel);
  assert.ok(page.evidence.missing.some(m=>m.kind==='individual_license'));
});

test('a Texas organization runs two branches with separate recruiters; one branch cannot touch the other',async()=>{
  const {request}=harness();
  // Only the owner assigns roles and offices; offices must belong to the organization.
  assert.equal((await request('/api/org/stg-txorg/staff/recA','PUT',{role:'branch_recruiter',officeIds:['off-hou']},'recB')).status,403);
  assert.equal((await request('/api/org/stg-txorg/staff/recA','PUT',{role:'branch_recruiter',officeIds:[]},'txowner')).status,400);
  assert.equal((await request('/api/org/stg-txorg/staff/recA','PUT',{role:'branch_recruiter',officeIds:['off-old']},'txowner')).status,403);
  for(const [u,role,offices] of [['recA','branch_recruiter',['off-hou']],['recB','branch_recruiter',['off-dal']],['quotes','quote_handler',[]],['mod','moderator',[]]])
    assert.equal((await request(`/api/org/stg-txorg/staff/${u}`,'PUT',{role,officeIds:offices},'txowner')).status,200);
  const staff=(await request('/api/org/stg-txorg/staff','GET',undefined,'txowner')).body.staff;
  assert.deepEqual(staff.find(s=>s.userId==='recA').officeIds,['off-hou']);
  // Each recruiter posts at their own branch only.
  let r=await request('/api/org/stg-txorg/jobs','POST',job('off-hou','Houston Party Chief'),'recA');assert.equal(r.status,200);
  const hou=r.body.job.id;
  assert.equal((await request('/api/org/stg-txorg/jobs','POST',job('off-dal','Sneaky Dallas role'),'recA')).status,403);
  assert.equal((await request('/api/companies/stg-txorg/jobs','POST',{title:'X',description:'y',location:'Dallas, TX'},'recA')).status,403);
  r=await request('/api/org/stg-txorg/jobs','POST',job('off-dal','Dallas Party Chief'),'recB');assert.equal(r.status,200);
  const dal=r.body.job.id;
  assert.equal((await request(`/api/jobs/${hou}/transition`,'POST',{action:'publish'},'recA')).status,200);
  assert.equal((await request(`/api/jobs/${dal}/transition`,'POST',{action:'publish'},'recB')).status,200);
  // Cross-branch edits are refused, including moving a job into the other branch.
  assert.equal((await request(`/api/jobs/${dal}`,'PATCH',{title:'Taken over'},'recA')).status,403);
  assert.equal((await request(`/api/jobs/${dal}/transition`,'POST',{action:'pause'},'recA')).status,403);
  assert.equal((await request(`/api/jobs/${dal}/preview`,'GET',undefined,'recA')).status,403);
  assert.equal((await request(`/api/jobs/${hou}`,'PATCH',{reportingOfficeId:'off-dal'},'recA')).status,403);
  assert.deepEqual((await request('/api/org/stg-txorg/jobs','GET',undefined,'recA')).body.jobs.map(j=>j.title),['Houston Party Chief']);
  // Applicants: each recruiter sees only their branch.
  for(const id of [hou,dal])assert.equal((await request(`/api/jobs/${id}/apply`,'POST',{name:'Ann',email:'ann@example.test',idempotencyKey:id,resume:{name:'r.txt',dataUrl:'data:text/plain;base64,cmVzdW1l'}},'applicant')).status,200);
  const appsA=(await request('/api/companies/stg-txorg/applications','GET',undefined,'recA')).body.applications;
  assert.deepEqual(appsA.map(a=>a.jobId),[hou]);
  const appsOwner=(await request('/api/companies/stg-txorg/applications','GET',undefined,'txowner')).body.applications;
  const dalApp=appsOwner.find(a=>a.jobId===dal);
  assert.equal((await request(`/api/applications/${dalApp.id}`,'PATCH',{status:'Screening'},'recA')).status,403);
  assert.equal((await request(dalApp.resumeDataUrl,'GET',undefined,'recA')).status,403);
  assert.equal((await request(dalApp.resumeDataUrl,'GET',undefined,'recB')).status,200);
  // Other roles: quote handlers handle quotes, moderators edit the profile; neither posts jobs. Branch recruiters cannot edit offices or coverage.
  assert.equal((await request('/api/org/stg-txorg/inquiries','GET',undefined,'quotes')).status,200);
  assert.equal((await request('/api/org/stg-txorg/inquiries','GET',undefined,'recA')).status,403);
  assert.equal((await request('/api/org/stg-txorg/jobs','POST',job('off-hou','X'),'quotes')).status,403);
  assert.equal((await request('/api/org/stg-txorg/jobs','POST',job('off-hou','X'),'mod')).status,403);
  assert.equal((await request('/api/org/stg-txorg/profile','PATCH',{description:'Moderated text'},'mod')).status,200);
  assert.equal((await request('/api/org/stg-txorg/offices/off-dal','PATCH',{label:'Mine now'},'recA')).status,403);
  assert.equal((await request('/api/org/stg-txorg/coverage','PUT',{areas:[]},'recA')).status,403);
  // Coverage per branch, copied from one branch to the other.
  await request('/api/org/stg-txorg/coverage','PUT',{areas:[{kind:'county',state:'TX',county:'Harris',officeId:'off-hou'},{kind:'zip',zip:'77002',state:'TX',officeId:'off-hou'}]},'txowner');
  r=await request('/api/org/stg-txorg/coverage/copy','POST',{fromOfficeId:'off-hou',toOfficeId:'off-dal'},'txowner');
  assert.equal(r.body.copied,2);
  assert.equal((await request('/api/org/stg-txorg/coverage/copy','POST',{fromOfficeId:'off-hou',toOfficeId:'off-dal'},'txowner')).body.copied,0);
  // Careers on the public page: active linked jobs, each leading back to this company.
  const page=(await request('/api/firms/staging-lone-star-geomatics/page')).body;
  assert.deepEqual(page.careers.jobs.map(j=>j.title).sort(),['Dallas Party Chief','Houston Party Chief']);
  const board=(await request('/api/jobs')).body.jobs;
  assert.ok(board.filter(j=>[hou,dal].includes(j.id)).every(j=>j.organizationId==='stg-txorg'&&j.companySlug==='staging-lone-star-geomatics'));
  assert.equal(board.find(j=>j.id===hou).reportingOffice.label,'Houston branch');
});

test('old company links resolve after a merge and after reversing it; operator tools are reversible',async()=>{
  const {db,request}=harness();
  db.prepare("INSERT INTO org_aliases(alias,company_id,kind,created_at) VALUES ('lone-star-legacy-slug','stg-old','previous-slug','2026-01-01')").run();
  assert.equal((await request('/api/admin/companies/merge','POST',{fromId:'stg-old',toId:'stg-txorg',reason:'Same firm'},'txowner')).status,403);
  let r=await request('/api/admin/companies/merge','POST',{fromId:'stg-old',toId:'stg-txorg',reason:'Same firm listed twice'},'admin');
  assert.equal(r.status,200);
  const mergeId=r.body.mergeId;
  for(const key of ['stg-old','staging-lone-star-old','lone-star-legacy-slug'])assert.equal((await request(`/api/companies/${key}`)).body.company.id,'stg-txorg',key);
  const pub=await request('/api/public/surveyor/staging-lone-star-old');
  assert.equal(pub.status,301);assert.equal(pub.headers.get('location'),'staging-lone-star-geomatics');
  assert.equal(db.prepare("SELECT company_id FROM org_offices WHERE id='off-old'").get().company_id,'stg-txorg');
  assert.equal((await request(`/api/admin/merges/${mergeId}/reverse`,'POST',{reason:'Different firms after all'},'admin')).status,200);
  for(const key of ['stg-old','staging-lone-star-old','lone-star-legacy-slug'])assert.equal((await request(`/api/companies/${key}`)).body.company.id,'stg-old',key);
  assert.equal(db.prepare("SELECT company_id FROM org_offices WHERE id='off-old'").get().company_id,'stg-old');
  // Duplicate offices are found and merged reversibly; coverage follows the kept office.
  await request('/api/org/stg-txorg/coverage','PUT',{areas:[{kind:'county',state:'TX',county:'Dallas',officeId:'off-dal-dup'}]},'txowner');
  let health=(await request('/api/admin/org-health','GET',undefined,'admin')).body;
  assert.ok(health.duplicateOffices.some(g=>g.offices.map(o=>o.id).sort().join()==='off-dal,off-dal-dup'));
  r=await request('/api/admin/offices/merge','POST',{keepId:'off-dal',dropId:'off-dal-dup',reason:'Same address'},'admin');
  assert.equal(db.prepare("SELECT office_id FROM org_coverage WHERE county='Dallas'").get().office_id,'off-dal');
  await request(`/api/admin/merges/${r.body.mergeId}/reverse`,'POST',{reason:'Two suites'},'admin');
  assert.ok(db.prepare("SELECT id FROM org_offices WHERE id='off-dal-dup'").get());
  assert.equal(db.prepare("SELECT office_id FROM org_coverage WHERE county='Dallas'").get().office_id,'off-dal-dup');
  // Disputed claim: revoke ownership, then reinstate exactly.
  assert.equal((await request('/api/firms/stg-txorg/dispute','POST',{reason:'This is my company, not theirs.'},'neighbor')).status,200);
  health=(await request('/api/admin/org-health','GET',undefined,'admin')).body;
  const dispute=health.disputes[0];
  assert.equal((await request(`/api/admin/disputes/${dispute.id}`,'POST',{decision:'revoke',reason:'Owner could not show records'},'admin')).status,200);
  assert.equal(db.prepare("SELECT owner_id FROM companies WHERE id='stg-txorg'").get().owner_id,null);
  assert.equal((await request('/api/org/stg-txorg','GET',undefined,'recA')).status,403);
  assert.equal((await request(`/api/admin/disputes/${dispute.id}`,'POST',{decision:'reverse',reason:'Records arrived'},'admin')).status,200);
  assert.equal(db.prepare("SELECT owner_id FROM companies WHERE id='stg-txorg'").get().owner_id,'txowner');
  // Stale contact details are flagged publicly until the owner confirms them.
  await request('/api/admin/companies/stg-txorg/contact','POST',{stale:true},'admin');
  assert.equal((await request('/api/firms/stg-txorg/page')).body.evidence.contact.stale,true);
  await request('/api/org/stg-txorg/activation','POST',{step:'details'},'txowner');
  assert.equal((await request('/api/firms/stg-txorg/page')).body.evidence.contact.stale,false);
});
