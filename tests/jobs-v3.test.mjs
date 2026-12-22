// Jobs board extensions: filters, credential timing, reasons and unknowns, deal-breakers, digests, replay safety, clicks.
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
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){sent.push(n);return {delivered:1};}}}; // records every call, so duplicates would show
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
  }
  for(const o of fx.offices)db.prepare('INSERT INTO org_offices(id,company_id,label,city,state,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?,?)').run(o.id,o.company,o.label,o.city,o.state,'staging-fixture',t,t);
  return {db,request,sent};
}
const LONG='Lead a two-person field crew on boundary, topographic and construction staking projects across the region. Company truck provided.';
const role=(office,extra={})=>({title:'Party Chief',description:LONG,roleFamily:'party_chief',seniority:'mid',workStyle:'field',reportingOfficeId:office,projectTypes:['boundary'],
  equipment:['Trimble S7'],software:['Civil 3D'],travel:{level:'occasional',overnight:false},compensation:{type:'hourly',min:26,max:34},credentials:[],...extra});
async function publish(request,body){
  const r=await request('/api/org/stg-sc/jobs','POST',body,'scowner');assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal((await request(`/api/jobs/${r.body.job.id}/transition`,'POST',{action:'publish'},'scowner')).status,200);
  return r.body.job.id;
}
const prefs=(extra={})=>({preferences:{home:{label:'Charlotte, NC'},radius:50,roleFamilies:['party_chief'],seniority:'mid',workStyles:['field'],credentials:[],skills:['Trimble'],...extra},consent:{recommendations:true,alerts:true}});

test('credential timing, reasons with unknowns, deal-breakers and filters',async()=>{
  const {request}=harness();
  await request('/api/seeker/preferences','PUT',prefs({dealBreakers:{noOvernight:true}}),'seeker');
  const preferred=await publish(request,role('off-sc-rockhill',{title:'Party Chief (SIT preferred)',credentials:[{kind:'SIT',jurisdiction:'SC',requirement:'preferred'},{kind:'PLS',jurisdiction:'SC',requirement:'obtainable_after_hire'}]}));
  const unknownPay=await publish(request,role('off-sc-rockhill',{title:'Party Chief (pay unknown)',compensation:{type:'unknown'},travel:{level:'occasional'}}));
  const overnight=await publish(request,role('off-sc-rockhill',{title:'Party Chief (overnights)',travel:{level:'frequent',overnight:true}}));
  const annual=await publish(request,role('off-sc-rockhill',{title:'Survey Manager',roleFamily:'survey_manager',compensation:{type:'annual',min:90000,max:110000},credentials:[{kind:'PLS',jurisdiction:'SC',requirement:'required_at_start'}]}));
  const recs=(await request('/api/seeker/recommendations','GET',undefined,'seeker')).body.recommendations;
  const pref=recs.find(r=>r.job.id===preferred);
  assert.ok(pref,'a preferred credential the seeker lacks does not exclude the role');
  assert.ok(pref.why.length>=2&&pref.why.length<=3);
  assert.ok(pref.why.some(w=>w.code==='ROLE_MATCH'));
  assert.ok(pref.reasons.some(r=>r.code==='PREFERRED_CREDENTIAL_NOT_HELD'));
  assert.ok(pref.reasons.some(r=>r.code==='SKILL_MATCH'));
  const pay=recs.find(r=>r.job.id===unknownPay);
  assert.deepEqual(pay.unknowns.map(u=>u.code).sort(),['OVERNIGHT_UNKNOWN','PAY_UNKNOWN']);
  assert.ok(!recs.some(r=>r.job.id===overnight),'stated overnight work is a deal-breaker');
  assert.ok(!recs.some(r=>r.job.id===annual),'PLS required at start; seeker holds none');
  // Public filters, with hourly and annual pay kept apart; the URL-style query is the whole state.
  const ids=async(qs)=>(await request(`/api/jobs/search?near=Charlotte,%20NC&radius=50&${qs}`)).body.jobs.map(j=>j.id);
  assert.deepEqual(await ids('payBasis=annual'),[annual]);
  assert.ok(!(await ids('payBasis=hourly')).includes(annual));
  assert.ok(!(await ids('noOvernight=1')).includes(overnight));
  assert.ok((await ids('noOvernight=1')).includes(unknownPay),'unknown overnight is not excluded');
  assert.ok(!(await ids('noLicenseAtStart=1')).includes(annual));
  assert.ok((await ids('noLicenseAtStart=1')).includes(preferred));
  assert.deepEqual((await ids('seniority=mid&projectType=boundary&skill=civil')).sort(),[preferred,unknownPay,overnight,annual].sort());
  // Credential timing is shown as separate values on the public listing.
  const listed=(await request('/api/jobs')).body.jobs.find(j=>j.id===preferred);
  assert.deepEqual(listed.credentials.map(c=>c.requirement).sort(),['obtainable_after_hire','preferred']);
});

