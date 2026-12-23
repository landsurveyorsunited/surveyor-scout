// Affiliate backfill acceptance checks: in-memory database, local fixture feeds (tests/fixtures/affiliate), mocked network.
// The admin-side sync engine (src/services/affiliateSync.ts) runs here exactly as it does in the admin's browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
import {runSync,testConnection,previewSample,classify,location,reportRows,readiness} from '../src/services/affiliateSync.ts';
import {withDefaults} from '../src/services/affiliateService.ts';

const fx=JSON.parse(readFileSync(new URL('./fixtures/staging-jobs.json',import.meta.url),'utf8'));
const feed=(f)=>readFileSync(new URL(`./fixtures/affiliate/${f}`,import.meta.url),'utf8');
const TOKEN='sig-SECRET-7f3a9c2b11d0';
const API_KEY='apikey-SECRET-55aa77bb99';
let xmlFile='feed-xml.xml',fail500=false;
const requested=[];
globalThis.fetch=async(url,opts={})=>{
  const u=new URL(String(url));
  requested.push({host:u.hostname,headers:opts.headers||{}});
  if(u.hostname==='nominatim.openstreetmap.org'){
    const hit=fx.places[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
    return new Response(JSON.stringify(hit?[{lat:String(hit[0]),lon:String(hit[1])}]:[]),{status:200});
  }
  if(u.hostname==='feeds.fixture-feed.test'){
    if(u.searchParams.get('token')!==TOKEN)return new Response('denied',{status:403});
    if(fail500)return new Response('boom',{status:500});
    if(u.pathname==='/redirect')return new Response(null,{status:302,headers:{location:'http://169.254.169.254/latest/meta-data'}});
    if(u.pathname==='/doctype.xml')return new Response(feed('feed-doctype.xml'),{status:200});
    if(u.pathname==='/echo')return new Response(feed('feed-echo.xml').replace('__TOKEN__',TOKEN),{status:200});
    if(u.pathname==='/explode')throw new TypeError(`fetch failed for ${u.href}`);
    if(u.pathname==='/slow')throw new DOMException('The operation timed out.','TimeoutError');
    return new Response(feed(xmlFile),{status:200,headers:{'content-type':'application/xml'}});
  }
  if(u.hostname==='api.fixture-api.test'){
    if(opts.headers?.Authorization!==`Bearer ${API_KEY}`)return new Response('{}',{status:401});
    return new Response(feed(`api-page${Math.min(Number(u.searchParams.get('p')||1),3)}.json`),{status:200});
  }
  throw new Error(`unexpected fetch ${u.href}`);
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
    NOTIFICATIONS:{async send(){return {delivered:1};}}};
  const bodies=[];
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();bodies.push(text);let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  // The browser's api() helper, signed in as an admin.
  const api=async(path,opts={})=>{const r=await request(path,opts.method||(opts.body!==undefined?'POST':'GET'),opts.body,'admin');if(r.status>=400)throw Object.assign(new Error(r.body?.error||`HTTP ${r.status}`),{status:r.status});return r.body;};
  const prov=async(id)=>withDefaults((await api(`/api/admin/aff/p/${id}/detail`)).provider);
  const t='2026-01-01T00:00:00.000Z';
  for(const c of fx.companies){
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner,c.owner,JSON.stringify(c.data),t,t);
    db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
    db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t);
  }
  for(const o of fx.offices)db.prepare('INSERT INTO org_offices(id,company_id,label,city,state,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?,?)').run(o.id,o.company,o.label,o.city,o.state,'staging-fixture',t,t);
  for(const u of ['texowner','seeker'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,t);
  return {db,request,api,prov,bodies};
}
const LONG='Lead a two-person field crew on boundary, topographic and construction staking projects across the region. Company truck provided.';
async function publishDirect(request){
  const r=await request('/api/org/stg-tx/jobs','POST',{title:'Party Chief',description:LONG,roleFamily:'party_chief',seniority:'mid',workStyle:'field',reportingOfficeId:'off-tx-houston',
    projectTypes:['boundary'],equipment:['Trimble S7'],software:['Trimble Access'],travel:{level:'occasional',percent:10},compensation:{type:'hourly',min:26,max:34},credentials:[],employmentType:'Full-time'},'texowner');
  assert.equal(r.status,200,JSON.stringify(r.body));
  assert.equal((await request(`/api/jobs/${r.body.job.id}/transition`,'POST',{action:'publish'},'texowner')).status,200);
  return r.body.job.id;
}
const MARKETS=['FL','GA','SC','TX','NC','CA'];
async function publishing(api,id,body){
  const a=await api(`/api/admin/aff/p/${id}/publishing`,{body});
  assert.equal(a.needsConfirm,true,'publishing changes are confirmed after the impact is shown');
  const b=await api(`/api/admin/aff/p/${id}/publishing`,{body:{...body,confirm:true}});
  return {impact:a.impact,provider:withDefaults(b.provider)};
}
async function connectXml(api,{snapshot=true,path='/feed.xml'}={}){
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{mode:'xml',config:{hosts:['feeds.fixture-feed.test'],format:'xml',itemTag:'job',snapshot,auth:{placement:'url'}}}});
  return api('/api/admin/aff/p/jooble/credential',{method:'PUT',body:{kind:'signed_feed_url',value:`https://feeds.fixture-feed.test${path}?token=${TOKEN}`}});
}
const approveAll=async(api,provider)=>{const rows=(await api(`/api/admin/aff/jobs?provider=${provider}`)).jobs.filter(r=>r.status==='staged'&&r.relevance!=='rejected'&&!r.dup_of_direct);return api('/api/admin/aff/decide',{body:{decision:'approve',ids:rows.map(r=>r.id)}});};

