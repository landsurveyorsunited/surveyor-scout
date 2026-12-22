// Jobs board v2 acceptance checks: in-memory database, staging fixtures, mocked geocoder and notifications.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-jobs.json',import.meta.url),'utf8'));
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  const hit=fx.places[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
  return new Response(JSON.stringify(hit?[{lat:String(hit[0]),lon:String(hit[1])}]:[]),{status:200});
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];let failNext=0;
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(failNext>0){failNext--;throw new Error('delivery failed');}
      // The platform drops repeats of an idempotency key; record what a person would actually receive.
      if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const t='2026-01-01T00:00:00.000Z';
  for(const c of fx.companies){
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner,c.owner,JSON.stringify(c.data),t,t);
    db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
    db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);
  }
  for(const o of fx.offices)db.prepare('INSERT INTO org_offices(id,company_id,label,city,state,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?,?)').run(o.id,o.company,o.label,o.city,o.state,'staging-fixture',t,t);
  for(const u of ['texowner','scowner','otherowner','seeker','applicant'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,t);
  return {db,request,sent,failOnce:(n=1)=>{failNext=n;}};
}
const LONG='Lead a two-person field crew on boundary, topographic and construction staking projects across the region. Company truck provided.';
const partyChief=(office,extra={})=>({title:'Party Chief',description:LONG,roleFamily:'party_chief',seniority:'mid',workStyle:'field',reportingOfficeId:office,
  projectTypes:['boundary','construction'],equipment:['Trimble S7','R12i'],software:['Trimble Access'],travel:{level:'occasional',percent:10},
  compensation:{type:'hourly',min:26,max:34},credentials:[],employmentType:'Full-time',...extra});
async function publish(request,firm,owner,body){
  const r=await request(`/api/org/${firm}/jobs`,'POST',body,owner);
  assert.equal(r.status,200,JSON.stringify(r.body));
  const p=await request(`/api/jobs/${r.body.job.id}/transition`,'POST',{action:'publish'},owner);
  assert.equal(p.status,200,JSON.stringify(p.body));
  return r.body.job.id;
}

test('a Texas office publishes a role linked to its company, through the enforced lifecycle',async()=>{
  const {db,request}=harness();
  let r=await request('/api/org/stg-tx/jobs','POST',{title:'Instrument Operator',roleFamily:'instrument_operator',reportingOfficeId:'off-tx-houston'},'texowner');
  assert.equal(r.status,200);
  const id=r.body.job.id;
  assert.equal(r.body.job.organizationId,'stg-tx');assert.equal(r.body.job.status,'draft');
  assert.ok(r.body.problems.length>0);
  // Review rules block an incomplete listing.
  r=await request(`/api/jobs/${id}/transition`,'POST',{action:'publish'},'texowner');
  assert.equal(r.status,422);assert.ok(r.body.problems.some(p=>/80 characters/.test(p)));
  // Unknown values stay unknown rather than being guessed.
  r=await request(`/api/jobs/${id}`,'PATCH',{description:LONG,workStyle:'field',compensation:{type:'unknown'},credentials:[{kind:'SIT',jurisdiction:'TX',requirement:'obtainable_after_hire'}]},'texowner');
  assert.equal(r.status,200);
  assert.equal(JSON.parse(db.prepare('SELECT data FROM jobs WHERE id=?').get(id).data).seniority,undefined);
  // Other firms and strangers cannot touch it; another firm's office cannot be attached.
  assert.equal((await request(`/api/jobs/${id}`,'PATCH',{title:'Hijack'},'otherowner')).status,403);
  assert.equal((await request(`/api/jobs/${id}/transition`,'POST',{action:'publish'},'otherowner')).status,403);
  assert.equal((await request(`/api/jobs/${id}`,'PATCH',{reportingOfficeId:'off-other-austin'},'texowner')).status,403);
  assert.equal((await request('/api/org/stg-tx/jobs','POST',{title:'X'},'otherowner')).status,403);
  assert.equal((await request(`/api/jobs/${id}/transition`,'POST',{action:'fill'},'texowner')).status,409);
  assert.equal((await request(`/api/jobs/${id}/preview`,'GET',undefined,'texowner')).body.job.reportingOffice.city,'Houston');
  r=await request(`/api/jobs/${id}/transition`,'POST',{action:'publish'},'texowner');
  assert.equal(r.status,200,JSON.stringify(r.body));
  const board=(await request('/api/jobs')).body.jobs;
  const live=board.find(j=>j.id===id);
  assert.equal(live.organizationId,'stg-tx');assert.equal(live.companySlug,'staging-gulf-plains');
  assert.equal(live.sourcing.kind,'native');assert.match(live.freshness.label,/Posted today/);
  assert.equal(live.compensation.type,'unknown');
  assert.ok((await request('/api/companies/stg-tx')).body.company.jobs.some(j=>j.id===id));
  // Pause hides it, resume restores it, renew extends it, fill ends it.
  await request(`/api/jobs/${id}/transition`,'POST',{action:'pause'},'texowner');
  assert.ok(!(await request('/api/jobs')).body.jobs.some(j=>j.id===id));
  await request(`/api/jobs/${id}/transition`,'POST',{action:'resume'},'texowner');
  const before=JSON.parse(db.prepare('SELECT data FROM jobs WHERE id=?').get(id).data).expiresAt;
  r=await request(`/api/jobs/${id}/transition`,'POST',{action:'renew'},'texowner');
  assert.ok(r.body.job.expiresAt>before);assert.ok(r.body.job.renewedAt);
  await request(`/api/jobs/${id}/transition`,'POST',{action:'fill'},'texowner');
  assert.ok(!(await request('/api/jobs')).body.jobs.some(j=>j.id===id));
  assert.equal((await request(`/api/jobs/${id}/transition`,'POST',{action:'resume'},'texowner')).status,409);
});

