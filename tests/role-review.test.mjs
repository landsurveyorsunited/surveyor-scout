// Imported role review: publication rules, decisions, bulk preview, reversal and reconciliation.
// In-memory database, staging fixtures only, mocked link checks.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-feed-items.json',import.meta.url),'utf8'));
globalThis.fetch=async(url)=>{
  const u=String(url);
  if(u.includes('nominatim')||u.includes('zippopotam')||u.includes('fcc.gov'))return new Response('[]',{status:200});
  const status=u.includes('gone410')?410:u.includes('down')?503:200;
  return new Response('<html></html>',{status});
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const sent=[];const ctl={fail:0};
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(n){if(ctl.fail>0){ctl.fail--;throw new Error('down');}if(!sent.some(s=>s.idempotencyKey===n.idempotencyKey))sent.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user='admin'){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const now=new Date().toISOString(),posted=new Date(Date.now()-3*864e5).toISOString(),old=new Date(Date.now()-20*864e5).toISOString();
  db.prepare("INSERT INTO import_batches(id,status,dry_run,created_at) VALUES ('stg-batch','preview',1,?)").run(now);
  for(const s of fx.sources){
    db.prepare("INSERT INTO feed_sources(id,name,kind,enabled) VALUES (?,?,'jobs',1)").run(s.id,s.name);
    if(s.terms)db.prepare('INSERT INTO feed_source_terms(source_id,listing,evidence,decided_by,decided_at) VALUES (?,?,?,?,?)').run(s.id,s.terms,'Staging: written permission on file','admin',now);
  }
  for(const i of fx.items){
    const src=fx.sources.find(s=>s.id===i.source);
    db.prepare(`INSERT INTO feed_items(id,source_id,source_name,batch_id,link,title,published_at,excerpt,raw,extracted,decision,first_seen_at,last_seen_at) VALUES (?,?,?,?,?,?,?,?,?,?,'ready',?,?)`)
      .run(i.id,i.source,src.name,'stg-batch',i.link,i.title,posted,i.text,JSON.stringify({title:i.title,link:i.link,text:i.text}),
        JSON.stringify({title:i.title,company:i.company,city:i.city,state:i.state,remote:!!i.remote,country:'US',salary:i.salary,employmentType:'Full-time',action:'create'}),old,old);
  }
  return {db,request,sent,ctl};
}
const reasons=(list,id)=>list.find(x=>x.id===id).reasons.map(r=>r.code);
const board=async(request)=>(await request('/api/jobs/search?q=')).body.jobs;

test('imported roles: publish, hold, merge, close, reverse, with reconciled counts',async()=>{
  const {db,request,sent,ctl}=harness();
  // Opening counts.
  let counts=(await request('/api/role-review/counts')).body;
  assert.equal(counts.publicJobs,0);
  const opening=Object.values(counts.bySource).reduce((n,s)=>n+s.pending+s.held+s.published+s.merged+s.closed,0);
  assert.equal(opening,8);
  assert.equal((await request('/api/role-review/counts','GET',undefined,'stranger')).status,403);
  // Before any live check nothing is current; reasons say exactly why.
  let list=(await request('/api/role-review')).body.items;
  assert.ok(reasons(list,'fi-stg-publish-000000001').includes('NOT_RECENTLY_CONFIRMED'));
  // Off-topic roles leave the waiting list as a recorded, reversible system closure.
  assert.ok(!list.some(x=>x.id==='fi-stg-offtopic-000008'),'off-topic role is not in the waiting list');
  const offTopic=(await request('/api/role-review?state=closed')).body.items.find(x=>x.id==='fi-stg-offtopic-000008');
  assert.ok(offTopic.reasons.some(r=>r.code==='NOT_SURVEYING_ROLE'));
  assert.equal(offTopic.history[0].by,'system');assert.equal(offTopic.history[0].reason,'Not a land surveying role');
  assert.ok(reasons(list,'fi-stg-noemployer-00002').includes('UNKNOWN_EMPLOYER'));
  assert.ok(reasons(list,'fi-stg-duplicate-000003').includes('SOURCE_PERMISSION_UNKNOWN'));
  assert.ok(reasons(list,'fi-stg-deadline-000007').includes('DEADLINE_PASSED'));
  assert.ok(reasons(list,'fi-stg-deadline-000007').includes('AMBIGUOUS_APPLY_URL'));
  // Freshness and completeness order: the queue is sorted, fields are present.
  const first=list[0];
  for(const k of ['sourceName','canonicalUrl','originalUrl','title','firstSeenAt','freshness','completeness','duplicates'])assert.ok(k in first,k);
  // Link checks: 200 confirms, 503 is temporary (not a closure), 410 is a confirmed closure.
  for(let i=0;i<2;i++)await request('/api/role-review/check','POST',{limit:12});
  list=(await request('/api/role-review?state=all')).body.items;
  assert.ok(!reasons(list,'fi-stg-publish-000000001').includes('NOT_RECENTLY_CONFIRMED'));
  assert.ok(reasons(list,'fi-stg-tempfail-000005').includes('LINK_TEMPORARY_FAILURE'));
  assert.notEqual(list.find(x=>x.id==='fi-stg-tempfail-000005').state,'closed');
  assert.equal(list.find(x=>x.id==='fi-stg-removed-0000006').state,'closed');
  // The employer's own posting is preferred as the application destination; the source link is kept.
  const pub=list.find(x=>x.id==='fi-stg-publish-000000001');
  assert.equal(pub.canonicalUrl,'https://gulfsurvey.example.test/careers/party-chief');assert.equal(pub.originalUrl,'https://board.example.test/jobs/1-ok');
  assert.ok(pub.publishable,JSON.stringify(pub.reasons));

  // A seeker with a saved-search alert (delivery failing for now, so alerts wait in the outbox).
  await request('/api/seeker/preferences','PUT',{consent:{recommendations:true,alerts:true}},'seeker');
  await request('/api/seeker/searches','POST',{name:'Survey jobs',query:{q:'survey'},alert:true},'seeker');
  ctl.fail=1000;

  // Publish reaches public search, with attribution and the application destination.
  let r=await request('/api/role-review/fi-stg-publish-000000001','POST',{decision:'publish'});
  assert.equal(r.status,200,JSON.stringify(r.body));
  let jobs=await board(request);
  const live=jobs.find(j=>j.title==='Survey Party Chief');
  assert.ok(live);assert.equal(live.sourcing.kind,'imported');assert.match(live.sourcing.label,/Staging Association Board/);
  assert.equal(live.applyDestination.url,'https://gulfsurvey.example.test/careers/party-chief');
  assert.equal(live.applyDestination.original,'https://board.example.test/jobs/1-ok');
  assert.equal(live.salaryRange,'$28 - $34/hour');
  // Retry-safe: publishing again changes nothing.
  assert.equal((await request('/api/role-review/fi-stg-publish-000000001','POST',{decision:'publish'})).status,409);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM jobs").get().n,1);

  // Held role stays private: it cannot be published, and a hold needs a reason.
  assert.equal((await request('/api/role-review/fi-stg-noemployer-00002','POST',{decision:'publish'})).status,409);
  assert.equal((await request('/api/role-review/fi-stg-noemployer-00002','POST',{decision:'hold'})).status,409);
  r=await request('/api/role-review/fi-stg-noemployer-00002','POST',{decision:'hold',reason:'Waiting for the employer name from the association'});
  assert.equal(r.body.to,'held');
  assert.ok(!(await board(request)).some(j=>/Birmingham/.test(j.title)));

  // Duplicate collapses to one public result.
  list=(await request('/api/role-review')).body.items;
  assert.ok(reasons(list,'fi-stg-duplicate-000003').includes('DUPLICATE_OF_PUBLISHED'));
  assert.equal((await request('/api/role-review/fi-stg-duplicate-000003','POST',{decision:'merge',targetId:'fi-stg-publish-000000001'})).body.to,'merged');
  assert.equal((await board(request)).filter(j=>j.title==='Survey Party Chief').length,1);

  // Bulk: preview, then apply exactly what was previewed; a stale token is refused.
  const prev=(await request('/api/role-review/bulk','POST',{itemIds:['fi-stg-toclose-0000004','fi-stg-offtopic-000008'],decision:'publish',preview:true})).body;
  assert.equal(prev.willChange,1);assert.match(prev.outcomes.find(o=>o.id==='fi-stg-offtopic-000008').why,/NOT_SURVEYING_ROLE/);
  assert.equal((await request('/api/role-review/bulk','POST',{itemIds:['fi-stg-toclose-0000004','fi-stg-offtopic-000008'],decision:'publish',preview:false,token:'stale'})).status,409);
  const applied=(await request('/api/role-review/bulk','POST',{itemIds:['fi-stg-toclose-0000004','fi-stg-offtopic-000008'],decision:'publish',preview:false,token:prev.token})).body;
  assert.equal(applied.applied,1);
  const tech=(await board(request)).find(j=>j.title==='Survey Technician');
  assert.ok(tech);assert.equal(tech.salaryRange,'','unreadable pay is not shown');
  const techJob='job-feed-'+'fi-stg-toclose-0000004'.slice(3,23);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM notification_outbox WHERE job_id=? AND status='pending'").get(techJob).n>=1,'an alert is waiting');

  // Close: needs a reason; drops out of search and cancels the waiting alert.
  assert.equal((await request('/api/role-review/fi-stg-toclose-0000004','POST',{decision:'close'})).status,409);
  r=await request('/api/role-review/fi-stg-toclose-0000004','POST',{decision:'close',reason:'Employer confirmed the role is filled'});
  assert.equal(r.body.to,'closed');
  assert.ok(!(await board(request)).some(j=>j.title==='Survey Technician'));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM notification_outbox WHERE job_id=? AND status='pending'").get(techJob).n,0);
  ctl.fail=0;
  await request('/api/maintenance/run','POST',{});
  assert.ok(!sent.some(n=>n.idempotencyKey.includes(techJob)),'no stale alert after closing');

  // Reverse the wrong closure: the role returns, history keeps both decisions.
  list=(await request('/api/role-review?state=all')).body.items;
  const hist=list.find(x=>x.id==='fi-stg-toclose-0000004').history;
  const closeDecision=hist.find(h=>h.decision==='close');
  assert.equal((await request(`/api/role-review/decisions/${closeDecision.id}/reverse`,'POST',{})).status,400);
  assert.equal((await request(`/api/role-review/decisions/${closeDecision.id}/reverse`,'POST',{reason:'Closed the wrong role'})).status,200);
  assert.ok((await board(request)).some(j=>j.title==='Survey Technician'));
  assert.equal((await request(`/api/role-review/decisions/${closeDecision.id}/reverse`,'POST',{reason:'again'})).status,409);
  list=(await request('/api/role-review?state=all')).body.items;
  assert.deepEqual(list.find(x=>x.id==='fi-stg-toclose-0000004').history.map(h=>h.decision).sort(),['close','publish','reverse']);

  // Re-running the batch commit is retry-safe: no new jobs, no duplicates.
  await request('/api/imports/commit','POST',{batchId:'stg-batch',limit:10});
  await request('/api/imports/commit','POST',{batchId:'stg-batch',limit:10});
  assert.equal(db.prepare("SELECT COUNT(*) n FROM jobs").get().n,2);

  // Ending counts reconcile with the opening total; nothing was lost or invented.
  counts=(await request('/api/role-review/counts')).body;
  const s=Object.values(counts.bySource).reduce((a,x)=>{for(const k of ['pending','held','published','merged','closed'])a[k]+=x[k];return a;},{pending:0,held:0,published:0,merged:0,closed:0});
  assert.equal(s.pending+s.held+s.published+s.merged+s.closed,opening);
  assert.deepEqual(s,{pending:2,held:1,published:2,merged:1,closed:2});
  // An operator who reverses the off-topic closure keeps that decision: the sweep doesn't close it again.
  const sweep=(await request('/api/role-review?state=closed')).body.items.find(x=>x.id==='fi-stg-offtopic-000008').history.find(h=>h.decision==='close');
  assert.equal((await request(`/api/role-review/decisions/${sweep.id}/reverse`,'POST',{reason:'Operator: actually a survey role'})).status,200);
  await request('/api/maintenance/run','POST',{});
  assert.equal((await request('/api/role-review')).body.items.find(x=>x.id==='fi-stg-offtopic-000008')?.state,'pending');
  assert.equal(counts.publicJobs,2);
  assert.equal(counts.lsuJobsBoard.configured,false);
});
