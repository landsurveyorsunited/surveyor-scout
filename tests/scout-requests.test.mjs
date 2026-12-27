// "Find me a surveyor": one request alerts nearby firms; the first to claim wins, the rest hear they were too slow.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-directory.json',import.meta.url),'utf8'));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  if(u.host==='api.zippopotam.us'){
    const z=fx.zips[u.pathname.split('/').pop()];
    return z?json({places:[{'place name':z.place,'state abbreviation':z.state,latitude:String(z.lat),longitude:String(z.lng)}]}):json({},404);
  }
  if(u.host==='geo.fcc.gov'){
    const lat=Number(u.searchParams.get('lat'));
    const r=lat>60?{county_name:'Anchorage Municipality',state_code:'AK'}:lat<34?{county_name:'Maricopa County',state_code:'AZ'}:{county_name:'Coconino County',state_code:'AZ'};
    return json({results:[r]});
  }
  return json([]); // Nominatim: nothing found (offices keep their listing coordinates)
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];const ctl={fail:0};
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(ctl.fail>0){ctl.fail--;throw new Error('inbox service unavailable');}if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const t='2026-01-01T00:00:00.000Z',ago=(d)=>new Date(Date.now()-d*864e5).toISOString();
  for(const c of fx.companies){
    const data=JSON.parse(JSON.stringify(c.data).replace('"__RECENT__"',JSON.stringify(ago(3))));
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner||null,c.owner||null,JSON.stringify(data),t,t);
    if(c.owner){db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
      db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);}
  }
  for(const m of fx.members)db.prepare('INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,?,?)').run(m.company,m.user,m.role,t);
  for(const o of fx.offices)db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,'staging-fixture',?,?)").run(o.id,o.company,o.label,o.city,o.state,o.lat,o.lng,t,t);
  fx.coverage.forEach((c,i)=>db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES (?,?,?,?,?,'staging-fixture',?,?)").run(`cov${i}`,c.company,c.kind,c.state,c.county,ago(10),ago(10)));
  fx.credentials.forEach((c,i)=>db.prepare("INSERT INTO org_credentials(id,company_id,kind,jurisdiction,identifier,source,source_url,status,last_checked_at,created_at) VALUES (?,?,?,?,?,'Arizona Board of Technical Registration','https://btr.az.gov/',?,?,?)").run(`cred${i}`,c.company,c.kind,c.jurisdiction,c.identifier,c.status,ago(c.daysAgo),t));
  return {db,request,sent,ctl};
}

const ask=(key,extra={})=>({idempotencyKey:key,projectType:'boundary',timing:'two_weeks',site:{street:'123 W Example St',city:'Phoenix',state:'AZ',zip:'85004',notes:'Corner pins missing'},
  contact:{name:'Homer Owner',email:'homer@example.test',phone:'602-555-0199',preferred:'email'},message:'Need my back lot line marked for a fence.',...extra});
// A second managed firm that also lists Maricopa County, so two firms race for the job.
function addRival(db){
  const t='2026-01-01T00:00:00.000Z';
  db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('stg-rival','rivalowner','rivalowner',JSON.stringify({name:'Rival Mesa Surveying (fixture)',slug:'rival-mesa',services:['Boundary Survey']}),t,t);
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-rival','rivalowner','owner',?)").run(t);
  db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES ('off-rival','stg-rival','Mesa office','Mesa','AZ',33.41,-111.83,1,'test',?,?)").run(t,t);
  db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES ('cov-rival','stg-rival','county','AZ','Maricopa','test',?,?)").run(t,t);
}

test('search reports how many firms a find-me request would reach; unmanaged and out-of-area firms are not alerted',async()=>{
  const {db,request}=harness();addRival(db);
  const r=await request('/api/directory/search?where=85004&project=boundary');
  assert.equal(r.status,200);assert.equal(r.body.scoutReach,2);
  assert.equal(r.body.results.find(x=>x.id==='stg-unknown').alertable,false);
  // Alaska has no managed firm: nothing to alert, and the request says so instead of vanishing.
  const none=await request('/api/scout/requests','POST',ask('ak',{site:{city:'Anchorage',state:'AK',zip:'99501'}}),'homer');
  assert.equal(none.status,409);assert.match(none.body.error,/Contact one of the firms/);
});

