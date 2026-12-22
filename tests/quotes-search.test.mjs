// Quote routing and the Find a surveyor search: in-memory database, staging fixtures, mocked geography.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-directory.json',import.meta.url),'utf8'));
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  if(u.host==='api.zippopotam.us'){const z=fx.zips[u.pathname.split('/').pop()];return z?json({places:[{'place name':z.place,'state abbreviation':z.state,latitude:String(z.lat),longitude:String(z.lng)}]}):json({},404);}
  if(u.host==='geo.fcc.gov'){const lat=Number(u.searchParams.get('lat'));return json({results:[lat>60?{county_name:'Anchorage Municipality',state_code:'AK'}:lat<34?{county_name:'Maricopa County',state_code:'AZ'}:{county_name:'Coconino County',state_code:'AZ'}]});}
  if(u.host==='nominatim.openstreetmap.org'&&u.searchParams.get('city')==='Phoenix')return json([{lat:'33.4484',lon:'-112.074',addresstype:'city'}]);
  return json([]);
};
function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];const ctl={fail:0};
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(ctl.fail>0){ctl.fail--;throw new Error('inbox down');}if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const t='2026-01-01T00:00:00.000Z',recent=new Date(Date.now()-3*864e5).toISOString();
  for(const c of fx.companies){
    const data=JSON.parse(JSON.stringify(c.data).replace('"__RECENT__"',JSON.stringify(recent)));
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner||null,c.owner||null,JSON.stringify(data),t,t);
    if(c.owner){db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
      db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);}
  }
  for(const o of fx.offices)db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,?,?,1,'staging-fixture',?,?)").run(o.id,o.company,o.label,o.city,o.state,o.lat,o.lng,t,t);
  // Test-local additions: the covering firm gets a Phoenix branch with its own quote handler, and a distant firm with no coverage.
  db.prepare("INSERT INTO org_offices(id,company_id,label,city,state,lat,lng,is_primary,source,created_at,updated_at) VALUES ('off-serves-phx','stg-serves','Phoenix branch','Phoenix','AZ',33.45,-112.07,0,'staging-fixture',?,?)").run(t,t);
  db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,office_id,source,created_at,updated_at) VALUES ('cov-phx','stg-serves','county','AZ','Maricopa','off-serves-phx','staging-fixture',?,?)").run(recent,recent);
  db.prepare("INSERT INTO org_coverage(id,company_id,kind,state,county,office_id,source,created_at,updated_at) VALUES ('cov-flg','stg-serves','county','AZ','Coconino','off-serves','staging-fixture',?,?)").run(recent,recent);
  db.prepare("INSERT INTO companies(id,data,created_at,updated_at) VALUES ('stg-tucson',?,?,?)").run(JSON.stringify({name:'Staging Tucson Survey (fixture)',slug:'staging-tucson',address:{city:'Tucson',state:'AZ'},location:{lat:32.22,lng:-110.97},phone:'520-555-0101'}),t,t);
  for(const [u,role,offices] of [['phxquotes','quote_handler',['off-serves-phx']],['flgquotes','quote_handler',['off-serves']],['servesrec','recruiter',[]]]){
    db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-serves',?,'recruiter',?)").run(u,t);
    if(role!=='recruiter')db.prepare("INSERT INTO member_scopes(company_id,user_id,role,office_ids,updated_at) VALUES ('stg-serves',?,?,?,?)").run(u,role,JSON.stringify(offices),t);
  }
  return {db,request,sent,ctl};
}
const quote=(key,extra={})=>({idempotencyKey:key,projectType:'fence',timing:'one_month',site:{city:'Phoenix',state:'AZ',zip:'85004'},
  contact:{name:'Homer',email:'homer@example.test',preferred:'email'},message:'New fence along the back lot line; need the line marked.',...extra});

