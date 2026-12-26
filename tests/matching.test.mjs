// Jobs Desk / Talent Desk acceptance checks: in-memory database, made-up fixtures (tests/fixtures/matching.json), mocked network.
// Runs as one ordered scenario because the matching state (queue, flags, matches, notices) builds up step by step.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fx=JSON.parse(readFileSync(new URL('./fixtures/matching.json',import.meta.url),'utf8'));
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  if(u.hostname==='nominatim.openstreetmap.org'){
    const hit=fx.places[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
    return new Response(JSON.stringify(hit?[{lat:String(hit[0]),lon:String(hit[1])}]:[]),{status:200});
  }
  throw new Error(`unexpected fetch ${u.href}`);
};

const db=new DatabaseSync(':memory:');db.exec(schema);
const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),
  async all(){return {results:db.prepare(sql).all(...args)};},
  async first(){return db.prepare(sql).get(...args)||null;},
  async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
const sent=[];let aiCalls=0;
const notifications={async send(m){sent.push(m);return {delivered:1};}};
const env={DB:{prepare:(sql)=>query(sql),async batch(st){db.exec('BEGIN');try{const r=[];for(const s of st)r.push(await s.run());db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}}},
  NOTIFICATIONS:notifications,AI:{async chat(){aiCalls++;throw new Error('model unavailable');}}};
async function request(path,method='GET',body,user){
  const headers={'Content-Type':'application/json'};
  if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
  if(user==='admin')headers['x-websim-user-role']='admin';
  const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
  return {status:r.status,body:data};
}
const ok=async(...a)=>{const r=await request(...a);assert.ok(r.status<300,`${a[1]||'GET'} ${a[0]} → ${r.status} ${JSON.stringify(r.body)}`);return r.body;};
const admin=(path,method='GET',body)=>ok(path,method,body,'admin');
const one=(sql,...a)=>db.prepare(sql).get(...a);
const rows=(sql,...a)=>db.prepare(sql).all(...a);
// Work the durable queue the way the scheduler would, until it is empty.
async function drain(){for(let i=0;i<40;i++){await admin('/api/admin/mx/replay','POST',{ids:['-']});if(!one('SELECT COUNT(*) AS n FROM reco_events WHERE processed_at IS NULL AND attempts<5').n)return;}assert.fail('queue did not drain');}
const matchesOf=async(user)=>(await ok('/api/mx/matches','GET',undefined,user)).matches||[];