test('replayed job updates send no duplicate alert; digests recheck job state; unsubscribe stops everything',async()=>{
  const {db,request,sent}=harness();
  await request('/api/seeker/preferences','PUT',prefs(),'seeker');
  const id=await publish(request,role('off-sc-rockhill'));
  assert.equal(sent.filter(n=>n.idempotencyKey===`match:${id}:seeker`).length,1);
  // Material edits and replayed events recompute, but the alert is not sent again.
  for(let i=0;i<3;i++){await request(`/api/jobs/${id}`,'PATCH',{description:LONG+' Updated '+i},'scowner');await request('/api/maintenance/run','POST',{},'admin');}
  db.prepare("INSERT INTO reco_events(id,kind,subject_id,created_at,attempts) VALUES ('replay','job',?,?,0)").run(id,new Date().toISOString());
  await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(sent.filter(n=>n.idempotencyKey===`match:${id}:seeker`).length,1);
  // Daily digest: no instant alert; a job closed before the digest is left out of it.
  await request('/api/seeker/preferences','PUT',prefs({alertFrequency:'daily'}),'digest-seeker');
  const keep=await publish(request,role('off-sc-rockhill',{title:'Party Chief East'}));
  const drop=await publish(request,role('off-sc-rockhill',{title:'Party Chief West'}));
  assert.equal(sent.filter(n=>n.recipients[0]==='digest-seeker').length,0);
  await request(`/api/jobs/${drop}/transition`,'POST',{action:'close'},'scowner');
  await request('/api/maintenance/run','POST',{},'admin');
  const digests=sent.filter(n=>n.recipients[0]==='digest-seeker');
  assert.equal(digests.length,1);assert.match(digests[0].title,/^1 new matching job/);assert.match(digests[0].body,/East/);
  await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(sent.filter(n=>n.recipients[0]==='digest-seeker').length,1,'one digest per period');
  // Unsubscribe.
  await request('/api/seeker/unsubscribe','POST',{},'seeker');
  const after=await publish(request,role('off-sc-rockhill',{title:'Party Chief North'}));
  await request('/api/maintenance/run','POST',{},'admin');
  assert.ok(!sent.some(n=>n.idempotencyKey===`match:${after}:seeker`));
  // External clicks are counted apart from native applications.
  db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES ('job-feed-ext','system:feed','stg-sc',?,?,?)").run(JSON.stringify({title:'Rodman',status:'active',imported:true,applyUrl:'https://example.test/x',expiresAt:'2099-01-01'}),'2026-01-01','2026-01-01');
  await request('/api/usage','POST',{type:'imported_apply',jobId:'job-feed-ext'},'seeker');
  assert.equal(db.prepare("SELECT n FROM job_click_daily WHERE job_id='job-feed-ext' AND kind='external_apply_click'").get().n,1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM applications WHERE job_id='job-feed-ext'").get().n,0);
});