test('a blast reaches each nearby firm, hides contact details until claimed, and the first claim wins',async()=>{
  const {db,request,sent}=harness();addRival(db);
  assert.equal((await request('/api/scout/requests','POST',ask('k1'))).status,401);
  const r=await request('/api/scout/requests','POST',ask('k1'),'homer');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.request.firmsAlerted,2);assert.equal(r.body.request.status,'open');assert.match(r.body.request.reference,/^SS-/);
  // Retrying with the same key never sends twice.
  assert.equal((await request('/api/scout/requests','POST',ask('k1'),'homer')).body.duplicate,true);
  const id=r.body.request.id;
  const offerTo=sent.filter(n=>n.idempotencyKey.startsWith(`scout:${id}:`)).map(n=>n.recipients[0]).sort();
  assert.deepEqual(offerTo,['rivalowner','servesmgr','servesowner'],'owners and quote staff are alerted; recruiters are not');
  // Before claiming, a firm sees the job but not who or exactly where.
  const before=await request('/api/org/stg-rival/scout-offers','GET',undefined,'rivalowner');
  const o=before.body.offers[0];
  assert.equal(o.sentTo,2);assert.equal(o.offerStatus,'sent');assert.match(o.siteArea,/Phoenix/);
  assert.ok(!JSON.stringify(before.body).includes('homer@example.test')&&!JSON.stringify(before.body).includes('123 W Example'));
  assert.equal((await request('/api/org/stg-rival/scout-offers','GET',undefined,'servesrec')).status,403);
  assert.equal((await request(`/api/scout/requests/${id}/claim`,'POST',{companyId:'stg-rival'},'servesowner')).status,403);
  // Two claims at once: exactly one wins.
  const [a,b]=await Promise.all([request(`/api/scout/requests/${id}/claim`,'POST',{companyId:'stg-rival'},'rivalowner'),request(`/api/scout/requests/${id}/claim`,'POST',{companyId:'stg-serves'},'servesmgr')]);
  const wins=[a,b].filter(x=>x.status===200);const slow=[a,b].filter(x=>x.status===409);
  assert.equal(wins.length,1);assert.equal(slow.length,1);assert.equal(slow[0].body.tooSlow,true);
  const winner=a.status===200?'stg-rival':'stg-serves',loser=winner==='stg-rival'?'stg-serves':'stg-rival';
  // The winner gets an ordinary quote request with the customer's details.
  const inq=db.prepare('SELECT * FROM inquiries WHERE company_id = ?').get(winner);
  assert.ok(inq);assert.equal(inq.status,'acknowledged');assert.match(inq.contact,/homer@example.test/);
  // The customer is told who claimed it; the loser's people are told they were too slow.
  const mine=(await request('/api/me/scout-requests','GET',undefined,'homer')).body.requests[0];
  assert.equal(mine.status,'claimed');assert.ok(mine.claimed.firmName);assert.equal(mine.claimed.inquiryId,inq.id);
  assert.ok(sent.some(n=>n.idempotencyKey===`scout-claimed:${id}`&&n.recipients[0]==='homer'));
  assert.ok(sent.some(n=>n.idempotencyKey.startsWith(`scout-slow:${id}:${loser}:`)));
  assert.ok(!sent.some(n=>n.idempotencyKey.startsWith(`scout-slow:${id}:${winner}:`)));
  const loserUser=loser==='stg-rival'?'rivalowner':'servesowner';
  const lo=(await request(`/api/org/${loser}/scout-offers`,'GET',undefined,loserUser)).body.offers[0];
  assert.equal(lo.offerStatus,'too_slow');assert.equal(lo.wonBy,'another');assert.equal(lo.inquiryId,null);
  // A late claim afterwards is "too slow" too; the winner claiming again changes nothing.
  assert.equal((await request(`/api/scout/requests/${id}/claim`,'POST',{companyId:loser},loserUser)).body.tooSlow,true);
  const winUser=winner==='stg-rival'?'rivalowner':'servesowner';
  assert.equal((await request(`/api/scout/requests/${id}/claim`,'POST',{companyId:winner},winUser)).body.duplicate,true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM inquiries').get().n,1);
  // The customer can't withdraw a claimed request from here.
  assert.equal((await request(`/api/scout/requests/${id}`,'PATCH',{withdraw:true},'homer')).status,409);
});