const t0='2026-01-01T00:00:00.000Z';
for(const c of fx.companies){
  db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner,c.owner,JSON.stringify(c.data),t0,t0);
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t0);
  db.prepare('INSERT INTO company_membership_periods(id,company_id,user_id,started_at) VALUES (?,?,?,?)').run(`p-${c.id}`,c.id,c.owner,t0);
}
for(const m of fx.members)db.prepare('INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,?,?)').run(m.company,m.user,m.role,t0);
for(const o of fx.offices)db.prepare('INSERT INTO org_offices(id,company_id,label,city,state,is_primary,source,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?,?)').run(o.id,o.company,o.label,o.city,o.state,'fixture',t0,t0);
for(const u of ['sga','sfl','flowner','gaowner','flmanager','flrecruiter','gamanager','impostor'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,?,?)").run(u,u,JSON.stringify({name:`Name of ${u}`}),t0);

const LONG='Lead a two-person field crew on boundary, topographic and construction staking projects across the Tampa Bay area. Company truck provided.';
async function postJob(body){
  const r=await ok('/api/org/mx-fl/jobs','POST',{description:LONG,seniority:'mid',workStyle:'field',reportingOfficeId:'off-fl-tampa',travel:{level:'occasional',percent:10},employmentType:'Full-time',...body},'flowner');
  await ok(`/api/jobs/${r.job.id}/transition`,'POST',{action:'publish'},'flowner');
  return r.job.id;
}
const prefs=(home,extra={})=>({preferences:{home:{label:home},radius:50,roleFamilies:['party_chief','licensed_surveyor'],workStyles:['field'],projectTypes:['boundary'],tools:['gnss','trimble_access'],employment:['Full-time'],availability:'now',...extra},consent:{recommendations:true,alerts:true}});
const affId=(n)=>`aff:jooble:${String(n).padStart(20,'0')}`;
function partnerJob(id,provider,{title,city='Tampa',dup=null,status='approved',excerpt='Boundary and GNSS work. Florida PSM license required.'}){
  db.prepare(`INSERT OR REPLACE INTO aff_jobs (id,provider_id,status,relevance,role,region,quality,posted_at,expires_at,dup_group,dup_of_direct,run_id,first_seen,last_seen,data) VALUES (?,?,?,'relevant','field','FL',80,?,NULL,NULL,?,'run-1',?,?,?)`)
    .run(id,provider,status,new Date().toISOString(),dup,new Date().toISOString(),new Date().toISOString(),
      JSON.stringify({title,employer:'Gulf Coast Survey Partners',location:`${city}, FL`,city,precision:'city',excerpt,url:`https://partner.example/track?job=${id.slice(-4)}&sub=ss`}));
}
const provider=(id,publishing,perms)=>db.prepare('INSERT OR REPLACE INTO aff_providers (id,data,updated_at) VALUES (?,?,?)').run(id,JSON.stringify({onboarding:'approved',health:'connected',publishing,mode:'xml',config:{},terms:{},runs:[],firstApprovedAt:t0,
  permissions:{storeListings:'allowed',searchCards:'allowed',trackingConfirmed:'allowed',...perms}}),t0);

test('jobs desk and talent desk end to end',async(t)=>{
  let job1,job2;
  await t.test('authorization on every new endpoint',async()=>{
    for(const [p,m] of [['/api/admin/mx','GET'],['/api/admin/mx/flags','PUT'],['/api/admin/mx/dryrun','POST'],['/api/admin/mx/replay','POST']]){
      const b=m==='GET'?undefined:{};assert.equal((await request(p,m,b)).status,403,`${p} anonymous`);assert.equal((await request(p,m,b,'sga')).status,403,`${p} member`);
    }
    assert.equal((await request('/api/mx/matches')).status,401);
    assert.equal((await request('/api/td/mx-fl')).status,401);
  });

  await t.test('with the new features off, nothing changes for members',async()=>{
    await ok('/api/seeker/preferences','PUT',prefs('Tampa, FL',{credentials:[{kind:'PLS',jurisdiction:'GA'}],discover:true}),'sga');
    await ok('/api/seeker/preferences','PUT',prefs('St. Petersburg, FL',{credentials:[{kind:'PLS',jurisdiction:'FL'}],discover:false}),'sfl');
    job1=await postJob({title:'Party Chief',roleFamily:'party_chief',projectTypes:['boundary'],equipment:['Trimble S7'],software:['Trimble Access'],compensation:{type:'hourly',min:26,max:34},credentials:[]});
    await drain();
    assert.deepEqual(await ok('/api/mx/matches','GET',undefined,'sga'),{enabled:false});
    assert.equal((await ok('/api/td/mx-fl','GET',undefined,'flowner')).access.ok,false);
    assert.equal(one("SELECT COUNT(*) AS n FROM notification_outbox WHERE kind LIKE 'mx%'").n,0);
    const search=await ok('/api/jobs/search?q=party');assert.ok(search.jobs.some((j)=>j.id===job1),'public search still lists the direct job');
    assert.ok(one("SELECT COUNT(*) AS n FROM mx_idx WHERE side='s' AND id='sga'").n>0,'opted-in seekers are indexed ahead of launch');
  });

  await t.test('direct job matches with explainable reasons once switched on',async()=>{
    await admin('/api/admin/mx/flags','PUT',{seeker:true,notify:true,digests:true,discovery:'pilot',pilot:['mx-fl']});
    await admin('/api/admin/mx/recompute','POST',{limit:50});await drain();
    const m=(await matchesOf('sga')).find((x)=>x.id===job1);
    assert.ok(m,'party chief job matched');
    assert.equal(m.label,'strong');
    const why=m.d.why.map((w)=>w[0]);
    for(const c of ['ROLE','SKILLS','NEAR'])assert.ok(why.includes(c),`reason ${c}`);
    assert.ok(m.d.why.find((w)=>w[0]==='NEAR')[1].endsWith('|50'),'within the 50-mile radius');
    assert.equal(one("SELECT COUNT(*) AS n FROM notification_outbox WHERE id=?",`mx:sga:${job1}`).n,1,'one new-match notice');
    assert.equal(sent.filter((s)=>s.idempotencyKey===`mx:sga:${job1}`).length,1,'delivered once');
    assert.ok((await matchesOf('sfl')).some((x)=>x.id===job1),'discovery off still gets private recommendations');
  });

  await t.test('Florida license requirement vs a Georgia-only credential; missing pay is unknown',async()=>{
    job2=await postJob({title:'Professional Land Surveyor',roleFamily:'licensed_surveyor',compensation:{type:'unknown'},credentials:[{kind:'PLS',jurisdiction:'FL',requirement:'required_at_start'}]});
    await drain();
    const ga=(await matchesOf('sga')).find((x)=>x.id===job2),fl=(await matchesOf('sfl')).find((x)=>x.id===job2);
    assert.ok(ga&&fl);
    assert.deepEqual(ga.d.cx.find((c)=>c[0]==='LIC_REQUIRED'),['LIC_REQUIRED','PLS|FL|GA'],'states the FL requirement against the GA license');
    assert.ok(!ga.d.why.some((w)=>/^LIC_(SELF|VERIFIED)/.test(w[0])),'no invented reciprocity');
    assert.notEqual(ga.label,'strong');
    assert.ok(ga.d.cf.some((c)=>c[0]==='PAY_UNKNOWN'),'pay is a detail to confirm');
    assert.equal(ga.d.dims.lic,0);
    assert.ok(fl.d.why.some((w)=>w[0]==='LIC_SELF'&&w[1].startsWith('PLS|FL')),'self-reported FL license counts');
    await ok('/api/seeker/preferences','PUT',{preferences:{strict:{lic:true}}},'sga');await drain();
    assert.ok(!(await matchesOf('sga')).some((x)=>x.id===job2),'a strict license preference excludes the confirmed conflict');
    await ok('/api/seeker/preferences','PUT',{preferences:{strict:{}}},'sga');await drain();
  });

  await t.test('same vacancy from a partner: one recommendation, one notification, attribution kept',async()=>{
    await admin('/api/admin/aff');
    provider('jooble','live',{matchRecommend:'allowed',matchRetain:'allowed',matchAlerts:'allowed',matchExtract:'allowed'});
    provider('talent','preview',{matchRecommend:'allowed',matchRetain:'allowed',matchAlerts:'allowed'});
    partnerJob(affId(1),'jooble',{title:'Party Chief',dup:job1});
    partnerJob(affId(2),'jooble',{title:'Survey Party Chief - GNSS'});
    partnerJob('aff:talent:00000000000000000009','talent',{title:'Party Chief'});
    await admin('/api/admin/mx/recompute','POST',{limit:50});await drain();
    assert.equal(one('SELECT skip FROM mx_criteria WHERE id=?',affId(1)).skip,'duplicate');
    assert.equal(one('SELECT canon FROM mx_criteria WHERE id=?',affId(1)).canon,job1);
    assert.equal(one('SELECT skip FROM mx_criteria WHERE id=?','aff:talent:00000000000000000009').skip,'not_published','preview-only never enters matching');
    const ms=await matchesOf('sga');
    assert.equal(ms.filter((x)=>[job1,affId(1)].includes(x.id)).length,1,'one recommendation for the vacancy');
    assert.equal(rows("SELECT id FROM notification_outbox WHERE user_id='sga' AND kind='mx' AND (job_id=? OR job_id=?)",job1,affId(1)).length,1,'one notice');
    const p=ms.find((x)=>x.id===affId(2));
    assert.ok(p,'permitted live partner listing matched');
    assert.equal(p.C.card.url,'https://partner.example/track?job=0002&sub=ss','original tracked URL untouched');
    assert.equal(p.C.card.sn,'Jooble');assert.equal(p.C.card.src,'partner');
    assert.deepEqual(p.C.creds?.[0]&&[p.C.creds[0].kind,p.C.creds[0].jur,p.C.creds[0].req],['PLS','FL','r'],'license requirement parsed from permitted text with evidence');
    assert.ok(p.C.creds[0].ev.includes('Florida PSM'));
    const before=one("SELECT COUNT(*) AS n FROM aff_clicks WHERE kind='outbound'")?.n||0;
    await ok(`/api/mx/matches/${encodeURIComponent(affId(2))}`,'POST',{action:'outbound'},'sga');
    assert.equal(one("SELECT SUM(n) AS n FROM aff_clicks WHERE kind='outbound' AND job_id=?",affId(2)).n,1,'outbound click counted');
    assert.equal(one('SELECT status FROM mx_matches WHERE user_id=? AND vac_id=?','sga',affId(2)).status,'new','an outbound click is not an application');
    assert.ok(before>=0);
    await ok(`/api/mx/matches/${encodeURIComponent(affId(2))}`,'POST',{action:'applied'},'sga');
    assert.equal(one('SELECT status FROM mx_matches WHERE user_id=? AND vac_id=?','sga',affId(2)).status,'applied');
  });

  await t.test('without a recorded permission a partner stays out of matching',async()=>{
    provider('talent','live',{});
    partnerJob('aff:talent:00000000000000000010','talent',{title:'Party Chief'});
    await admin('/api/admin/mx/recompute','POST',{limit:80});await drain();
    assert.equal(one('SELECT skip FROM mx_criteria WHERE id=?','aff:talent:00000000000000000010').skip,'perm_recommend');
    assert.equal(one('SELECT data FROM mx_criteria WHERE id=?','aff:talent:00000000000000000010').data,'{}','no derived criteria retained');
  });

  await t.test('pausing a provider hides matches at once and stops queued alerts',async()=>{
    env.NOTIFICATIONS=undefined;
    partnerJob(affId(3),'jooble',{title:'Party Chief (Boundary)',city:'St. Petersburg',excerpt:'Boundary and GNSS field work. Full-time.'});
    await admin('/api/admin/mx/recompute','POST',{limit:80});await drain();
    const n=one("SELECT * FROM notification_outbox WHERE id=?",`mx:sga:${affId(3)}`);
    assert.equal(n?.status,'pending','notice queued while delivery is down');
    await admin('/api/admin/mx/source','PUT',{key:'aff:jooble',paused:true});
    assert.ok(!(await matchesOf('sga')).some((x)=>x.id===affId(3)),'hidden immediately at read time');
    env.NOTIFICATIONS=notifications;await drain();
    const after=one("SELECT * FROM notification_outbox WHERE id=?",`mx:sga:${affId(3)}`);
    assert.equal(after.status,'cancelled');assert.match(after.last_error,/paused/);
    assert.ok(!sent.some((s)=>s.idempotencyKey===`mx:sga:${affId(3)}`));
    await admin('/api/admin/mx/source','PUT',{key:'aff:jooble',paused:false});await drain();
  });

  await t.test('preference and job changes trigger targeted reevaluation',async()=>{
    await ok(`/api/mx/matches/${encodeURIComponent(job1)}`,'POST',{action:'save'},'sga');
    await ok('/api/seeker/preferences','PUT',{preferences:{home:{label:'Atlanta, GA'},radius:25,strict:{loc:true}}},'sga');await drain();
    let ms=await matchesOf('sga');
    assert.ok(!ms.find((x)=>x.id===affId(2))?.open,'out-of-area partner job no longer active (kept only as an applied record)');
    const saved=ms.find((x)=>x.id===job1);assert.ok(saved&&saved.status==='saved'&&!saved.open,'saved match kept, shown as no longer matching');
    await ok('/api/seeker/preferences','PUT',{preferences:{home:{label:'Tampa, FL'},radius:50,strict:{}}},'sga');await drain();
    ms=await matchesOf('sga');assert.ok(ms.find((x)=>x.id===job1)?.open,'back after the change');
    assert.equal(ms.find((x)=>x.id===job1).status,'saved','save survives recomputation');
    assert.equal(one("SELECT COUNT(*) AS n FROM notification_outbox WHERE id=?",`mx:sga:${job1}`).n,1,'no second notice');
    await ok(`/api/jobs/${job2}/transition`,'POST',{action:'close'},'flowner');await drain();
    assert.ok(!(await matchesOf('sga')).some((x)=>x.id===job2),'closed job removed');
    assert.equal(one('SELECT active FROM mx_matches WHERE user_id=? AND vac_id=?','sga',job2).active,0);
  });

  await t.test('talent desk access: owner, delegated manager, others',async()=>{
    assert.equal((await ok('/api/td/mx-fl','GET',undefined,'flowner')).access.owner,true);
    for(const u of ['flmanager','gaowner','gamanager','impostor'])assert.equal((await ok('/api/td/mx-fl','GET',undefined,u)).access.ok,false,u);
    assert.equal((await request('/api/td/mx-fl/access','POST',{userId:'flmanager',grant:true},'flmanager')).status,403,'only the owner grants');
    await ok('/api/td/mx-fl/access','POST',{userId:'flmanager',grant:true},'flowner');
    assert.equal((await ok('/api/td/mx-fl','GET',undefined,'flmanager')).access.ok,true);
    assert.equal((await request('/api/td/mx-fl/access','POST',{userId:'impostor',grant:true},'flowner')).status,422,'only team members');
    assert.equal((await ok('/api/td/mx-ga','GET',undefined,'gaowner')).access.ok,false,'not in the pilot');
    assert.equal((await request('/api/td/mx-fl/needs','POST',{need:{jobId:affId(2),loc:{label:'Tampa, FL'}}},'flowner')).status,403,'an imported/partner listing confers nothing');
    assert.ok(rows("SELECT * FROM admin_log WHERE action='talent.access_grant'").length===1,'grant is audited');
  });

  let need,ref;
  await t.test('internal hiring need returns results immediately, filters stay job-related',async()=>{
    const r=await ok('/api/td/mx-fl/needs','POST',{need:{title:'Field lead (internal)',role:{v:'party_chief',req:'required'},lic:{kind:'PLS',jur:'FL',req:'preferred'},loc:{label:'Tampa, FL'},ws:{v:'field',req:'preferred'},start:{v:'soon'}}},'flmanager');
    need=r.need.id;
    assert.equal(r.results.length,1,'only the opted-in surveyor');
    const c=r.results[0];ref=c.ref;
    assert.match(c.alias,/^Surveyor /);assert.equal(c.market,'Tampa area, FL');
    for(const k of ['name','username','userId','id','avatarUrl','score'])assert.ok(!(k in c),`no ${k}`);
    assert.equal(c.criteria.find((x)=>x.c==='role').s,'met');
    assert.equal(c.criteria.find((x)=>x.c==='lic').s,'confirm','GA license vs preferred FL: a detail to confirm');
    const req=await ok(`/api/td/mx-fl/needs/${need}`,'PUT',{need:{...r.need,lic:{kind:'PLS',jur:'FL',req:'required'}}},'flmanager');
    assert.equal(req.results.length,0,'a required FL license excludes the confirmed GA-only profile');
    await ok(`/api/td/mx-fl/needs/${need}`,'PUT',{need:r.need},'flmanager');
  });

  await t.test('contact needs a manager action and the surveyor’s consent before anything is shared',async()=>{
    await ok(`/api/td/mx-fl/needs/${need}/short`,'POST',{ref,note:'Strong boundary background'},'flmanager');
    await ok(`/api/td/mx-fl/needs/${need}/contact`,'POST',{ref,message:'Would you talk about a field lead role?'},'flmanager');
    assert.equal((await request(`/api/td/mx-fl/needs/${need}/contact`,'POST',{ref},'flmanager')).status,409,'deduplicated');
    let out=await ok(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager');
    assert.equal(out.contacts[0].status,'pending');assert.ok(!out.contacts[0].revealed);
    assert.equal(out.shortlist[0].note,'Strong boundary background');
    const inbox=(await ok('/api/mx/requests','GET',undefined,'sga')).requests;
    assert.equal(inbox[0].company.name,'Fixture Bay Surveying');assert.equal(inbox[0].need.location,'Tampa, FL');
    assert.ok(sent.some((s)=>s.idempotencyKey===`mxc:${inbox[0].id}`),'surveyor notified in-app');
    const acc=await ok(`/api/mx/requests/${inbox[0].id}`,'POST',{action:'accept'},'sga');assert.ok(acc.conversationId);
    out=await ok(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager');
    assert.equal(out.contacts[0].revealed.username,'sga');
    assert.equal((await request(`/api/td/mx-ga/needs/${need}`,'GET',undefined,'gaowner')).status,403,'notes stay with the company');
  });

  await t.test('discovery off or a block hides the profile at once, including shortlists',async()=>{
    await ok('/api/seeker/preferences','PUT',{preferences:{discover:false}},'sga');
    let out=await ok(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager');
    assert.equal(out.results.length,0);assert.equal(out.shortlist.length,0);
    assert.equal((await request(`/api/td/mx-fl/needs/${need}/short`,'POST',{ref},'flmanager')).status,404);
    assert.ok((await matchesOf('sga')).length>0,'private recommendations continue');
    await ok('/api/seeker/preferences','PUT',{preferences:{discover:true}},'sga');
    assert.equal((await ok(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager')).results.length,1);
    await ok('/api/mx/blocks','POST',{companyId:'mx-fl'},'sga');
    out=await ok(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager');
    assert.equal(out.results.length,0);assert.equal(out.shortlist.length,0);
    await ok('/api/mx/blocks','POST',{companyId:'mx-fl',block:false},'sga');
    await ok('/api/td/mx-fl/access','POST',{userId:'flmanager',grant:false},'flowner');
    assert.equal((await request(`/api/td/mx-fl/needs/${need}`,'GET',undefined,'flmanager')).status,403,'revoked manager');
  });

  await t.test('retry and replay never duplicate matches or notices; model failure keeps rules-based matching',async()=>{
    const count=()=>[one('SELECT COUNT(*) AS n FROM mx_matches').n,one("SELECT COUNT(*) AS n FROM notification_outbox WHERE kind='mx'").n,sent.length];
    const before=count();
    db.prepare("INSERT INTO reco_events (id,kind,subject_id,created_at,attempts,last_error) VALUES ('evt-failed','mx:vac',?,?,5,'boom')").run(job1,new Date().toISOString());
    const g=await admin('/api/admin/mx');assert.ok(g.failed.some((f)=>f.id==='evt-failed'),'failed event visible');
    await admin('/api/admin/mx/replay','POST',{ids:['evt-failed']});await drain();
    await admin('/api/admin/mx/recompute','POST',{limit:80});await drain();
    assert.deepEqual(count(),before);
    await admin('/api/admin/mx/flags','PUT',{ai:true});
    await admin('/api/admin/mx/source','PUT',{key:'direct',perms:{matchExternalAI:'allowed'}});
    const job3=await postJob({title:'Field Crew Lead',roleFamily:'other',compensation:{type:'hourly',min:28,max:36},credentials:[]});await drain();
    const c=one('SELECT * FROM mx_criteria WHERE id=?',job3);
    assert.ok(aiCalls>0,'AI was asked');assert.equal(c.eligible,1);assert.equal(JSON.parse(c.data).aiError,1);
    assert.equal(c.review,'open','unclear role goes to review');
    await admin('/api/admin/mx/review','POST',{id:job3,edits:{roles:['party_chief']},resolve:true});await drain();
    assert.ok((await matchesOf('sga')).some((x)=>x.id===job3),'admin correction re-matches');
    await admin('/api/admin/mx/flags','PUT',{ai:false});
  });

  await t.test('dry run is reproducible and explains pass or fail',async()=>{
    const body={vacancyId:job1,profiles:[{prefs:prefs('Tampa, FL').preferences,lat:27.95,lng:-82.46},{prefs:{roleFamilies:['cad_technician'],strict:{role:true}}}]};
    const a=await admin('/api/admin/mx/dryrun','POST',body),b=await admin('/api/admin/mx/dryrun','POST',body);
    assert.deepEqual(a,b);assert.equal(a.results[0].passed,true);assert.equal(a.results[1].ex,'ROLE');
    assert.equal(a.vacancy.eligibility,'eligible');
  });

  await t.test('rules apply and roll back with a new version',async()=>{
    const r=await admin('/api/admin/mx/rules','POST',{action:'apply',rules:{w:{role:40,skills:20,loc:20,lic:10,other:10}}});
    assert.equal(r.rules.cur.v,'mx-2');
    assert.equal((await request('/api/admin/mx/rules','POST',{action:'apply',rules:{w:{role:50,skills:20,loc:20,lic:10,other:10}}},'admin')).status,400,'weights must total 100');
    const back=await admin('/api/admin/mx/rules','POST',{action:'rollback'});assert.equal(back.rules.cur.v,'mx-1');
    assert.ok(rows("SELECT * FROM admin_log WHERE action LIKE 'mx.rules%'").length>=2,'audited');
  });
});