test('relevance rules and location parsing',()=>{
  const c=(t,d)=>classify(t,d).relevance;
  assert.equal(c('Professional Land Surveyor (PLS)'),'relevant');
  assert.equal(c('RPLS - Project Surveyor'),'relevant');
  assert.equal(c('Survey Party Chief'),'relevant');
  assert.equal(c('Surveyor-in-Training'),'relevant');
  assert.equal(c('Quantity Surveyor'),'rejected');
  assert.equal(c('Insurance Surveyor'),'rejected');
  assert.equal(c('Building Surveyor'),'rejected');
  assert.equal(c('Survey Technician','Call customers for satisfaction survey questionnaires for market research.'),'rejected');
  assert.equal(c('Survey Technician','Run a total station on boundary surveys.'),'relevant');
  assert.equal(c('Surveyor'),'rejected','ambiguous without context');
  assert.equal(c('GIS Analyst'),'adjacent');
  assert.equal(c('Utility Locator'),'adjacent');
  assert.equal(location('Charlotte, North Carolina 28202','','','').label,'Charlotte, NC');
  assert.equal(location('Florida','','','').precision,'state');
  assert.equal(location('','Tampa','FL','').label,'Tampa, FL');
});

test('affiliate admin is admin-only and every provider starts unconfigured and unpublished',async()=>{
  const {request,api}=harness();
  for(const user of [undefined,'seeker'])for(const [path,method,body] of [['/api/admin/aff','GET'],['/api/admin/aff/jobs','GET'],['/api/admin/aff/perf?since=2026-01-01','GET'],
    ['/api/admin/aff/p/jooble/detail','GET'],['/api/admin/aff/p/jooble/update','PATCH',{onboarding:'approved'}],['/api/admin/aff/p/jooble/credential','PUT',{kind:'api_key',value:'abcdefghijk'}],
    ['/api/admin/aff/p/jooble/fetch','POST',{}],['/api/admin/aff/p/jooble/ingest','POST',{runId:'run-abcdefgh',records:[]}],['/api/admin/aff/settings','PUT',{backfillEnabled:true}],
    ['/api/admin/aff/decide','POST',{decision:'approve',ids:['x']}],['/api/admin/aff/p/jooble/report','POST',{}],['/api/admin/aff/p/jooble/publishing','POST',{publishing:'live'}]])
    assert.equal((await request(path,method,body,user)).status,403,`${method} ${path} as ${user||'anonymous'}`);
  const r=await api('/api/admin/aff');
  assert.equal(r.providers.length,18);assert.equal(r.settings.backfillEnabled,false);
  for(const p of r.providers.map(withDefaults)){assert.equal(p.onboarding,'not_started');assert.equal(p.health,'unconfigured');assert.equal(p.publishing,'disabled');assert.equal(p.credential.status,'none');}
  const f=await api('/api/admin/aff/p/talent/fetch',{body:{}});
  assert.equal(f.ok,false);assert.equal(f.empty,true,'unconfigured providers report what is missing instead of fetching');
  await assert.rejects(api('/api/admin/aff/settings',{method:'PUT',body:{backfillEnabled:true}}),/Publish at least one/);
  await assert.rejects(api('/api/admin/aff/p/jooble/publishing',{body:{publishing:'live'}}),/Not ready/);
});