test('Find a surveyor: 85004 + fence ranks declared coverage first; fallback radius, filters and privacy behave',async()=>{
  const {db,request}=harness();
  let r=await request('/api/directory/search?where=85004&project=fence');
  assert.equal(r.status,200);
  const ids=r.body.results.map(x=>x.id),groups=r.body.results.map(x=>x.coverage.group);
  assert.equal(ids[0],'stg-serves');
  const lastCovered=groups.lastIndexOf('covered'),firstOther=groups.findIndex(g=>g!=='covered');
  assert.ok(firstOther===-1||lastCovered<firstOther,'every covering firm is above unconfirmed nearby offices');
  assert.equal(r.body.results.find(x=>x.id==='stg-unknown').coverage.group,'unknown');
  // The distant office with unknown coverage (Tucson, ~110 mi) only appears once the fallback radius includes it.
  assert.ok(!ids.includes('stg-tucson'));
  assert.equal(r.body.fallback.radius,50);assert.ok(r.body.fallback.hiddenBeyondRadius>=1);assert.equal(r.body.fallback.nextRadius,100);
  r=await request('/api/directory/search?where=85004&project=fence&radius=150');
  assert.ok(r.body.results.some(x=>x.id==='stg-tucson'));
  // Declared regional coverage stays eligible far from the office (the covering firm's main office is ~120 mi away).
  r=await request('/api/directory/search?where=Coconino%20County,%20AZ&project=fence');
  assert.equal(r.body.results[0].id,'stg-serves');
  // Filters explain what they hide.
  r=await request('/api/directory/search?where=85004&project=fence&accepting=1&verified=1');
  assert.ok(r.body.filterEffects.accepting.unknownAvailability>=1);
  assert.ok('noEvidence' in r.body.filterEffects.verified);
  // Contact options are real: Call only with a usable number, Request a quote only where the firm opted in.
  r=await request('/api/directory/search?where=85004&project=fence');
  const serves=r.body.results[0];
  assert.equal(serves.contact.callable,true);assert.equal(serves.contact.canRequestQuote,true);
  assert.equal(r.body.results.find(x=>x.id==='stg-near').contact.canRequestQuote,false,'owned but not opted in');
  // A street address typed into search is reduced to the city/ZIP and never stored.
  r=await request('/api/directory/search?where='+encodeURIComponent('123 W Example St, Phoenix, AZ 85004'));
  assert.equal(r.status,200);assert.equal(r.body.sanitized.where,'85004');
  const demand=JSON.stringify(db.prepare('SELECT * FROM demand_daily').all());
  assert.ok(demand.includes('Maricopa'));assert.doesNotMatch(demand,/Example St|85004/);
  // Sparse coverage: a signed-in visitor can watch an area and hears when a firm starts covering it.
  r=await request('/api/directory/search?where=99501');
  assert.equal(r.body.counts.covered,0);
  assert.equal((await request('/api/directory/watch','POST',{where:'99501',project:'boundary'},'home')).status,200);
  await request('/api/org/stg-near/coverage','PUT',{areas:[{kind:'county',state:'AK',county:'Anchorage'}]},'nearowner');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM notification_outbox WHERE kind='coverage_watch'").get().n,1);
});

