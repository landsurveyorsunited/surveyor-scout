// Property-first directory and quote requests: in-memory database, staging fixtures, mocked ZIP/county/geocoding.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema,waitStats} from '../server.js';
import {daysPhrase,waitLine,countLines,waitlistLine} from '../src/utils/areaStats.js';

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
const quote=(key,extra={})=>({idempotencyKey:key,projectType:'boundary',timing:'two_weeks',site:{street:'123 W Example St',city:'Phoenix',state:'AZ',zip:'85004',notes:'Corner pins missing'},
  contact:{name:'Homer Owner',email:'homer@example.test',phone:'602-555-0199',preferred:'email'},message:'Need my back lot line marked for a fence.',
  documents:[{name:'plat.pdf',dataUrl:'data:application/pdf;base64,JVBERi0='}],...extra});

test('a Phoenix ZIP finds firms by declared coverage; a closer office outside its area ranks below',async()=>{
  const {request}=harness();
  // Signed out, no GPS, no map: just a ZIP.
  const r=await request('/api/directory/search?where=85004&project=boundary');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal(r.body.place.county,'Maricopa');
  const ids=r.body.results.map(x=>x.id);
  assert.equal(ids[0],'stg-serves');
  const serves=r.body.results[0],near=r.body.results.find(x=>x.id==='stg-near');
  assert.equal(serves.coverage.group,'covered');assert.equal(serves.coverage.basis,'county');
  assert.equal(near.coverage.group,'outside');
  assert.ok(near.office.distanceMiles<serves.office.distanceMiles,'the outside firm really is closer');
  assert.ok(ids.indexOf('stg-near')>ids.indexOf('stg-serves'));
  assert.equal(r.body.results.find(x=>x.id==='stg-legacy').coverage.group,'uncertain');
  assert.equal(r.body.results.find(x=>x.id==='stg-unknown').coverage.group,'unknown');
  assert.ok(ids.indexOf('stg-legacy')<ids.indexOf('stg-unknown')&&ids.indexOf('stg-unknown')<ids.indexOf('stg-near'));
  // Pins from listings are labelled approximate.
  assert.equal(serves.office.precision,'approximate');assert.ok(serves.office.approximateReason);
  // Intake and service fit are reported.
  assert.equal(serves.intake.status,'accepting');assert.equal(serves.fit.level,'offers');
  // Shareable filters are plain query parameters; the same search works by city or county, or from a GPS point.
  assert.equal((await request('/api/directory/search?where=Maricopa%20County,%20AZ')).body.results[0].id,'stg-serves');
  assert.equal((await request('/api/directory/search?lat=33.45&lng=-112.07')).body.results[0].id,'stg-serves');
});

test('no coverage, a bad ZIP, and an expired credential check are reported plainly',async()=>{
  const {request}=harness();
  let r=await request('/api/directory/search?where=99501');
  assert.equal(r.status,200);assert.equal(r.body.counts.covered,0);assert.equal(r.body.results.length,0);
  r=await request('/api/directory/search?where=00000');
  assert.equal(r.status,422);assert.match(r.body.error,/ZIP 00000/);
  assert.equal((await request('/api/directory/search')).status,422);
  r=await request('/api/directory/search?where=85004');
  const serves=r.body.results.find(x=>x.id==='stg-serves'),near=r.body.results.find(x=>x.id==='stg-near');
  assert.equal(serves.credentialEvidence,'lapsed');
  assert.deepEqual(serves.credentials.map(c=>c.evidence).sort(),['check_expired','expired']);
  assert.equal(near.credentialEvidence,'current');
  // "Checked credentials only" leaves out the firm whose check has lapsed.
  r=await request('/api/directory/search?where=85004&verified=1');
  assert.ok(!r.body.results.some(x=>x.id==='stg-serves'));
});

test('firm page: survey services and careers, reachable from an old profile slug',async()=>{
  const {db,request}=harness();
  db.prepare("INSERT INTO org_aliases(alias,company_id,kind,created_at) VALUES ('valley-coverage-old','stg-serves','previous-slug','2026-01-01')").run();
  const future=new Date(Date.now()+20*864e5).toISOString();
  db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES ('j-native','servesowner','stg-serves',?,?,?)").run(JSON.stringify({title:'Party Chief',status:'active',expiresAt:future,slug:'party-chief-x',location:'Phoenix, AZ'}),'2026-01-01','2026-01-01');
  db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES ('j-imported','system:feed','stg-serves',?,?,?)").run(JSON.stringify({title:'Rodman',status:'active',expiresAt:future,imported:true}),'2026-01-01','2026-01-01');
  db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES ('j-closed','servesowner','stg-serves',?,?,?)").run(JSON.stringify({title:'CAD Tech',status:'closed'}),'2026-01-01','2026-01-01');
  const r=await request('/api/firms/valley-coverage-old/page');
  assert.equal(r.status,200);assert.equal(r.body.slug,'staging-valley-coverage');
  assert.deepEqual(r.body.careers.jobs.map(j=>j.title),['Party Chief']);
  const s=r.body.services;
  assert.ok(s.coverage.some(c=>c.county==='Maricopa'));assert.ok(s.coverageUpdatedAt);
  assert.equal(s.intake.status,'accepting');assert.equal(s.contact.canRequestQuote,true);
  assert.ok(s.credentials.every(c=>c.sourceUrl==='https://btr.az.gov/'&&c.evidenceLabel));
  assert.equal((await request('/api/firms/staging-no-coverage/page')).body.services.contact.canRequestQuote,false);
});