test('URL safety: private hosts, IP literals, secrets in plain URLs, unsafe redirects, XXE, leaks and timeouts',async()=>{
  const {api,prov,db,bodies}=harness();
  for(const h of ['127.0.0.1','localhost','169.254.169.254','metadata.google.internal','10.0.0.5','[::1]','printer.local'])
    await assert.rejects(api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{hosts:[h]}}}),/not an allowed host/,h);
  await assert.rejects(api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{hosts:['feeds.fixture-feed.test'],endpoint:'http://feeds.fixture-feed.test/feed.xml'}}}),/HTTPS/);
  await assert.rejects(api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{hosts:['feeds.fixture-feed.test'],endpoint:`https://feeds.fixture-feed.test/feed.xml?token=${TOKEN}`}}}),/credential/);
  await assert.rejects(api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{hosts:['feeds.fixture-feed.test'],endpoint:'https://other-host.test/feed.xml'}}}),/not a verified host/);
  await assert.rejects(api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{issuedPortalUrl:'http://portal.example.com'}}),/HTTPS/);
  const ok=await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{issuedPortalUrl:'https://portal.example.com/publisher'}});
  assert.equal(ok.provider.issuedPortalUrl,'https://portal.example.com/publisher');
  await connectXml(api,{path:'/redirect'});
  let r=await api('/api/admin/aff/p/jooble/fetch',{body:{}});
  assert.equal(r.ok,false);assert.match(r.error,/HTTPS|not allowed/);
  await connectXml(api,{path:'/doctype.xml'});
  await assert.rejects(testConnection(api,await prov('jooble')),/DOCTYPE/);
  await connectXml(api,{path:'/explode'});
  r=await api('/api/admin/aff/p/jooble/fetch',{body:{}});
  assert.equal(r.ok,false);
  await connectXml(api,{path:'/slow'});
  r=await api('/api/admin/aff/p/jooble/fetch',{body:{}});
  assert.match(r.error,/Timed out/);
  // A feed that echoes its signed URL never hands the token to the browser.
  await connectXml(api,{path:'/echo'});
  r=await api('/api/admin/aff/p/jooble/fetch',{body:{}});
  assert.equal(r.ok,true);assert.ok(!r.text.includes(TOKEN));assert.match(r.text,/\[redacted\]/);
  assert.ok(!bodies.join('\n').includes(TOKEN),'token in a response');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM aff_providers').all()).includes(TOKEN),'token outside the credential table');
});