test('a Charlotte seeker sees an eligible South Carolina opening in their radius, with reasons',async()=>{
  const {request,sent}=harness();
  // Opt in first, so new openings are evaluated for alerts.
  let r=await request('/api/seeker/preferences','PUT',{preferences:{home:{label:'Charlotte, NC'},radius:50,roleFamilies:['party_chief'],seniority:'mid',workStyles:['field'],credentials:[]},
    consent:{recommendations:true,alerts:true}},'seeker');
  assert.equal(r.status,200);assert.equal(r.body.preferences.home.state,'NC');
  const chief=await publish(request,'stg-sc','scowner',partyChief('off-sc-rockhill'));
  const pls=await publish(request,'stg-sc','scowner',partyChief('off-sc-rockhill',{title:'Project Surveyor',roleFamily:'project_surveyor',credentials:[{kind:'PLS',jurisdiction:'SC',requirement:'required_at_start'}]}));
  const far=await publish(request,'stg-sc','scowner',partyChief('off-sc-greenville'));
  // Public radius search crosses the state line and leaves out the far office.
  r=await request('/api/jobs/search?near=Charlotte,%20NC&radius=50');
  const ids=r.body.jobs.map(j=>j.id);
  assert.ok(ids.includes(chief)&&ids.includes(pls));assert.ok(!ids.includes(far));
  const hit=r.body.jobs.find(j=>j.id===chief);
  assert.equal(hit.crossState,true);assert.ok(hit.distanceMiles>15&&hit.distanceMiles<35);
  assert.equal((await request('/api/jobs/search?near=Charlotte,%20NC&radius=50&minPay=40&payType=hourly')).body.jobs.length,0);
  assert.equal((await request('/api/jobs/search?near=Nowhere')).status,422);
  // Recommendations: the party chief role (no license required) is eligible, the PLS-required role is not.
  r=await request('/api/seeker/recommendations','GET',undefined,'seeker');
  const rec=r.body.recommendations.find(x=>x.job.id===chief);
  assert.ok(rec,'party chief job recommended');
  const codes=rec.reasons.map(x=>x.code);
  for(const c of ['ROLE_MATCH','WITHIN_RADIUS','CROSS_STATE','NO_CREDENTIAL_REQUIRED_AT_START','WORK_STYLE_MATCH'])assert.ok(codes.includes(c),c);
  assert.equal(rec.version,'reco-v1');assert.ok(rec.score>=60);
  assert.ok(!r.body.recommendations.some(x=>x.job.id===pls));
  assert.ok(!r.body.recommendations.some(x=>x.job.id===far));
  // Unknown credentials are not treated as missing ones.
  await request('/api/seeker/preferences','PUT',{preferences:{credentials:null}},'seeker');
  r=await request('/api/seeker/recommendations','GET',undefined,'seeker');
  assert.ok(r.body.recommendations.some(x=>x.job.id===pls));
  // One alert per matching job, delivered once.
  assert.equal(sent.filter(n=>n.idempotencyKey===`match:${chief}:seeker`).length,1);
  // Withdrawing consent applies at once.
  await request('/api/seeker/preferences','PUT',{consent:{recommendations:false}},'seeker');
  r=await request('/api/seeker/recommendations','GET',undefined,'seeker');
  assert.equal(r.body.consent,false);assert.equal(r.body.recommendations.length,0);
});