test('a homeowner sends one request, gets a reference and sees the firm update it; private data stays scoped',async()=>{
  const {db,request,sent}=harness();
  assert.equal((await request('/api/firms/stg-serves/inquiries','POST',quote('k1'))).status,401);
  const info=await request('/api/firms/stg-serves/inquiry-info');
  assert.equal(info.body.canReceive,true);assert.ok(info.body.shares.firm.includes('exact site address and notes'));
  assert.equal((await request('/api/firms/stg-unknown/inquiries','POST',quote('k0'),'home')).status,409);
  const first=await request('/api/firms/stg-serves/inquiries','POST',quote('k1'),'home');
  assert.equal(first.status,200,JSON.stringify(first.body));
  const inq=first.body.inquiry;
  assert.match(inq.reference,/^SQ-\d{6}-[A-Z0-9]{4}$/);
  // Retrying the same submission returns the same inquiry.
  const again=await request('/api/firms/stg-serves/inquiries','POST',quote('k1'),'home');
  assert.equal(again.body.duplicate,true);assert.equal(again.body.inquiry.id,inq.id);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM inquiries').get().n,1);
  // No office lists this area, so it goes to the firm's intake owner, once; the homeowner gets a receipt.
  assert.equal(sent.filter(n=>n.idempotencyKey===`inquiry:${inq.id}:servesowner`).length,1);
  assert.equal(sent.filter(n=>n.idempotencyKey===`inquiry:${inq.id}:servesmgr`).length,0);
  assert.ok(sent.some(n=>n.idempotencyKey===`inquiry-receipt:${inq.id}`));
  assert.equal(db.prepare('SELECT delivery_status FROM inquiries').get().delivery_status,'delivered');
  // Exact address and documents: requester and the firm's inquiry team only.
  const doc=inq.documents[0].url;
  for(const [u,code] of [['home',200],['servesowner',200],['servesmgr',200],['servesrec',403],['nearowner',403],['admin',403],['stranger',403]])
    assert.equal((await request(doc,'GET',undefined,u)).status,code,u);
  assert.equal((await request('/api/org/stg-serves/inquiries','GET',undefined,'servesrec')).status,403);
  assert.equal((await request('/api/org/stg-serves/inquiries','GET',undefined,'nearowner')).status,403);
  const inbox=await request('/api/org/stg-serves/inquiries','GET',undefined,'servesmgr');
  assert.equal(inbox.body.inquiries[0].site.street,'123 W Example St');
  const op=(await request(`/api/inquiries/${inq.id}`,'GET',undefined,'admin')).body.inquiry;
  assert.equal(op.site,undefined);assert.equal(op.contact,undefined);assert.equal(op.documents,undefined);
  // Job applications and inquiries are separate scopes: the recruiter keeps applicant access only.
  assert.equal((await request('/api/companies/stg-serves/applications','GET',undefined,'servesrec')).status,200);
  // The firm assigns and answers; the homeowner sees the new status and message.
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'quote_sent'},'servesrec')).status,403);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{assignedTo:'servesmgr'},'servesowner')).status,200);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{assignedTo:'servesrec'},'servesowner')).status,400);
  // Opening the request marks it read but does not acknowledge it; acknowledging is the firm's action.
  assert.equal((await request(`/api/inquiries/${inq.id}`,'GET',undefined,'servesmgr')).body.inquiry.status,'received');
  assert.equal((await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0].status,'received');
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'acknowledged'},'servesmgr')).status,200);
  assert.equal((await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0].statusLabel,'Acknowledged');
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'received'},'servesmgr')).status,409);
  assert.equal((await request(`/api/inquiries/${inq.id}`,'PATCH',{status:'quote_sent',message:'We can mark the line for $650 next Tuesday.'},'servesmgr')).status,200);
  const mine=(await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0];
  assert.equal(mine.status,'quote_sent');assert.equal(mine.statusLabel,'Quote sent');
  assert.ok(mine.events.some(e=>e.message==='We can mark the line for $650 next Tuesday.'));
  assert.equal(mine.reference,inq.reference);
  assert.equal((await request('/api/me/inquiries','GET',undefined,'stranger')).body.inquiries.length,0);
});