test('quote workflow: one request, routed once to the right office, acknowledged, failures retried, quote access separate',async()=>{
  const {db,request,sent,ctl}=harness();
  // Opt-in is required, even for a managed firm.
  assert.equal((await request('/api/firms/stg-near/inquiries','POST',quote('n1'),'home')).status,409);
  assert.equal((await request('/api/org/stg-near/quote-settings','PUT',{enabled:true},'nearowner')).status,400);
  assert.equal((await request('/api/org/stg-serves/quote-settings','PUT',{enabled:true,intakeOwnerId:'servesrec'},'servesowner')).status,400);
  assert.equal((await request('/api/org/stg-serves/quote-settings','PUT',{enabled:true,intakeOwnerId:'servesowner'},'servesrec')).status,403);
  // The inbox notification fails: the request is still saved and visible.
  ctl.fail=1000;
  let r=await request('/api/firms/stg-serves/inquiries','POST',quote('k1'),'home');
  assert.equal(r.status,200,JSON.stringify(r.body));
  const inq=r.body.inquiry;
  assert.match(inq.reference,/^SQ-/);
  assert.equal((await request('/api/firms/stg-serves/inquiries','POST',quote('k1'),'home')).body.inquiry.id,inq.id);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inquiries').get().n,1);
  const row=db.prepare('SELECT office_id, routing_note FROM inquiries').get();
  assert.equal(row.office_id,'off-serves-phx');assert.match(row.routing_note,/Phoenix branch/);
  // Routed only to the Phoenix branch's quote handler.
  assert.deepEqual(db.prepare("SELECT user_id FROM notification_outbox WHERE kind='inquiry'").all().map(x=>x.user_id),['phxquotes']);
  let inbox=(await request('/api/org/stg-serves/inquiries','GET',undefined,'phxquotes')).body;
  assert.equal(inbox.inquiries[0].id,inq.id);assert.equal(inbox.unread,1);
  assert.equal((await request('/api/org/stg-serves/inquiries','GET',undefined,'flgquotes')).body.inquiries.length,0,'other branch does not see it');
  assert.equal((await request(`/api/inquiries/${inq.id}`,'GET',undefined,'flgquotes')).body.inquiry?.site,undefined);
  // The recruiter has applicant access only: no quote details.
  assert.equal((await request('/api/org/stg-serves/inquiries','GET',undefined,'servesrec')).status,403);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'GET',undefined,'servesrec')).status,403);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'acknowledged'},'servesrec')).status,403);
  // Delivery keeps failing: the operator sees it and retries; it then arrives exactly once.
  for(let i=0;i<6;i++)await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(db.prepare('SELECT delivery_status FROM inquiries').get().delivery_status,'failed');
  assert.ok((await request('/api/admin/inquiries/failed','GET',undefined,'admin')).body.inquiries.some(x=>x.id===inq.id));
  ctl.fail=0;
  await request(`/api/admin/inquiries/${inq.id}/retry`,'POST',{},'admin');
  await request(`/api/admin/inquiries/${inq.id}/retry`,'POST',{},'admin');
  assert.equal(sent.filter(n=>n.idempotencyKey===`inquiry:${inq.id}:phxquotes`).length,1);
  assert.equal(sent.filter(n=>n.idempotencyKey===`inquiry-receipt:${inq.id}`).length,1,'one confirmation');
  // The firm acknowledges; only then does the homeowner see Acknowledged.
  assert.equal((await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0].status,'received');
  await request(`/api/inquiries/${inq.id}`,'GET',undefined,'phxquotes');
  assert.equal((await request('/api/org/stg-serves/inquiries','GET',undefined,'phxquotes')).body.unread,0);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'needs_info'},'phxquotes')).status,400);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'acknowledged'},'phxquotes')).status,200);
  let mine=(await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0];
  assert.equal(mine.statusLabel,'Acknowledged');assert.equal(mine.reference,inq.reference);
  await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'needs_info',message:'Which side of the lot?'},'phxquotes');
  assert.equal((await request(`/api/inquiries/${inq.id}/message`,'POST',{message:'The north side.'},'home')).status,200);
  inbox=(await request('/api/org/stg-serves/inquiries','GET',undefined,'phxquotes')).body;
  assert.equal(inbox.unread,1);assert.ok(inbox.inquiries[0].events.some(e=>e.kind==='requester_message'));
  // Areas no single office covers go to the intake owner.
  r=await request('/api/firms/stg-serves/inquiries','POST',quote('k2',{site:{city:'Tucson',state:'AZ',county:'Pima'}}),'home');
  assert.equal(db.prepare('SELECT office_id, assigned_to FROM inquiries WHERE id=?').get(r.body.inquiry.id).assigned_to,'servesowner');
  // Paused intake stops new requests; phone contact stays.
  await request('/api/org/stg-serves/intake','PUT',{status:'not_accepting'},'servesowner');
  assert.equal((await request('/api/firms/stg-serves/inquiries','POST',quote('k3'),'home')).status,409);
  assert.equal((await request('/api/directory/search?where=85004')).body.results.find(x=>x.id==='stg-serves').contact.canRequestQuote,false);
});