test('closing a job removes it from recommendations and stops pending alerts',async()=>{
  const {db,request,sent,failOnce}=harness();
  await request('/api/seeker/preferences','PUT',{preferences:{home:{label:'Charlotte, NC'},radius:50,roleFamilies:['party_chief'],seniority:'mid',workStyles:['field'],credentials:[]},consent:{recommendations:true,alerts:true}},'seeker');
  failOnce(1); // the first delivery attempt fails, so the alert stays queued
  const id=await publish(request,'stg-sc','scowner',partyChief('off-sc-rockhill'));
  assert.equal(db.prepare('SELECT status FROM notification_outbox WHERE id=?').get(`match:${id}:seeker`).status,'pending');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM job_recommendations WHERE job_id=?').get(id).n,1);
  await request(`/api/jobs/${id}/transition`,'POST',{action:'close'},'scowner');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM job_recommendations WHERE job_id=?').get(id).n,0);
  assert.equal(db.prepare('SELECT status FROM notification_outbox WHERE id=?').get(`match:${id}:seeker`).status,'cancelled');
  await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(sent.filter(n=>n.idempotencyKey===`match:${id}:seeker`).length,0);
  // A job that expires without an event is cleaned up by reconciliation.
  const id2=await publish(request,'stg-sc','scowner',partyChief('off-sc-rockhill',{title:'Party Chief II'}));
  const d=JSON.parse(db.prepare('SELECT data FROM jobs WHERE id=?').get(id2).data);d.expiresAt='2000-01-01T00:00:00.000Z';
  db.prepare('UPDATE jobs SET data=? WHERE id=?').run(JSON.stringify(d),id2);
  await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM job_recommendations WHERE job_id=?').get(id2).n,0);
});

test('retrying an application or a delivery produces no duplicate',async()=>{
  const {db,request,sent,failOnce}=harness();
  const id=await publish(request,'stg-sc','scowner',partyChief('off-sc-rockhill'));
  const body={name:'Ada Applicant',email:'ada@example.test',coverLetter:'Ten years on a field crew.',idempotencyKey:'attempt-1',
    resume:{name:'resume.txt',dataUrl:'data:text/plain;base64,cmVzdW1l'},attachments:[{name:'sit.pdf',dataUrl:'data:application/pdf;base64,JVBERi0='}]};
  failOnce(2); // the firm-owner notice and then the receipt both fail on the first try
  const first=await request(`/api/jobs/${id}/apply`,'POST',body,'applicant');
  assert.equal(first.status,200);assert.match(first.body.receipt.number,/^SS-/);
  const again=await request(`/api/jobs/${id}/apply`,'POST',body,'applicant');
  assert.equal(again.status,200);assert.equal(again.body.duplicate,true);assert.equal(again.body.application.id,first.body.application.id);
  assert.equal((await request(`/api/jobs/${id}/apply`,'POST',{...body,idempotencyKey:'other'},'applicant')).status,409);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM applications WHERE job_id=?').get(id).n,1);
  // Attachments are private to the applicant and the hiring firm.
  const att=again.body.application.attachments[0].url;
  assert.equal((await request(att,'GET',undefined,'applicant')).status,200,'applicant');
  assert.equal((await request(att,'GET',undefined,'scowner')).status,200,'firm');
  assert.equal((await request(att,'GET',undefined,'otherowner')).status,403);
  // Delivery retries: the failed receipt is retried by maintenance and arrives exactly once.
  const key=`receipt:${first.body.application.id}`;
  assert.equal(sent.filter(n=>n.idempotencyKey===key).length,0);
  await request('/api/maintenance/run','POST',{},'admin');
  await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(sent.filter(n=>n.idempotencyKey===key).length,1);
  assert.equal(db.prepare('SELECT status FROM notification_outbox WHERE id=?').get(key).status,'sent');
  // The applicant sees the employer's review state; recommendations never enter the employer's view.
  await request(`/api/applications/${first.body.application.id}`,'PATCH',{status:'Screening'},'scowner');
  assert.equal((await request('/api/applications/mine','GET',undefined,'applicant')).body.applications[0].status,'Screening');
  const employerView=JSON.stringify((await request('/api/companies/stg-sc/applications','GET',undefined,'scowner')).body);
  assert.doesNotMatch(employerView,/reco-v1|ROLE_MATCH/);
  // Imported jobs are labelled and never take native applications.
  db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES ('job-feed-x','system:feed','stg-sc',?,?,?)")
    .run(JSON.stringify({title:'Rodman',description:'x',location:'Rock Hill, SC',status:'active',imported:true,applyUrl:'https://example.test/job',source:{sourceName:'Example Board'},expiresAt:'2099-01-01'}),'2026-01-01','2026-01-01');
  const imported=(await request('/api/jobs')).body.jobs.find(j=>j.id==='job-feed-x');
  assert.equal(imported.sourcing.kind,'imported');assert.equal(imported.sourcing.externalApply,true);assert.equal(imported.applyUrl,'https://example.test/job');
  assert.equal((await request('/api/jobs/job-feed-x/apply','POST',body,'seeker')).status,409);
});