test('failed notification delivery is retried, then shown to operators as failed, and can be re-sent',async()=>{
  const {db,request,sent,ctl}=harness();
  ctl.fail=1000;
  const r=await request('/api/firms/stg-serves/inquiries','POST',quote('f1'),'home');
  assert.equal(r.status,200);
  const id=r.body.inquiry.id;
  assert.equal(r.body.inquiry.deliveryStatus,'pending');
  for(let i=0;i<6;i++)await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(db.prepare('SELECT delivery_status FROM inquiries WHERE id=?').get(id).delivery_status,'failed');
  assert.equal(sent.length,0);
  const failed=(await request('/api/admin/inquiries/failed','GET',undefined,'admin')).body.inquiries;
  assert.equal(failed[0].id,id);assert.match(failed[0].deliveryError,/unavailable/);assert.equal(failed[0].site,undefined);
  assert.equal((await request('/api/admin/inquiries/failed','GET',undefined,'servesowner')).status,403);
  // The homeowner still has the reference and sees the delivery problem.
  assert.equal((await request('/api/me/inquiries','GET',undefined,'home')).body.inquiries[0].deliveryStatus,'failed');
  ctl.fail=0;
  assert.equal((await request(`/api/admin/inquiries/${id}/retry`,'POST',{},'admin')).status,200);
  assert.equal(db.prepare('SELECT delivery_status FROM inquiries WHERE id=?').get(id).delivery_status,'delivered');
  await request(`/api/admin/inquiries/${id}/retry`,'POST',{},'admin');
  assert.equal(sent.filter(n=>n.idempotencyKey===`inquiry:${id}:servesowner`).length,1);
});

// ---- Landing area card: firm counts and wait times ----
const fresh=new Date().toISOString(),old=new Date(Date.now()-90*864e5).toISOString();
const intake=(status,leadTimeDays,updatedAt=fresh)=>({status,leadTimeDays,updatedAt,stale:Date.now()-Date.parse(updatedAt)>60*864e5});

test('wait stats: median and middle-half range from fresh answers by firms still taking work',()=>{
  const w=waitStats([intake('accepting',7),intake('limited',14),intake('waitlist',21),intake('accepting',90),intake('accepting',10)]);
  assert.equal(w.firms,5);assert.equal(w.medianDays,14);assert.equal(w.lowDays,10);assert.equal(w.highDays,21);assert.deepEqual(w.answers,[]);
  assert.equal(w.waitlist,1);assert.equal(w.total,5);
  // Not taking work, stale, unstated and unknown answers are left out; one or two answers are listed as they are.
  const few=waitStats([intake('not_accepting',3),intake('accepting',30,old),intake('accepting',null),{status:'unknown',label:'x'},intake('accepting',12),intake('limited',5)]);
  assert.equal(few.firms,2);assert.deepEqual(few.answers,[5,12]);assert.equal(few.lowDays,null);assert.equal(few.highDays,null);
  const none=waitStats([]);assert.equal(none.firms,0);assert.equal(none.medianDays,null);
});

test('search returns area stats for the area, unaffected by the visitor\'s filters',async()=>{
  const {request}=harness();
  const all=await request('/api/directory/search?where=85004');
  assert.equal(all.status,200,JSON.stringify(all.body));
  const a=all.body.areaStats;
  assert.equal(a.listsArea,all.body.counts.covered);
  assert.equal(a.nearby,all.body.counts.uncertain+all.body.counts.unknown);
  assert.equal(a.wait.firms,1);assert.deepEqual(a.wait.answers,[10]); // only the fixture firm that states a lead time
  const filtered=await request('/api/directory/search?where=85004&accepting=1&verified=1');
  assert.deepEqual(filtered.body.areaStats,a,'filters change the list, not the area card');
  // Aggregates only: no firm ids, names or contact details in the card's data.
  assert.doesNotMatch(JSON.stringify(a),/stg-|Staging|@|602/);
});

test('statewide area stats for a state picked on its own',async()=>{
  const {request}=harness();
  const az=await request('/api/directory/area-stats?state=AZ');
  assert.equal(az.status,200);
  assert.equal(az.body.state,'AZ');
  assert.equal(az.body.areaStats.listsArea,2); // two fixture firms list Arizona counties
  assert.equal(az.body.areaStats.wait.firms,1);
  assert.deepEqual((await request('/api/directory/area-stats?state=Arizona')).body,az.body);
  const vt=await request('/api/directory/area-stats?state=VT');
  assert.deepEqual([vt.body.areaStats.listsArea,vt.body.areaStats.nearby,vt.body.areaStats.wait.firms],[0,0,0]);
  assert.equal((await request('/api/directory/area-stats?state=ZZ')).status,400);
  assert.equal((await request('/api/directory/area-stats')).status,400);
});