test('end to end: test, private preview, review, publish, backfill, dedupe, save, expire, pause, reporting',async()=>{
  const {request,api,prov,db,bodies}=harness();
  const directId=await publishDirect(request);
  let s=await request('/api/jobs/search?q=survey');
  assert.equal(s.status,200);assert.equal(s.body.partnerJobs,undefined,'backfill off by default');
  assert.deepEqual((await request('/api/jobs/partners?q=survey')).body.jobs,[]);

  const cred=await connectXml(api);
  assert.equal(cred.provider.credential.hint,'https://feeds.fixture-feed.test/… (signed URL)');
  assert.equal(cred.provider.health,'ready_to_test');
  let p=await prov('jooble');
  const t=await testConnection(api,p);
  assert.equal(t.items,10);assert.equal(t.itemTag,'job');assert.equal(t.mapped.title,true);
  p=await prov('jooble');assert.equal(p.health,'connected');
  const pv=await previewSample(api,p,MARKETS);
  assert.equal(pv.samples.length,10);
  assert.equal(pv.samples.find(x=>x.title==='Quantity Surveyor').relevance,'rejected');
  assert.equal(pv.samples.find(x=>x.title==='GIS Analyst').relevance,'adjacent');
  assert.ok(pv.samples.find(x=>x.title==='Instrument Operator').problems.some(x=>/Outside approved markets/.test(x)));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='aff_jobs'").get().n?db.prepare('SELECT COUNT(*) AS n FROM aff_jobs').get().n:0,0,'preview stores nothing');
  // Storing needs approval and permission, enforced by the server.
  assert.equal(readiness(p).canSync,false);
  let res=await runSync(api,p,MARKETS);
  assert.equal(res.status,'failed');assert.match(res.error,/Onboarding/);
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{onboarding:'approved',permissions:{storeListings:'allowed'}}});
  p=await prov('jooble');
  res=await runSync(api,p,MARKETS);
  assert.equal(res.status,'success',JSON.stringify(res));
  assert.equal(res.counts.received,10);assert.equal(res.counts.invalid,2,'missing URL and expired');assert.equal(res.counts.outsideMarkets,1,'Colorado');
  const rows=db.prepare('SELECT * FROM aff_jobs').all();
  assert.equal(rows.length,7);
  assert.ok(rows.every(x=>x.status==='staged'),'first batch is staged, not public');
  const pc=rows.find(x=>JSON.parse(x.data).title==='Party Chief');
  assert.equal(pc.dup_of_direct,directId,'partner copy of a direct posting is linked to it');
  assert.equal(JSON.parse(rows.find(x=>JSON.parse(x.data).title==='Survey Crew Chief').data).precision,'state');
  assert.match(JSON.parse(rows.find(x=>JSON.parse(x.data).title.startsWith('Professional')).data).excerpt,/boundary & ALTA/);
  // Repeated syncs are idempotent.
  res=await runSync(api,await prov('jooble'),MARKETS);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM aff_jobs').get().n,7);

  // Preview mode stays private; live needs display + tracking permissions and an approved first batch.
  await publishing(api,'jooble',{publishing:'preview'});
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{permissions:{searchCards:'allowed',trackingConfirmed:'allowed'}}});
  await assert.rejects(api('/api/admin/aff/p/jooble/publishing',{body:{publishing:'live'}}),/first preview batch/);
  const ap=await approveAll(api,'jooble');
  assert.equal(ap.count,4,'PLS, NC technician, GIS, FL crew chief');
  assert.equal(db.prepare('SELECT status FROM aff_jobs WHERE id=?').get(pc.id).status,'staged','copies of direct postings are not approved');
  const live=await publishing(api,'jooble',{publishing:'live'});
  assert.equal(live.impact.approved,4);assert.equal(live.impact.backfillEnabled,false);
  assert.deepEqual((await request('/api/jobs/partners?q=survey')).body.jobs,[],'backfill switch still off');
  await api('/api/admin/aff/settings',{method:'PUT',body:{backfillEnabled:true}});

  s=await request('/api/jobs/search?q=survey');
  const partner=s.body.partnerJobs;
  assert.ok(partner?.length>=2,JSON.stringify(s.body));
  const pls=partner.find(j=>j.title.startsWith('Professional'));
  assert.equal(pls.applyUrl,'https://track.fixture-feed.test/c/x-1?pid=ss','original tracking URL untouched');
  assert.equal(pls.provider.name,'Jooble');assert.equal(pls.disclosure,'Surveyor Scout may earn a commission from this listing.');
  assert.ok(!partner.some(j=>j.title==='Party Chief'),'direct posting wins');
  assert.ok(!partner.some(j=>j.title==='GIS Analyst'),'adjacent roles only through their own filter');
  assert.ok(!partner.some(j=>/Quantity/.test(j.title)));
  const fl=partner.find(j=>j.title==='Survey Crew Chief');assert.equal(fl.approximate,true);assert.equal(fl.location,'Florida (statewide)');
  assert.deepEqual((await request('/api/jobs/search?roleFamily=gis_mapping')).body.partnerJobs.map(j=>j.title),['GIS Analyst']);
  assert.equal((await request('/api/jobs/search?q=survey&minPay=30&payType=hourly')).body.partnerJobs,undefined,'filters partner data cannot satisfy exclude partners');
  // Stable pagination without repeats; enough direct jobs means no fill.
  await api('/api/admin/aff/settings',{method:'PUT',body:{partnerCap:2}});
  const p1=(await request('/api/jobs/partners?directCount=0')).body,p2=(await request(`/api/jobs/partners?directCount=0&offset=${p1.next}`)).body;
  assert.equal(p1.jobs.length,2);assert.ok(p2.jobs.length>=1);assert.ok(p2.jobs.every(j=>!p1.jobs.some(k=>k.id===j.id)));
  await api('/api/admin/aff/settings',{method:'PUT',body:{partnerCap:10,minDirect:1}});
  assert.equal((await request('/api/jobs/search?q=party chief')).body.partnerJobs,undefined);
  await api('/api/admin/aff/settings',{method:'PUT',body:{minDirect:10}});
  assert.ok(!(await request('/api/jobs')).body.jobs.some(j=>String(j.id).startsWith('aff:')),'partner jobs stay out of the direct feed, sitemap and alerts');

  // Saving uses the source-aware id.
  assert.equal((await request(`/api/seeker/saved-jobs/${encodeURIComponent(pls.id)}`,'PUT',{status:'saved'},'seeker')).status,200);
  let saved=(await request('/api/seeker/saved-jobs','GET',undefined,'seeker')).body.saved;
  assert.equal(saved[0].job.partner,true);assert.equal(saved[0].job.open,true);assert.equal(saved[0].job.applyUrl,pls.applyUrl);
  // Our clicks stay separate from provider-reported results.
  assert.equal((await request('/api/aff/click','POST',{id:pls.id,kind:'outbound'})).status,200);
  assert.equal((await request('/api/aff/click','POST',{id:'aff:jooble:0000000000000000ffff',kind:'outbound'})).status,404);
  const perf=await api('/api/admin/aff/perf?since=2000-01-01');
  assert.equal(perf.clicks.find(c=>c.kind==='outbound').n,1);assert.ok(perf.clicks.find(c=>c.kind==='impression').n>0);assert.deepEqual(perf.reports,[]);
  const csv='date,state,clicks,applications,revenue\n2026-12-20,FL,12,1,3.60\n2026-12-21,NC,5,0,1.50\n';
  const rep=await reportRows(csv,'2026-12-01','2026-12-31','USD');
  const body={periodStart:'2026-12-01',periodEnd:'2026-12-31',currency:'USD',source:'manual import',...rep};
  assert.equal((await api('/api/admin/aff/p/jooble/report',{body})).rows,2);
  assert.equal((await api('/api/admin/aff/p/jooble/report',{body})).duplicate,true,'re-import is a no-op');
  assert.equal(JSON.parse(db.prepare('SELECT rows FROM aff_reports').get().rows).length,2);

  // A failed sync keeps listings and leaves direct search working.
  fail500=true;
  res=await runSync(api,await prov('jooble'),MARKETS);
  fail500=false;
  assert.equal(res.status,'failed');assert.match(res.error,/HTTP 500/);
  assert.equal((await prov('jooble')).health,'error');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM aff_jobs WHERE status='approved'").get().n,4,'approved listings survive a failed sync');
  assert.ok((await request('/api/jobs/search?q=survey')).body.partnerJobs.length>=2,'live provider stays live through a failed sync');
  assert.ok((await request('/api/jobs/search?q=party chief')).body.jobs.some(j=>j.id===directId),'direct search unaffected');
  // A shrunken feed without a snapshot contract removes nothing; a complete snapshot does.
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{snapshot:false}}});
  xmlFile='feed-xml-small.xml';
  res=await runSync(api,await prov('jooble'),MARKETS);
  assert.equal(res.status,'success');assert.equal(res.removed,0);
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{snapshot:true}}});
  res=await runSync(api,await prov('jooble'),MARKETS);
  assert.ok(res.removed>=1,JSON.stringify(res));
  assert.deepEqual((await request('/api/jobs/search?q=survey')).body.partnerJobs.map(j=>j.title),['Professional Land Surveyor (PLS)']);
  xmlFile='feed-xml.xml';

  // Expiry: the listing leaves results; the saved copy says it is unavailable and links to a search.
  db.prepare("UPDATE aff_jobs SET expires_at='2026-01-02T00:00:00.000Z' WHERE id=?").run(pls.id);
  const m=await request('/api/maintenance/run','POST',{},'admin');
  assert.ok(m.body.affiliate.expired>=1,JSON.stringify(m.body.affiliate));
  assert.equal((await request('/api/jobs/search?q=survey')).body.partnerJobs,undefined);
  saved=(await request('/api/seeker/saved-jobs','GET',undefined,'seeker')).body.saved;
  assert.equal(saved[0].job.open,false);assert.equal(saved[0].job.applyUrl,undefined);assert.match(saved[0].job.searchUrl,/^\/jobs\?q=/);
  assert.equal((await request(`/api/seeker/saved-jobs/${encodeURIComponent(pls.id)}`,'PUT',{status:'applied_external'},'seeker')).status,200,'status stays editable');

  // Pausing removes a provider's jobs from public results immediately; disconnect erases the credential.
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{config:{snapshot:false}}});
  await runSync(api,await prov('jooble'),MARKETS);
  await approveAll(api,'jooble');
  assert.ok((await request('/api/jobs/search?q=survey')).body.partnerJobs.length>=2);
  const pause=await publishing(api,'jooble',{publishing:'paused'});
  assert.ok(pause.impact.liveNow>=2);
  assert.equal((await request('/api/jobs/search?q=survey')).body.partnerJobs,undefined);
  assert.ok((await request('/api/jobs/search?q=party chief')).body.jobs.some(j=>j.id===directId));
  const dis=await publishing(api,'jooble',{action:'disconnect'});
  assert.equal(dis.provider.credential.status,'revoked');assert.equal(dis.provider.publishing,'disabled');assert.equal(dis.provider.health,'unconfigured');
  assert.equal(db.prepare('SELECT secret FROM aff_creds').get().secret,'');

  const everything=bodies.join('\n')+JSON.stringify(db.prepare('SELECT * FROM admin_log').all())+JSON.stringify(db.prepare('SELECT * FROM aff_providers').all());
  assert.ok(!everything.includes(TOKEN),'signed feed token leaked');
});

