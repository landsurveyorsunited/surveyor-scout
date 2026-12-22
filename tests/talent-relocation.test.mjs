// Find talent and relocation: jobs say whether the firm pays to move a hire, seekers say whether they'd move,
// and firm owners get talent cards with city-level coordinates and their offices as distance starting points.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-jobs.json',import.meta.url),'utf8'));
let lookups=0;
const realFetch=globalThis.fetch;
globalThis.fetch=async(url)=>{
  lookups++;
  const u=new URL(String(url));
  const hit=fx.places[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
  return new Response(JSON.stringify(hit?[{lat:String(hit[0]),lon:String(hit[1])}]:[]),{status:200});
};
test.after(()=>{globalThis.fetch=realFetch;});

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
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
  for(const u of ['texowner','seeker','mover'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,t);
  return {db,request};
}
const LONG='Lead a two-person field crew on boundary, topographic and construction staking projects across the region. Company truck provided.';
const job=(extra={})=>({title:'Party Chief',description:LONG,roleFamily:'party_chief',seniority:'mid',workStyle:'field',reportingOfficeId:'off-tx-houston',
  projectTypes:['boundary'],travel:{level:'occasional'},compensation:{type:'hourly',min:26,max:34},credentials:[],employmentType:'Full-time',...extra});
const VIS={basics:'employers',summary:'employers',experience:'employers',licenses:'employers',skills:'employers',education:'employers',contact:'employers'};
const resume=(extra)=>({name:'Dana Ruiz',headline:'Party Chief',summary:'Boundary and topo.',skills:'Boundary',email:'dana@example.com',phone:'555-0100',
  licenses:[{type:'RPLS',state:'TX',number:'6789',expiry:''}],experienceYears:'7',openToWork:true,visibility:VIS,...extra});

test('a job says whether the firm pays relocation, and the relocation filter reaches past the radius',async()=>{
  const {db,request}=harness();
  let r=await request('/api/org/stg-tx/jobs','POST',job({relocation:{level:'full',amount:8000,note:'30 days housing'}}),'texowner');
  assert.equal(r.status,200,JSON.stringify(r.body));
  const id=r.body.job.id;
  assert.deepEqual(r.body.job.relocation,{level:'full',amount:8000,note:'30 days housing'});
  assert.equal((await request(`/api/jobs/${id}/transition`,'POST',{action:'publish'},'texowner')).status,200);
  // Bad values are refused; "not offered" drops the amount.
  assert.equal((await request(`/api/jobs/${id}`,'PATCH',{relocation:{level:'lots'}},'texowner')).status,400);
  assert.equal((await request(`/api/jobs/${id}`,'PATCH',{relocation:{level:'full',amount:-5}},'texowner')).status,400);
  // Houston is ~900 mi from Charlotte: outside a 50 mi search unless the seeker asks for relocation.
  r=await request('/api/jobs/search?near=Charlotte,%20NC&radius=50');
  assert.equal(r.body.jobs.length,0);
  r=await request('/api/jobs/search?near=Charlotte,%20NC&radius=50&relocation=1');
  assert.deepEqual(r.body.jobs.map((j)=>j.id),[id]);
  assert.equal(r.body.jobs[0].relocation.level,'full');
  r=await request(`/api/jobs/${id}`,'PATCH',{relocation:{level:'none',amount:5000}},'texowner');
  assert.equal(r.status,200);
  assert.deepEqual(JSON.parse(db.prepare('SELECT data FROM jobs WHERE id=?').get(id).data).relocation,{level:'none'});
  r=await request('/api/jobs/search?relocation=1');
  assert.equal(r.body.jobs.length,0);
});

test('the firm relocation default is saved by the firm and shown in its workspace',async()=>{
  const {request}=harness();
  assert.equal((await request('/api/org/stg-tx/hiring-defaults','PUT',{relocation:{level:'partial',amount:5000}},'seeker')).status,403);
  const r=await request('/api/org/stg-tx/hiring-defaults','PUT',{relocation:{level:'partial',amount:5000}},'texowner');
  assert.equal(r.status,200);
  const ws=await request('/api/org/stg-tx',undefined,undefined,'texowner');
  assert.deepEqual(ws.body.organization.hiringDefaults.relocation,{level:'partial',amount:5000});
});

test('firm owners see who would relocate, city-level coordinates and their offices; nobody else can',async()=>{
  const {request}=harness();
  assert.equal((await request('/api/userdata/surveyorScoutResume','PUT',{value:resume({city:'Austin',state:'TX'})},'seeker')).status,200);
  assert.equal((await request('/api/userdata/surveyorScoutResume','PUT',{value:resume({name:'Sam Lee',city:'Charlotte',state:'NC',willingToRelocate:true,preferredStates:'tx, zz, sc'})},'mover')).status,200);
  await request('/api/org/stg-tx/hiring-defaults','PUT',{relocation:{level:'full'}},'texowner');
  assert.equal((await request('/api/talent',undefined,undefined,'seeker')).status,403);

  const before=lookups;
  let r=await request('/api/talent',undefined,undefined,'texowner');
  assert.equal(r.status,200,JSON.stringify(r.body));
  const mover=r.body.talent.find((t)=>t.username==='mover');
  assert.equal(mover.willingToRelocate,true);
  assert.deepEqual(mover.preferredStates,['TX','SC']);
  assert.equal(mover.lat,35.23);assert.equal(mover.lng,-80.84);
  const dana=r.body.talent.find((t)=>t.username==='seeker');
  assert.equal(dana.willingToRelocate,false);assert.equal(dana.experienceYears,7);
  for(const t of r.body.talent){assert.equal(t.email,undefined);assert.equal(t.phone,undefined);}
  assert.deepEqual(r.body.origins.map((o)=>o.id),['off-tx-houston']);
  assert.equal(r.body.relocation.level,'full');
  // Places are looked up once; the next visit reads them from the cards.
  const used=lookups-before;
  r=await request('/api/talent',undefined,undefined,'texowner');
  assert.equal(lookups-before,used);
  // A typed place becomes a starting point.
  r=await request('/api/talent?near=Greenville,%20SC',undefined,undefined,'texowner');
  assert.equal(r.body.near.state,'SC');assert.equal(r.body.near.lat,34.8526);
  r=await request('/api/talent?near=nowhere',undefined,undefined,'texowner');
  assert.ok(r.body.near.error);
});