test('area card wording',()=>{
  assert.equal(daysPhrase(3),'this week');assert.equal(daysPhrase(10),'about 10 days');
  assert.equal(daysPhrase(14),'about 2 weeks');assert.equal(daysPhrase(17),'about 2–3 weeks');assert.equal(daysPhrase(75),'2+ months');
  assert.equal(waitLine(null).text,'Wait times not shared by firms here yet');
  assert.equal(waitLine({firms:1,answers:[10],medianDays:10,lowDays:null,highDays:null}).text,'1 firm says about 10 days');
  assert.equal(waitLine({firms:2,answers:[14,14],medianDays:14}).text,'2 firms say about 2 weeks');
  assert.equal(waitLine({firms:4,answers:[],medianDays:17,lowDays:14,highDays:21}).text,'Typical wait: about 2–3 weeks');
  assert.match(waitLine({firms:4,answers:[],medianDays:17,lowDays:14,highDays:21}).detail,/4 firms/);
  assert.deepEqual(countLines({listsArea:1,nearby:2}),{main:'1 surveying firm lists this area',extra:'2 more nearby'});
  assert.deepEqual(countLines({listsArea:0,nearby:0}),{main:'No firm lists this area yet',extra:''});
  assert.deepEqual(countLines({listsArea:0,nearby:1}),{main:'No firm lists this area yet',extra:'1 firm nearby'});
  assert.deepEqual(countLines({listsArea:0,nearby:2},'Arizona'),{main:'No firm lists Arizona yet',extra:'2 firms with an office there'});
  assert.equal(countLines({listsArea:1,nearby:0},'Arizona').main,'1 surveying firm serves Arizona');
  assert.equal(countLines({listsArea:14,nearby:3},'Arizona').main,'14 surveying firms serve Arizona');
  assert.equal(waitlistLine({waitlist:2,total:5}),'2 of 5 have a waitlist');assert.equal(waitlistLine({waitlist:0,total:5}),'');
});

test('homeowners get an email receipt; firms show their reply time; verified clients\' reviews come first', async()=>{
  const {db,request}=harness();
  const mails=[];const prev=globalThis.fetch;
  globalThis.fetch=async(url,init)=>{if(String(url).startsWith('https://api.resend.com/')){mails.push(JSON.parse(init.body));return new Response('{}');}return prev(url,init);};
  try{
    const OWNER='a21fd41c-7991-4d55-ae8b-fa8e1f9006d2';
    assert.equal((await request('/api/admin/keys','PUT',{resendKey:'re_abcdefghijklmnopqrstuv',emailFrom:'hello@scout.test'},OWNER)).status,200);
    const r=await request('/api/firms/stg-serves/inquiries','POST',quote('rc1'),'home');
    assert.equal(r.status,200,JSON.stringify(r.body));
    await new Promise(res=>setTimeout(res,20));
    const m=mails.find(x=>x.to?.[0]===quote('x').contact.email);
    assert.ok(m,'receipt emailed');assert.match(m.subject,new RegExp(r.body.inquiry.reference));assert.match(m.text,/My requests|\?mode=requests/);
  }finally{globalThis.fetch=prev;}
  // Reply stats need 3 requests at least 2 days old: 2 answered (2h and 6h), 1 not.
  const at=d=>new Date(Date.now()-d*864e5).toISOString(),plus=(iso,h)=>new Date(Date.parse(iso)+h*36e5).toISOString();
  [[2,true],[6,true],[0,false]].forEach(([h,answered],i)=>{const c=at(10+i);
    db.prepare("INSERT INTO inquiries(id,user_id,company_id,reference,idem_key,project_type,site,contact,status,created_at,responded_at)VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(`rs${i}`,'u','stg-serves',`R${i}`,`rk${i}`,'boundary','{}','{}',answered?'acknowledged':'received',c,answered?plus(c,h):null);});
  const c=(await request('/api/companies/stg-serves')).body.company;
  assert.deepEqual(c.reply,{n:3,rate:67,hours:6},'the request sent a moment ago is too new to count');
  // A verified client's review is listed before newer ones.
  db.prepare("UPDATE inquiries SET status='won',user_id='client' WHERE id='rs0'").run();
  for(const [id,u,d] of [['rv1','client',at(30)],['rv2','stranger',at(1)]])
    db.prepare("INSERT INTO reviews(id,company_id,user_id,username,rating,text,status,created_at)VALUES(?,?,?,?,?,?,'published',?)").run(id,'stg-serves',u,u,5,'Great',d);
  const list=(await request('/api/companies/stg-serves/reviews')).body.reviews;
  assert.equal(list[0].id,'rv1');assert.equal(list[0].verifiedClient,true);
});