test('JSON API adapter: bearer credential, page pagination, cross-provider duplicates collapse to one listing',async()=>{
  const {request,api,prov,db,bodies}=harness();
  await connectXml(api);
  await api('/api/admin/aff/p/jooble/update',{method:'PATCH',body:{onboarding:'approved',permissions:{storeListings:'allowed',searchCards:'allowed',trackingConfirmed:'allowed'}}});
  await testConnection(api,await prov('jooble'));
  await runSync(api,await prov('jooble'),MARKETS);
  await approveAll(api,'jooble');
  await publishing(api,'jooble',{publishing:'live'});
  await api('/api/admin/aff/p/talent/update',{method:'PATCH',body:{mode:'json',onboarding:'approved',permissions:{storeListings:'allowed',searchCards:'allowed',trackingConfirmed:'allowed'},
    config:{hosts:['api.fixture-api.test'],endpoint:'https://api.fixture-api.test/v1/jobs?country=us',format:'json',itemsPath:'jobs',auth:{placement:'bearer'},
      pagination:{type:'page',param:'p',start:1,maxPages:5},map:{id:'jobId',title:'title',company:'company.name',location:'loc',posted:'posted',url:'link',description:'snippet'}}}});
  await assert.rejects(api('/api/admin/aff/p/talent/credential',{method:'PUT',body:{kind:'bearer',value:'has space x'}}),/spaces/);
  const c=await api('/api/admin/aff/p/talent/credential',{method:'PUT',body:{kind:'bearer',value:API_KEY}});
  assert.equal(c.provider.credential.hint,`…${API_KEY.slice(-4)}`);
  const t=await testConnection(api,await prov('talent'));
  assert.equal(t.mapped.title,true);assert.equal(t.mapped.company,true);
  const res=await runSync(api,await prov('talent'),MARKETS);
  assert.equal(res.status,'success',JSON.stringify(res));assert.equal(res.counts.received,3,'stopped on the empty page');
  const pls=db.prepare("SELECT provider_id,dup_group FROM aff_jobs WHERE json_extract(data,'$.title') LIKE 'Professional%'").all();
  assert.equal(pls.length,2);assert.equal(pls[0].dup_group,pls[1].dup_group,'same vacancy across providers shares a group');
  await approveAll(api,'talent');
  await publishing(api,'talent',{publishing:'live'});
  await api('/api/admin/aff/settings',{method:'PUT',body:{backfillEnabled:true,partnerCap:20,minDirect:20}});
  const s=await request('/api/jobs/search?q=survey');
  assert.equal(s.body.partnerJobs.filter(j=>j.title.startsWith('Professional')).length,1,'partner-only duplicate shown once');
  assert.ok(s.body.partnerJobs.some(j=>j.title==='Surveyor-in-Training'&&j.provider.id==='talent'));
  // A page cap that stops before the feed ends is a partial sync: nothing is removed even with a snapshot contract.
  await api('/api/admin/aff/p/talent/update',{method:'PATCH',body:{config:{snapshot:true,pagination:{type:'page',param:'p',start:1,maxPages:1}}}});
  const before=db.prepare("SELECT COUNT(*) AS n FROM aff_jobs WHERE provider_id='talent' AND status IN ('staged','approved')").get().n;
  const partial=await runSync(api,await prov('talent'),MARKETS);
  assert.equal(partial.status,'partial');assert.equal(partial.removed,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM aff_jobs WHERE provider_id='talent' AND status IN ('staged','approved')").get().n,before);
  // Revoking a live provider's credential pauses it.
  const r=await api('/api/admin/aff/p/talent/credential',{method:'DELETE'});
  assert.equal(r.provider.publishing,'paused');
  assert.ok(!(await request('/api/jobs/search?q=survey')).body.partnerJobs.some(j=>j.provider.id==='talent'));
  assert.ok(!bodies.join('\n').includes(API_KEY),'API key leaked');
  assert.ok(requested.filter(x=>x.headers.Authorization).every(x=>x.host==='api.fixture-api.test'),'bearer key only went to the verified host');
});
