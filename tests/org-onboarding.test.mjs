// Organization onboarding acceptance checks. Runs on an in-memory database with staging fixtures only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const fixtures=JSON.parse(readFileSync(new URL('./fixtures/staging-orgs.json',import.meta.url),'utf8'));

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({
    bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};},
  });
  const env={DB:{prepare:sql=>query(sql),async batch(statements){
    db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());db.exec('COMMIT');return r;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data,headers:r.headers};
  }
  const t='2026-01-01T00:00:00.000Z';
  for(const c of fixtures.companies){
    db.prepare('INSERT INTO companies(id,owner_id,owner_username,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(c.id,c.owner||null,c.owner||null,JSON.stringify(c.data),t,t);
    if(c.owner)db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES (?,?,'owner',?)").run(c.id,c.owner,t);
  }
  for(const u of ['flo','tex','rival','staff'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,t);
  return {db,request};
}
const count=(db,table)=>db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n;

test('migration is additive and re-runnable; old slugs keep resolving',async()=>{
  const {db,request}=harness();
  const first=await request('/api/admin/org-migration','POST',{},'admin');
  assert.equal(first.status,200);
  assert.equal(first.body.after.companies,first.body.before.companies);
  assert.equal(first.body.after.aliases,2);assert.equal(first.body.after.primaryOffices,2);
  const again=await request('/api/admin/org-migration','POST',{},'admin');
  assert.deepEqual(again.body.after,first.body.after);
  assert.deepEqual(again.body.before,again.body.after);
  // A renamed slug becomes an alias: the old public link and the app link still reach the firm.
  assert.equal((await request('/api/companies/stg-tx-1','PATCH',{slug:'lone-star-renamed'},'admin')).status,200);
  assert.equal((await request('/api/companies/staging-lone-star-surveying')).body.company.id,'stg-tx-1');
  const page=await request('/api/public/surveyor/staging-lone-star-surveying');
  assert.equal(page.status,200);assert.equal(page.body.firm.slug,'lone-star-renamed'); // the site 301s to it (lp-site tests)
  const third=await request('/api/admin/org-migration','POST',{},'admin');
  assert.equal(third.body.after.companies,first.body.after.companies);
  assert.equal(third.body.after.aliases,third.body.before.aliases);
  assert.equal(count(db,'companies'),2);
});

test('a new Florida firm finds the path, saves a draft, resumes after sign-in and is reviewed',async()=>{
  const {db,request}=harness();
  // Signed out: search works, saving to an account does not (the browser keeps the draft).
  const search=await request('/api/org/search?q=Gulf%20Coast%20Geomatics&state=FL');
  assert.equal(search.status,200);assert.equal(search.body.results.length,0);
  assert.equal((await request('/api/onboarding/draft','PUT',{draft:{step:'details'}})).status,401);
  // After sign-in the draft is stored on the account and comes back on the next visit.
  const draft={outcome:'create',step:'details',form:{name:'Gulf Coast Geomatics',city:'Tampa',state:'FL'}};
  assert.equal((await request('/api/onboarding/draft','PUT',{draft},'flo')).status,200);
  assert.deepEqual((await request('/api/onboarding/draft','GET',undefined,'flo')).body.draft,draft);
  const listing={name:'Gulf Coast Geomatics',address:{street:'100 Bay St',city:'Tampa',state:'FL',zip:'33602'},phone:'813-555-0100',
    contactName:'Flo',attest:true,licenseNumber:'12345'};
  let r=await request('/api/onboarding/listing','POST',listing,'flo');
  assert.equal(r.status,400);assert.match(r.body.error,/LB/);
  r=await request('/api/onboarding/listing','POST',{...listing,licenseNumber:'LB 7654'},'flo');
  assert.equal(r.status,200);
  const firmId=r.body.company.id;
  assert.equal((await request('/api/onboarding/draft','GET',undefined,'flo')).body.draft,null);
  const status=await request('/api/onboarding/status','GET',undefined,'flo');
  assert.equal(status.body.claims[0].status,'pending');assert.equal(status.body.claims[0].kind,'new_listing');
  // Not public until reviewed, but the submitter can keep working on it.
  assert.equal((await request(`/api/public/surveyor/${r.body.company.slug}`)).status,404);
  const ws=await request(`/api/org/${firmId}`,'GET',undefined,'flo');
  assert.equal(ws.body.access.role,'draft_creator');
  assert.equal(ws.body.credentials[0].kind,'firm_authorization');assert.equal(ws.body.credentials[0].status,'pending');
  assert.equal(ws.body.credentials[0].jurisdiction,'FL');assert.match(ws.body.credentials[0].source,/Surveyors and Mappers/);
  assert.equal((await request(`/api/org/${firmId}/offices`,'POST',{label:'Orlando',city:'Orlando',state:'FL'},'flo')).status,200);
  // A second firm with the same name is held as a likely duplicate.
  r=await request('/api/onboarding/listing','POST',{...listing,licenseNumber:'LB 7654'},'rival');
  assert.equal(r.status,409);assert.equal(r.body.duplicates[0].id,firmId);
  // Moderation approves the listing: it becomes public and the submitter becomes its owner.
  const queue=await request('/api/moderation','GET',undefined,'admin');
  const item=queue.body.items.find(i=>i.companyId===firmId);
  assert.equal(item.kind,'new_listing');
  assert.equal((await request('/api/moderation','GET',undefined,'flo')).status,403);
  assert.equal((await request(`/api/moderation/${item.id}`,'POST',{decision:'approve'},'admin')).status,200);
  assert.equal(db.prepare('SELECT owner_id FROM companies WHERE id=?').get(firmId).owner_id,'flo');
  assert.equal((await request(`/api/org/${firmId}`,'GET',undefined,'flo')).body.access.role,'owner');
});

test('a new listing keeps the states it serves and its size; territories are valid',async()=>{
  const {db,request}=harness();
  const r=await request('/api/onboarding/listing','POST',{name:'Isla Surveying',address:{city:'San Juan',state:'PR'},contactName:'Ana',attest:true,
    licenseNumber:'PS 1234',serviceStates:['VI','pr','ZZ','GU'],employeeCount:'25'},'flo');
  assert.equal(r.status,200,JSON.stringify(r.body));
  const id=r.body.company.id;
  const data=JSON.parse(db.prepare('SELECT data FROM companies WHERE id=?').get(id).data);
  // Only the states picked, in order; lower case is fine, unknown codes are dropped.
  assert.deepEqual(data.serviceArea,['U.S. Virgin Islands','Puerto Rico','Guam']);
  assert.equal(data.employeeCount,25);
  const cov=db.prepare("SELECT state FROM org_coverage WHERE company_id=? AND kind='state' ORDER BY state").all(id).map(x=>x.state);
  assert.deepEqual(cov,['GU','PR','VI']);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM org_service_areas WHERE company_id=?').get(id).n,3);
  // Without the new fields a listing still works and declares no coverage yet (the owner does that after review).
  const plain=await request('/api/onboarding/listing','POST',{name:'Plain Firm',address:{city:'Austin',state:'TX'},contactName:'Tex',attest:true,licenseNumber:'12345678'},'tex');
  assert.equal(plain.status,200,JSON.stringify(plain.body));
  const pd=JSON.parse(db.prepare('SELECT data FROM companies WHERE id=?').get(plain.body.company.id).data);
  assert.deepEqual(pd.serviceArea,[]);assert.equal(pd.employeeCount,undefined);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM org_coverage WHERE company_id=?').get(plain.body.company.id).n,0);
});

test('a Texas firm claims once, prepares a job while pending, then adds two offices',async()=>{
  const {db,request}=harness();
  await request('/api/admin/org-migration','POST',{},'admin');
  const found=await request('/api/org/search?q=Lone%20Star&state=TX');
  assert.equal(found.body.results[0].id,'stg-tx-1');assert.equal(found.body.results[0].status,'unclaimed');
  const claim={companyId:'stg-tx-1',attest:true,contactName:'Tex',role:'Owner',licenseNumber:'10194321'};
  assert.equal((await request('/api/onboarding/claim','POST',{...claim,licenseNumber:'LB 1'},'tex')).status,400);
  let r=await request('/api/onboarding/claim','POST',claim,'tex');
  assert.equal(r.status,200);
  const claimId=r.body.claim.id;
  assert.equal((await request('/api/onboarding/claim','POST',claim,'tex')).status,409); // once
  // Pending claim: a job draft may be prepared, nothing else.
  let ws=await request('/api/org/stg-tx-1','GET',undefined,'tex');
  assert.equal(ws.body.access.role,'pending_claimant');
  r=await request('/api/org/stg-tx-1/job-drafts','POST',{title:'Party Chief',location:'Austin, TX',description:'Lead a two-person field crew.'},'tex');
  assert.equal(r.status,200);
  const draftId=r.body.draft.id;
  assert.equal((await request(`/api/job-drafts/${draftId}/publish`,'POST',{},'tex')).status,403);
  assert.equal((await request('/api/org/stg-tx-1/offices','POST',{city:'Houston',state:'TX'},'tex')).status,403);
  assert.equal((await request('/api/org/stg-tx-1/profile','PATCH',{phone:'1'},'tex')).status,403);
  assert.equal(count(db,'jobs'),0);
  // Approval transfers ownership. It does not verify the credential: those are separate records.
  assert.equal((await request(`/api/claims/${claimId}/decision`,'POST',{decision:'approve'},'admin')).status,200);
  assert.equal(db.prepare("SELECT is_verified FROM companies WHERE id='stg-tx-1'").get().is_verified,0);
  ws=await request('/api/org/stg-tx-1','GET',undefined,'tex');
  assert.equal(ws.body.access.role,'owner');
  const cred=ws.body.credentials[0];
  assert.equal(cred.kind,'firm_registration');assert.equal(cred.status,'pending');assert.equal(cred.lastCheckedAt,null);
  assert.equal((await request('/api/onboarding/claim','POST',claim,'tex')).status,409); // still once
  for(const office of [{label:'Houston',city:'Houston',state:'TX'},{label:'Dallas',city:'Dallas',state:'TX'}])
    assert.equal((await request('/api/org/stg-tx-1/offices','POST',office,'tex')).status,200);
  ws=await request('/api/org/stg-tx-1','GET',undefined,'tex');
  assert.equal(ws.body.offices.length,3);assert.equal(ws.body.offices.filter(o=>o.isPrimary).length,1);
  assert.equal((await request('/api/org/stg-tx-1/service-areas','PUT',{areas:[{jurisdiction:'TX',county:'Travis'},{jurisdiction:'TX',county:'Harris'}]},'tex')).status,200);
  r=await request(`/api/admin/credentials/${cred.id}`,'POST',{status:'verified',note:'Checked board listing'},'admin');
  assert.equal(r.body.credential.status,'verified');assert.ok(r.body.credential.lastCheckedAt);
  assert.equal((await request(`/api/admin/credentials/${cred.id}`,'POST',{status:'verified'},'tex')).status,403);
  // The draft prepared while pending can now be published.
  assert.equal((await request(`/api/job-drafts/${draftId}/publish`,'POST',{},'tex')).status,200);
  assert.equal((await request('/api/jobs')).body.jobs[0].title,'Party Chief');
  // Someone else asks to join the managed firm instead of claiming it.
  assert.equal((await request('/api/onboarding/claim','POST',claim,'staff')).status,409);
  r=await request('/api/onboarding/access','POST',{companyId:'stg-tx-1',role:'recruiter',message:'I run hiring'},'staff');
  assert.equal(r.status,200);
  assert.equal((await request(`/api/org/stg-tx-1/access-requests/${r.body.request.id}`,'POST',{decision:'approve'},'staff')).status,403);
  assert.equal((await request(`/api/org/stg-tx-1/access-requests/${r.body.request.id}`,'POST',{decision:'approve'},'tex')).status,200);
  assert.equal((await request('/api/org/stg-tx-1','GET',undefined,'staff')).body.access.role,'recruiter');
  assert.equal((await request('/api/org/stg-tx-1/offices','POST',{city:'Waco',state:'TX'},'staff')).status,403);
});

test('one firm cannot change another firm',async()=>{
  const {request}=harness();
  await request('/api/admin/org-migration','POST',{},'admin');
  // "rival" owns the Colorado fixture; "tex" owns nothing there.
  const ws=await request('/api/org/stg-co-1','GET',undefined,'rival');
  assert.equal(ws.body.access.role,'owner');
  const rivalOffice=ws.body.offices[0].id;
  assert.equal((await request('/api/org/stg-co-1','GET',undefined,'tex')).status,403);
  assert.equal((await request('/api/org/stg-co-1/profile','PATCH',{phone:'000'},'tex')).status,403);
  assert.equal((await request('/api/org/stg-co-1/offices','POST',{city:'Boulder',state:'CO'},'tex')).status,403);
  assert.equal((await request(`/api/org/stg-co-1/offices/${rivalOffice}`,'PATCH',{city:'Nowhere'},'tex')).status,403);
  assert.equal((await request('/api/org/stg-co-1/service-areas','PUT',{areas:[]},'tex')).status,403);
  assert.equal((await request('/api/org/stg-co-1/credentials','POST',{jurisdiction:'CO',identifier:'PLS 1'},'tex')).status,403);
  assert.equal((await request('/api/org/stg-co-1/job-drafts','POST',{title:'X'},'tex')).status,403);
  assert.equal((await request('/api/companies/stg-co-1','PATCH',{phone:'000'},'tex')).status,403);
  // Owning one firm gives no reach into another through ids in the path.
  await request('/api/onboarding/claim','POST',{companyId:'stg-tx-1',attest:true,contactName:'Tex',licenseNumber:'10194321'},'tex');
  const claims=await request('/api/claims','GET',undefined,'admin');
  await request(`/api/claims/${claims.body.claims[0].id}/decision`,'POST',{decision:'approve'},'admin');
  assert.equal((await request(`/api/org/stg-tx-1/offices/${rivalOffice}`,'PATCH',{city:'Nowhere'},'tex')).status,404);
  assert.equal((await request(`/api/org/stg-tx-1/offices/${rivalOffice}`,'DELETE',undefined,'tex')).status,404);
  assert.equal((await request('/api/org/stg-co-1','GET',undefined,'rival')).body.offices[0].city,'Denver');
  // Signed-out visitors can browse but not write.
  assert.equal((await request('/api/org/search?q=Front%20Range')).status,200);
  assert.equal((await request('/api/onboarding/claim','POST',{companyId:'stg-tx-1'})).status,401);
  assert.equal((await request('/api/jobs/status')).status,200);
});

// ---------- Survey Academy hand-off ----------
import {ACADEMY_HOME,ACADEMY_NOTICE,readListPrefill,readResumePrefill,startingDraft,resumeSuggestions,isRealDraft} from '../src/utils/academy.js';
const EMPTY={intent:'list',step:'search',query:'',state:'',outcome:null,firm:null,form:{},updatedAt:new Date(0).toISOString()};
const ACADEMY='https://p2az5mr26xj27900pxtn.c.websim.com';

test('Academy prefill opens the search filled in and submits nothing',async()=>{
  let calls=0;const realFetch=globalThis.fetch;globalThis.fetch=async(...a)=>{calls++;return realFetch(...a);};
  try{
    const p=readListPrefill('?intent=list&from=academy&firm=%20Gulf%20Coast%20Geomatics%20&city=Mobile&state=al&site=gulfcoastgeo.com&role=Owner&utm=x&license=PLS-12345&email=a@b.co');
    assert.deepEqual(p,{firm:'Gulf Coast Geomatics',state:'AL',city:'Mobile',website:'https://gulfcoastgeo.com/',role:'Owner'});
    assert.ok(!('license' in p)&&!('email' in p)&&!('utm' in p),'unknown keys, license and email are ignored');
    const {draft,prefilled}=startingDraft(null,p,EMPTY);
    assert.equal(prefilled,true);
    assert.equal(draft.step,'search','opens on Find your firm, never on a later step');
    assert.equal(draft.query,'Gulf Coast Geomatics');assert.equal(draft.state,'AL');
    assert.deepEqual(draft.form,{city:'Mobile',website:'https://gulfcoastgeo.com/',role:'Owner'},'carried into Details for a new listing');
    assert.equal(draft.outcome,null);assert.equal(draft.source,'academy');
    assert.equal(isRealDraft(draft),false,'untouched timestamp: the wizard neither saves nor submits until the person acts');
    assert.equal(calls,0,'reading the link makes no network request');
    assert.equal(ACADEMY_NOTICE,'Details brought over from Survey Academy. Check them before continuing.');
    // Without from=academy nothing is prefilled.
    assert.equal(readListPrefill('?firm=Acme&state=TX'),null);
    // The wizard component itself only submits from its submit handler.
    const src=readFileSync(new URL('../src/components/Org/OnboardingWizard.tsx',import.meta.url),'utf8');
    assert.equal((src.match(/orgService\.(claim|createListing|requestAccess)\(/g)||[]).length,3);
    assert.ok(src.includes('startingDraft(localDraft.read(), readListPrefill(search)'));
  }finally{globalThis.fetch=realFetch;}
  // Résumé: only empty fields are offered; saved values are never overwritten.
  const rp=readResumePrefill('?from=academy&name=Ana%20Ruiz&state=nc&headline=Party%20Chief&credential=LSIT');
  assert.deepEqual(rp,{name:'Ana Ruiz',state:'NC',headline:'Party Chief',credential:'LSIT'});
  assert.deepEqual(resumeSuggestions({name:'Ana R. (saved)',state:'',headline:'',certifications:'PLS'},rp),{state:'NC',headline:'Party Chief'});
  assert.deepEqual(resumeSuggestions({name:'x',state:'SC',headline:'y',certifications:'z'},rp),{});
});

test('a local draft wins over Academy URL values',()=>{
  const saved={...EMPTY,query:'My Own Firm',state:'FL',form:{city:'Tampa'},step:'details',outcome:'create',updatedAt:'2026-12-18T10:00:00.000Z'};
  const {draft,prefilled}=startingDraft(saved,readListPrefill('?from=academy&firm=Other&state=TX&city=Austin'),EMPTY);
  assert.equal(prefilled,false);assert.deepEqual(draft,saved);
  // An untouched (epoch) draft is not a real draft, so the link still fills it.
  assert.equal(startingDraft({...EMPTY},readListPrefill('?from=academy&firm=Other'),EMPTY).draft.query,'Other');
});

test('bad state codes, long values and contact details from the URL are ignored',()=>{
  const long='A'.repeat(121);
  const p=readListPrefill(`?from=academy&firm=${long}&state=XX&city=${'B'.repeat(81)}&site=javascript:alert(1)&role=Call%20555-123-4567`);
  assert.equal(p,null,'nothing valid survives');
  for(const st of ['XX','Texas','T','tx1','ZZ','<s>'])assert.equal(readListPrefill(`?from=academy&firm=Acme&state=${encodeURIComponent(st)}`).state,'',st);
  assert.equal(readListPrefill('?from=academy&firm=Acme&state=%20tx%20').state,'TX');
  assert.equal(readListPrefill('?from=academy&firm=Acme&site=https://user:pw@evil.example/').website,'');
  assert.equal(readListPrefill('?from=academy&firm=Acme&site=ftp://files.example.com').website,'');
  const r=readResumePrefill(`?from=academy&name=${'N'.repeat(101)}&headline=me@mail.com&credential=PLS%2012345&state=DC`);
  assert.deepEqual(r,{name:'',state:'DC',headline:'',credential:''},'license numbers, emails and over-long names are dropped');
  assert.equal(readListPrefill('?from=academy&firm=%3Cscript%3EAcme').firm,'script Acme');
});

test('the return link always points to the Academy home page',()=>{
  assert.equal(ACADEMY_HOME,ACADEMY+'/');
  const p=readListPrefill(`?from=academy&firm=Acme&return=https://evil.example&next=https://evil.example&redirect=//evil.example`);
  assert.deepEqual(Object.keys(p).sort(),['city','firm','role','state','website']);
  for(const f of ['../src/components/Org/OnboardingWizard.tsx','../src/components/Career/ResumePage.tsx']){
    const src=readFileSync(new URL(f,import.meta.url),'utf8');
    const links=[...src.matchAll(/Back to Survey Academy/g)];assert.ok(links.length>=1,f);
    assert.ok(/href=\{ACADEMY_HOME\}>Back to Survey Academy/.test(src),`${f}: link uses the hard-coded constant`);
    assert.ok(!/href=\{[^}]*(search|params|prefill|get\()[^}]*\}>Back to Survey Academy/.test(src),f);
  }
  const lib=readFileSync(new URL('../src/utils/academy.js',import.meta.url),'utf8');
  assert.equal((lib.match(/p2az5mr26xj27900pxtn/g)||[]).length,1,'one hard-coded origin');
});

test('academy-status returns only public facts, with CORS for the Academy only',async()=>{
  const {db,request}=harness();
  const t='2026-01-01T00:00:00.000Z';
  const firm=(id,owner,data)=>db.prepare('INSERT INTO companies(id,owner_id,user_id,data,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(id,owner,owner,JSON.stringify({name:id,slug:id,phone:'555-201-9999',email:`${id}@secret.example`,address:{street:'1 Private Rd',city:'Mobile',state:'al',zip:'36602'},...data}),t,t);
  firm('stg-ac-listed','ana',{name:'Ana Surveying',listingStatus:'published'});
  firm('stg-ac-hidden','ana',{hiddenFromDirectory:true});
  firm('stg-ac-pending','ana',{listingStatus:'pending_review'});
  firm('stg-ac-draft',null,{listingStatus:'draft'});
  firm('stg-ac-merged','ana',{listingStatus:'merged',mergedInto:'stg-ac-listed'});
  firm('stg-ac-rejected','ana',{listingStatus:'rejected'});
  firm('stg-ac-member','boss',{name:'Bayou Geomatics'});
  firm('stg-ac-former','boss',{name:'Former Employer'});
  firm('stg-ac-claimed',null,{name:'Claim Pending Co'});
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at) VALUES ('stg-ac-member','ana','recruiter',?)").run(t);
  db.prepare("INSERT INTO company_members(company_id,user_id,role,created_at,removed_at) VALUES ('stg-ac-former','ana','recruiter',?,?)").run(t,t);
  db.prepare("INSERT INTO claims(id,company_id,user_id,status,created_at) VALUES ('stg-ac-claim','stg-ac-claimed','ana','pending',?)").run(t);
  // Ana's résumé: basics public, contact and licenses private.
  db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES ('ana','ana_pls','{}',?)").run(t);
  db.prepare("INSERT INTO user_data(user_id,key,value) VALUES ('ana','surveyorScoutResume',?)").run(JSON.stringify({name:'Ana',headline:'PLS',email:'ana@private.example',phone:'555-777-1234',
    licenses:[{type:'PLS',state:'AL',number:'AL-99887'}],visibility:{basics:'public',summary:'private',experience:'private',licenses:'private',skills:'private',education:'private',contact:'employers'}}));
  // Priv's résumé is employers-only: no public profile.
  db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES ('priv','priv','{}',?)").run(t);
  db.prepare("INSERT INTO user_data(user_id,key,value) VALUES ('priv','surveyorScoutResume',?)").run(JSON.stringify({name:'P',visibility:{basics:'employers'}}));

  const get=(user,origin)=>server.fetch(new Request(`https://example.test/api/public/academy-status?user=${encodeURIComponent(user)}`,{headers:origin?{Origin:origin}:{}}),{DB:harnessDb(db)});
  let r=await get('ana',ACADEMY);
  assert.equal(r.status,200);
  assert.equal(r.headers.get('access-control-allow-origin'),ACADEMY);
  assert.equal(r.headers.get('cache-control'),'public, max-age=300');
  const body=await r.json();
  assert.deepEqual(Object.keys(body).sort(),['firms','profile']);
  assert.deepEqual(body.firms.map(f=>f.slug),['stg-ac-listed','stg-ac-member']);
  for(const f of body.firms)assert.deepEqual(Object.keys(f).sort(),['city','name','slug','state','url']);
  assert.deepEqual(body.firms[0],{name:'Ana Surveying',slug:'stg-ac-listed',url:'https://websim.com/p/h7eggk0pal4mop14xi4q?company=stg-ac-listed',city:'Mobile',state:'AL'});
  assert.deepEqual(body.profile,{url:'https://websim.com/p/h7eggk0pal4mop14xi4q?profile=ana_pls'});
  const raw=JSON.stringify(body);
  for(const secret of ['555','secret.example','private.example','Private Rd','36602','AL-99887','hidden','pending','draft','merged','rejected','former','Claim Pending','claim'])
    assert.ok(!raw.toLowerCase().includes(secret.toLowerCase()),`leaked: ${secret}`);
  // Employers-only résumé: no public profile. Unknown and malformed ids: empty, 200.
  assert.deepEqual(await (await get('priv',ACADEMY)).json(),{firms:[],profile:null});
  for(const id of ['nobody','',"x' OR 1=1 --",'a'.repeat(65)]){
    const u=await get(id,ACADEMY);assert.equal(u.status,200);assert.deepEqual(await u.json(),{firms:[],profile:null});
  }
  // CORS refused for any other origin, including look-alikes.
  for(const o of ['https://evil.example','https://p2az5mr26xj27900pxtn.c.websim.com.evil.example','http://p2az5mr26xj27900pxtn.c.websim.com','null']){
    const x=await get('ana',o);assert.equal(x.headers.get('access-control-allow-origin'),null,o);
    const pre=await server.fetch(new Request('https://example.test/api/public/academy-status',{method:'OPTIONS',headers:{Origin:o,'Access-Control-Request-Method':'GET'}}),{DB:harnessDb(db)});
    assert.equal(pre.status,403);assert.equal(pre.headers.get('access-control-allow-origin'),null);
  }
  const pre=await server.fetch(new Request('https://example.test/api/public/academy-status',{method:'OPTIONS',headers:{Origin:ACADEMY,'Access-Control-Request-Method':'GET'}}),{DB:harnessDb(db)});
  assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),ACADEMY);assert.match(pre.headers.get('access-control-allow-methods'),/GET/);
  const post=await server.fetch(new Request('https://example.test/api/public/academy-status?user=ana',{method:'POST',headers:{Origin:ACADEMY},body:'{}'}),{DB:harnessDb(db)});
  assert.equal(post.status,405);
});
function harnessDb(db){
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  return {prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}};
}
