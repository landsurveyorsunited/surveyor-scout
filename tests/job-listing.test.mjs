// "List a Job": staff seats, posting rights, recruiting agencies and job imports from links. No live data or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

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
  }},NOTIFICATIONS:{async send(){return {delivered:1};}},
  AI:{async chat(){return {content:JSON.stringify({isJob:true,title:'Survey Party Chief',summary:'Lead a two-person boundary crew.',responsibilities:['Run the crew'],requirements:['3 years field'],benefits:['Truck'],company:'Summit Geomatics',employerType:'firm',city:'Boise',state:'ID',employmentType:'Full-time',license:'SIT/LSIT',fieldOfficeSplit:'Field-Heavy',equipment:['Trimble R12i']})};}}};
  async function request(path,method='GET',body,user='owner'){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data};
  }
  const old='2020-01-01T00:00:00.000Z';
  db.prepare('INSERT INTO companies(id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('firm','owner',JSON.stringify({name:'Acme Surveying',slug:'acme',address:{city:'Denver',state:'CO'},website:'https://acme.test'}),old,old);
  db.prepare('INSERT INTO companies(id,data,created_at,updated_at) VALUES (?,?,?,?)').run('ridge',JSON.stringify({name:'Ridge Line Surveying',slug:'ridge',address:{city:'Austin',state:'TX'},website:'https://ridgeline.test'}),old,old);
  for(const u of ['owner','a','b','c','d','e','f','g','h','i','j','k','rec','seeker','admin'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,old);
  return {db,request};
}

test('owners get up to 10 staff seats, and only team members see posting rights',async()=>{
  const {request}=harness();
  let me=(await request('/api/me')).body.user;
  assert.deepEqual(me.postableCompanies.map(c=>[c.id,c.role,c.kind]),[['firm','owner','firm']]);
  assert.equal((await request('/api/me','GET',undefined,'seeker')).body.user.postableCompanies.length,0);

  const ids=[];
  const crew=[['a','manager'],['b','recruiter'],['c','recruiter'],...'efghijk'.split('').map(u=>[u,'recruiter'])];
  for(const [u,role] of crew){
    const r=await request('/api/companies/firm/team','POST',{username:u,role});assert.equal(r.status,200);ids.push(r.body.id);
  }
  // Pending invites hold seats.
  let r=await request('/api/companies/firm/team','POST',{username:'d',role:'manager'});
  assert.equal(r.status,409);assert.match(r.body.error,/up to 10 staff/);
  assert.deepEqual((await request('/api/companies/firm/team')).body.seats,{members:0,invites:10,used:10,limit:10});
  // Cancelling an invite frees its seat.
  assert.equal((await request(`/api/companies/firm/invites/${ids[2]}`,'DELETE')).status,200);
  assert.equal((await request(`/api/team/invites/${ids[2]}`,'POST',{accept:true},'c')).status,404);
  r=await request('/api/companies/firm/team','POST',{username:'d',role:'manager'});assert.equal(r.status,200);
  const accepted=[[ids[0],'a'],[ids[1],'b'],[r.body.id,'d'],...ids.slice(3).map((id,i)=>[id,'efghijk'[i]])];
  for(const [id,u] of accepted)assert.equal((await request(`/api/team/invites/${id}`,'POST',{accept:true},u)).status,200);
  assert.equal((await request('/api/companies/firm/team','POST',{username:'c',role:'manager'})).status,409);

  me=(await request('/api/me','GET',undefined,'b')).body.user;
  assert.deepEqual(me.postableCompanies.map(c=>[c.id,c.role]),[['firm','recruiter']]);
  r=await request('/api/companies/firm/jobs','POST',{title:'Party Chief',description:'Lead a crew',location:'Denver, CO',salaryRange:'$30-$38/hr'},'b');
  assert.equal(r.status,200);
  assert.equal((await request('/api/companies/firm/jobs','POST',{title:'X',description:'Y',location:'Z'},'seeker')).status,403);
  // Removing a member frees a seat again.
  assert.equal((await request('/api/companies/firm/team/a','DELETE')).status,200);
  assert.equal((await request('/api/companies/firm/team')).body.seats.used,9);
});

test('approved recruiters list jobs for named clients (added to the directory) or confidential ones',async()=>{
  const {db,request}=harness();
  assert.equal((await request('/api/recruiter','POST',{agencyName:'GeoTalent',state:'ZZ',email:'x@geotalent.test'},'rec')).status,400);
  let r=await request('/api/recruiter','POST',{agencyName:'GeoTalent Partners',state:'CO',city:'Denver',email:'jo@geotalent.test',website:'geotalent.test'},'rec');
  assert.equal(r.status,200);assert.equal(r.body.application.status,'pending');
  assert.equal((await request('/api/recruiter','POST',{agencyName:'Again',state:'CO',email:'jo@geotalent.test'},'rec')).status,409);
  assert.equal((await request('/api/me','GET',undefined,'rec')).body.user.postableCompanies.length,0);
  assert.equal((await request('/api/admin/recruiters','GET',undefined,'rec')).status,403);
  const list=(await request('/api/admin/recruiters','GET',undefined,'admin')).body.applications;
  assert.equal(list.length,1);assert.equal(list[0].signals.emailMatchesWebsite,true);
  assert.equal((await request('/api/admin/counts','GET',undefined,'admin')).body.recruiters,1);
  r=await request(`/api/admin/recruiters/${list[0].id}`,'POST',{decision:'approve'},'admin');assert.equal(r.status,200);
  const agencyId=r.body.companyId;
  const me=(await request('/api/me','GET',undefined,'rec')).body.user;
  assert.deepEqual(me.postableCompanies.map(c=>[c.id,c.role,c.kind]),[[agencyId,'owner','agency']]);
  assert.equal(me.recruiterApplication.status,'approved');
  const agency=JSON.parse(db.prepare('SELECT data FROM companies WHERE id=?').get(agencyId).data);
  assert.equal(agency.hiddenFromDirectory,true);assert.equal(agency.employerType,'recruiter');
  // Owners cannot turn an agency into a firm.
  await request(`/api/companies/${agencyId}`,'PATCH',{employerType:'firm'},'rec');
  assert.equal(JSON.parse(db.prepare('SELECT data FROM companies WHERE id=?').get(agencyId).data).employerType,'recruiter');

  const job={title:'Survey Tech',description:'Field work',location:'Austin, TX'};
  assert.equal((await request(`/api/companies/${agencyId}/jobs`,'POST',job,'rec')).status,400);
  // Existing firm: linked, not duplicated.
  r=await request(`/api/companies/${agencyId}/jobs`,'POST',{...job,clientName:'Ridge Line Surveying LLC',clientState:'TX'},'rec');
  assert.equal(r.status,200);assert.equal(r.body.job.clientCompanyId,'ridge');assert.equal(r.body.clientFirm.added,false);
  // New client: joins the directory, unclaimed.
  r=await request(`/api/companies/${agencyId}/jobs`,'POST',{...job,clientName:'Mesa Geospatial',clientCity:'Tucson',clientState:'AZ'},'rec');
  assert.equal(r.status,200);assert.equal(r.body.clientFirm.added,true);
  const mesa=db.prepare('SELECT * FROM companies WHERE id=?').get(r.body.job.clientCompanyId);
  assert.equal(JSON.parse(mesa.data).name,'Mesa Geospatial');assert.equal(mesa.owner_id,null);
  r=await request(`/api/companies/${agencyId}/jobs`,'POST',{...job,confidentialClient:true},'rec');
  assert.equal(r.status,200);
  const board=(await request('/api/jobs','GET',undefined,null)).body.jobs;
  assert.deepEqual(board.map(j=>j.companyName).sort(),['Confidential client','Mesa Geospatial','Ridge Line Surveying']);
  assert.ok(board.every(j=>j.agencyName==='GeoTalent Partners'));
});

test('importing a job from a link reads structured data and places the employer in the directory',async()=>{
  const {db,request}=harness();
  const page=`<html><head><title>Job</title><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':[{'@type':'WebPage'},{'@type':'JobPosting',title:'Survey Party Chief',description:'&lt;p&gt;Lead boundary crews across Idaho. Trimble R12i, Civil 3D.&lt;/p&gt;',
    hiringOrganization:{'@type':'Organization',name:'Summit Geomatics',sameAs:'https://summitgeo.test'},jobLocation:{address:{addressLocality:'Boise',addressRegion:'Idaho'}},
    employmentType:'FULL_TIME',baseSalary:{currency:'USD',value:{minValue:70000,maxValue:90000,unitText:'YEAR'}},datePosted:'2026-12-01'}]})}</script></head><body>…</body></html>`;
  const realFetch=globalThis.fetch;
  globalThis.fetch=async(u)=>{
    const href=String(u?.url||u);
    if(href.startsWith('https://jobs.example.test/'))return new Response(page,{status:200,headers:{'content-type':'text/html'}});
    if(href.startsWith('https://blocked.test/'))return new Response('no',{status:999});
    if(href.includes('nominatim'))return Response.json([]);
    return realFetch(u);
  };
  try{
    assert.equal((await request('/api/jobs/import','POST',{companyId:'firm',url:'https://jobs.example.test/1'},'seeker')).status,403);
    assert.equal((await request('/api/jobs/import','POST',{companyId:'firm',url:'http://127.0.0.1/admin'})).status,422);
    let r=await request('/api/jobs/import','POST',{companyId:'firm',url:'https://blocked.test/job'});
    assert.equal(r.status,422);assert.equal(r.body.needText,true);
    r=await request('/api/jobs/import','POST',{companyId:'firm',url:'https://jobs.example.test/1'});
    assert.equal(r.status,200);
    assert.equal(r.body.structured,true);
    assert.equal(r.body.draft.title,'Survey Party Chief');
    assert.equal(r.body.draft.location,'Boise, ID');
    assert.equal(r.body.draft.salaryRange,'$70,000 - $90,000 / yr');
    assert.equal(r.body.employer.name,'Summit Geomatics');
    assert.equal(r.body.mismatch,'Summit Geomatics'); // Acme is importing someone else's post
    assert.equal(r.body.directory.status,'self');

    // Admin: pasted links go through the normal preview → import and add the employer to the directory.
    const {batchId}=(await request('/api/imports/batches','POST',{dryRun:true},'admin')).body;
    r=await request('/api/imports/links','POST',{batchId,urls:['https://jobs.example.test/1','https://blocked.test/x']},'admin');
    assert.deepEqual(r.body.results.map(x=>x.status),['queued','error']);
    await request('/api/imports/process','POST',{batchId},'admin');
    r=await request('/api/imports/commit','POST',{batchId},'admin');
    assert.equal(r.body.committed,1);
    const firm=db.prepare("SELECT data FROM companies WHERE json_extract(data,'$.name')='Summit Geomatics'").get();
    assert.ok(firm,'employer added to the directory');
    assert.equal(JSON.parse(firm.data).address.state,'ID');
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM feed_sources WHERE id='links' AND enabled=0").get().n,1);
  }finally{globalThis.fetch=realFetch;}
});