test('passing, withdrawing and expiry close offers without a winner',async()=>{
  const {db,request,sent}=harness();addRival(db);
  const id=(await request('/api/scout/requests','POST',ask('p1'),'homer')).body.request.id;
  assert.equal((await request(`/api/scout/requests/${id}/pass`,'POST',{companyId:'stg-rival'},'rivalowner')).status,200);
  assert.equal((await request('/api/me/scout-requests','GET',undefined,'homer')).body.requests[0].firmsPassed,1);
  assert.equal((await request(`/api/scout/requests/${id}`,'PATCH',{withdraw:true},'bart')).status,404);
  assert.equal((await request(`/api/scout/requests/${id}`,'PATCH',{withdraw:true},'homer')).status,200);
  assert.match((await request(`/api/scout/requests/${id}/claim`,'POST',{companyId:'stg-serves'},'servesowner')).body.error,/withdrew/);
  assert.ok(!sent.some(n=>n.idempotencyKey.startsWith(`scout-slow:${id}`)),'nobody is told they were too slow when no one won');
  const id2=(await request('/api/scout/requests','POST',ask('p2'),'homer')).body.request.id;
  db.prepare("UPDATE scout_requests SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(id2);
  const offers=(await request('/api/org/stg-serves/scout-offers','GET',undefined,'servesowner')).body.offers;
  assert.equal(offers.find(o=>o.requestId===id2).offerStatus,'expired');
  assert.equal((await request(`/api/scout/requests/${id2}/claim`,'POST',{companyId:'stg-serves'},'servesowner')).status,409);
});

test('the account menu lists the people a member follows',async()=>{
  const {db,request}=harness();
  db.prepare("INSERT INTO profiles(user_id,username,data,created_at,updated_at) VALUES ('u2','marge',?,'2026-01-01','2026-01-01')").run(JSON.stringify({name:'Marge S',userType:'Land Surveyor'}));
  db.prepare("INSERT INTO follows(follower_id,followee_id,created_at) VALUES ('homer','u2','2026-01-02')").run();
  assert.equal((await request('/api/me/following')).status,401);
  const r=await request('/api/me/following','GET',undefined,'homer');
  assert.deepEqual(r.body.following.map(f=>[f.name,f.userType]),[['Marge S','Land Surveyor']]);
});

test('fair routing: a firm that got 25+ requests this week sits out while 3 others can take it', async()=>{
  const {db,request}=harness();addRival(db);
  const t='2026-01-01T00:00:00.000Z';
  for(const n of [2,3,4]){
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(`stg-rival${n}`,`owner${n}`,`owner${n}`,JSON.stringify({name:`Rival ${n} Surveying (fixture)`,slug:`rival-${n}`,services:['Boundary Survey']}),t,t);
    db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(`stg-rival${n}`,`owner${n}`,t);
    db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES (?,?,'Office','Mesa','AZ',33.41,-111.83,1,'test',?,?)").run(`off-r${n}`,`stg-rival${n}`,t,t);
    db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,source,created_at,updated_at) VALUES (?,?,'county','AZ','Maricopa','test',?,?)").run(`cov-r${n}`,`stg-rival${n}`,t,t);
  }
  const first=await request('/api/scout/requests','POST',ask('a1'),'homer');
  assert.equal(first.status,200,JSON.stringify(first.body));
  const everyone=first.body.request.firmsAlerted;
  assert.ok(everyone>=4,`expected 4+ firms, got ${everyone}`);
  // stg-rival already had a busy week.
  const now=new Date().toISOString();
  for(let i=0;i<25;i++)db.prepare("INSERT INTO scout_offers(request_id,company_id,status,created_at) VALUES (?,?,'sent',?)").run(`old${i}`,'stg-rival',now);
  const next=await request('/api/scout/requests','POST',ask('a2'),'marge');
  assert.equal(next.status,200,JSON.stringify(next.body));
  const got=db.prepare('SELECT company_id FROM scout_offers WHERE request_id=?').all(next.body.request.id).map(r=>r.company_id);
  assert.ok(!got.includes('stg-rival'),'the busy firm sits this one out');
  assert.equal(got.length,everyone-1);
});
