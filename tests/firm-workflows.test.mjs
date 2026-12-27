// Isolated permissions and workflow integration checks; no live data or email.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

test('trust, membership periods, pipeline, analytics and paginated directory',async()=>{
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({
    bind:(...a)=>query(sql,a),
    async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},
    async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};},
  });
  const notices=[];
  const env={DB:{prepare:sql=>query(sql),async batch(statements){
    db.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());db.exec('COMMIT');return r;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }},NOTIFICATIONS:{async send(n){notices.push(n);return {delivered:1};}}};
  async function request(path,method='GET',body,user='owner'){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='owner';
    if(user==='collab'){headers['x-websim-user-role']='admin';}
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,body:data,headers:r.headers};
  }
  const old='2020-01-01T00:00:00.000Z';
  const firm={name:'Acme Surveying',slug:'acme',address:{city:'Denver',state:'CO'},location:{lat:39.7,lng:-104.9},website:'https://acme.test',email:'office@acme.test',phone:'123',description:'Original'};
  db.prepare('INSERT INTO companies(id,owner_id,data,is_verified,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('firm','owner',JSON.stringify(firm),1,old,old);
  for(const u of ['owner','manager','recruiter','next','candidate'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,old);
  const app=(id,date=old,status='Applied')=>db.prepare("INSERT INTO applications(id,user_id,company_id,job_id,data,status,created_at,updated_at) VALUES (?,'candidate','firm','job',?,?,?,?)").run(id,JSON.stringify({applicantName:'=Acme',applicantEmail:'candidate@example.test',jobTitle:'Surveyor',companyName:'Acme'}),status,date,date);
  app('old');
  db.prepare("INSERT INTO files(id,user_id,kind,company_id,name,type,chunks,created_at) VALUES ('resume','candidate','resume','firm','resume.txt','text/plain',1,?)").run(old);
  db.prepare("INSERT INTO file_chunks(file_id,idx,user_id,data) VALUES ('resume',0,'candidate','data:text/plain;base64,cmVzdW1l')").run();
  db.prepare("UPDATE applications SET file_id='resume' WHERE id='old'").run();
  assert.equal((await request('/api/companies/firm/applications')).body.applications.length,1);
  assert.equal((await request('/api/files/resume')).status,200);
  let r=await request('/api/companies/firm','PATCH',{phone:'456',description:'Updated'});
  assert.equal(r.status,200);assert.ok(r.body.company.contactChangedSinceVerification);
  r=await request('/api/companies/firm/history');assert.equal(r.body.revisions.length,1);
  assert.equal((await request('/api/companies/firm/history','POST',{revisionId:r.body.revisions[0].id})).status,200);
  assert.equal(JSON.parse(db.prepare("SELECT data FROM companies WHERE id='firm'").get().data).phone,'123');
  assert.equal((await request('/api/companies','POST',{name:'Acme Surveying LLC',address:{city:'Boulder',state:'CO'}})).status,409);
  assert.equal((await request('/api/companies/firm/email-code','POST',{email:'attacker@gmail.com'},'candidate')).status,409); // claimed
  // Invitations join at acceptance, not at firm creation.
  for(const [user,role]of [['manager','manager'],['recruiter','recruiter'],['next','manager']]){
    r=await request('/api/companies/firm/team','POST',{username:user,role});assert.equal(r.status,200);
    assert.equal((await request(`/api/team/invites/${r.body.id}`,'POST',{accept:true},user)).status,200);
    assert.equal((await request(`/api/team/invites/${r.body.id}`,'POST',{accept:true},user)).status,404);
  }
  assert.equal((await request('/api/companies/firm/applications','GET',undefined,'next')).body.applications.length,0);
  assert.equal((await request('/api/applications/old','PATCH',{status:'Screening'},'next')).status,403);
  assert.equal((await request('/api/files/resume','GET',undefined,'next')).status,403);
  assert.equal((await request('/api/companies/firm','PATCH',{phone:'999'},'recruiter')).status,403);
  const fresh=new Date(Date.now()+1000).toISOString();app('fresh',fresh);app('second',fresh);
  assert.equal((await request('/api/companies/firm/applications','GET',undefined,'recruiter')).body.applications.length,2);
  assert.equal((await request('/api/applications/fresh','PATCH',{status:'Offer'},'recruiter')).status,409);
  assert.equal((await request('/api/companies/firm/applications/bulk','POST',{ids:['fresh','old'],status:'Screening'},'recruiter')).status,403);
  assert.equal(db.prepare("SELECT status FROM applications WHERE id='fresh'").get().status,'Applied');
  assert.equal((await request('/api/companies/firm/applications/bulk','POST',{ids:['fresh','second'],status:'Screening'},'recruiter')).status,200);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM application_events WHERE application_id IN ('fresh','second')").get().n,2);
  r=await request('/api/applications/fresh','PATCH',{status:'Interviewing',interviewDate:'2030-01-02T14:00:00.000Z'},'recruiter');assert.equal(r.status,200);
  r=await request('/api/applications/fresh/calendar','GET',undefined,'candidate');
  assert.equal(r.status,200);assert.match(r.body,/DTSTART:20300102T140000Z\r\n/);
  assert.equal(r.headers.get('cache-control'),'private, no-store');
  assert.equal((await request('/api/applications/fresh/calendar','GET',undefined,'stranger')).status,403);
  assert.equal((await request('/api/applications/fresh/message','POST',{message:'Thank you for applying.'},'recruiter')).status,200);
  assert.ok((await request('/api/applications/fresh/events','GET',undefined,'candidate')).body.events.some(e=>e.message==='Thank you for applying.'));
  assert.equal((await request('/api/applications/fresh/withdraw','POST',{},'candidate')).status,200);
  assert.equal((await request('/api/applications/fresh','PATCH',{status:'Rejected'},'recruiter')).status,409);
  r=await request('/api/companies/firm/applications/export','GET',undefined,'recruiter');
  assert.match(r.body,/"'=Acme"/);assert.doesNotMatch(r.body,/"old"/);
  // A recruiter cannot retrieve client leads through the inbox or document store.
  db.prepare("INSERT INTO docs(collection,id,user_id,data,created_at,updated_at) VALUES ('contactMessages','lead','client',?,?,?)").run(JSON.stringify({companyId:'firm',message:'Private request'}),fresh,fresh);
  r=await request('/api/owner/feed?companyId=firm','GET',undefined,'recruiter');assert.ok(!r.body.items.some(i=>i.type==='lead'||i.entityId==='old'));
  assert.equal((await request('/api/docs/contactMessages','GET',undefined,'recruiter')).body.docs.length,0);
  assert.equal((await request('/api/companies/firm/team/recruiter','DELETE')).status,200);
  assert.equal((await request('/api/applications/fresh/calendar','GET',undefined,'recruiter')).status,403);
  // Explicit handover preserves historical applicants; old owner loses all access.
  assert.equal((await request('/api/companies/firm/ownership','POST',{action:'transfer',userId:'next',handoverApplications:true})).status,200);
  assert.ok((await request('/api/companies/firm/applications','GET',undefined,'next')).body.applications.some(a=>a.id==='old'));
  assert.equal((await request('/api/files/resume','GET',undefined,'next')).status,200);
  assert.equal((await request('/api/companies/firm/applications')).status,403);
  assert.equal((await request('/api/files/resume')).status,403);
  // Schema startup must never backdate a newly appointed owner.
  db.exec(schema);
  assert.equal(db.prepare("SELECT MIN(started_at) d FROM company_membership_periods WHERE user_id='next'").get().d===old,false);
  assert.equal((await request('/api/companies/firm/ownership','POST',{action:'release'},'next')).status,200);
  assert.equal(db.prepare("SELECT owner_id FROM companies WHERE id='firm'").get().owner_id,null);
  assert.equal((await request('/api/companies/firm/applications','GET',undefined,'manager')).status,403);
  // Claim proof is server-side and cannot be set in the submitted JSON.
  assert.equal((await request('/api/companies/firm/email-code','POST',{email:'office@acme.test'},'candidate')).status,503);
  assert.equal((await request('/api/claims','POST',{companyId:'firm',contactName:'Candidate',email:'office@acme.test',licenseNumber:'123',licenseState:'CO',attest:true,emailVerified:true},'candidate')).status,200);
  assert.equal(JSON.parse(db.prepare("SELECT data FROM claims WHERE user_id='candidate'").get().data).emailVerified,false);
  const salt='salt',code='123456';
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+code));
  const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
  db.prepare('INSERT INTO claim_email_codes(user_id,company_id,email,code_hash,salt,expires_at,sent_at) VALUES (?,?,?,?,?,?,?)').run('candidate','firm','office@acme.test',hash,salt,'2099-01-01',old);
  assert.equal((await request('/api/companies/firm/email-verify','POST',{email:'office@acme.test',code},'candidate')).status,200);
  assert.equal(JSON.parse(db.prepare("SELECT data FROM claims WHERE user_id='candidate'").get().data).emailVerified,true);
  assert.equal((await request('/api/companies/firm/email-verify','POST',{email:'office@acme.test',code},'candidate')).status,409);
  // Stats deduplicate signed-in views and never expose the private settings cache.
  for(let i=0;i<2;i++)assert.equal((await request('/api/usage','POST',{type:'profile_view',companyId:'firm'},'candidate')).status,200);
  r=await request('/api/companies/firm/stats','GET',undefined,'admin');
  assert.equal(r.body.days.length,30);assert.equal(r.body.days.reduce((s,d)=>s+d.profile_views,0),1);
  assert.equal((await request('/api/companies/firm/stats','GET',undefined,'candidate')).status,403);
  db.prepare('INSERT INTO companies(id,data,created_at) VALUES (?,?,?)').run('zfirm',JSON.stringify({...firm,name:'Zed',slug:'zed',address:{state:'CA',city:'LA'},location:{lat:34,lng:-118}}),old);
  r=await request('/api/companies?state=CO&limit=1','GET',undefined,null);
  assert.equal(r.body.companies.length,1);assert.deepEqual(r.body.companies[0].jobs,[]);
  assert.equal(r.body.companies[0].detailsLoaded,false);
  assert.equal((await request('/api/companies?bbox=-106,39,-104,40','GET',undefined,null)).body.companies.length,1);
  assert.equal((await request('/api/companies?limit=1','GET',undefined,null)).body.nextCursor,'firm');
  assert.equal((await request('/api/companies?after=firm&limit=1','GET',undefined,null)).body.companies[0].id,'zfirm');
  assert.equal((await request('/api/maintenance/run','POST',{},'candidate')).status,403);
  // Email delivery uses the provider, never inbox notification as mailbox proof.
  const originalFetch=globalThis.fetch,emails=[];
  let calendarSent;
  const calendarReady=new Promise(resolve=>{calendarSent=resolve;});
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    const mail=JSON.parse(options.body);emails.push(mail);
    if(mail.attachments)calendarSent(mail);
    return Response.json({id:'fake-email'});
  };
  try{
    const secret='re_test_key_for_isolated_test_only';
    r=await request('/api/admin/keys','PUT',{resendKey:secret,emailFrom:'claims@acme.test'},'admin');
    assert.equal(r.status,200);assert.equal(r.body.resendKeySet,true);assert.ok(!JSON.stringify(r.body).includes(secret));
    assert.equal((await request('/api/companies/firm/email-code','POST',{email:'office@acme.test'},'candidate')).status,200);
    const emailedCode=emails.at(-1).text.match(/\b\d{6}\b/)[0];
    assert.equal((await request('/api/companies/firm/email-code','POST',{email:'office@acme.test'},'candidate')).status,429);
    const wrong=emailedCode==='000000'?'000001':'000000';
    for(let i=0;i<5;i++)assert.equal((await request('/api/companies/firm/email-verify','POST',{email:'office@acme.test',code:wrong},'candidate')).status,400);
    assert.equal((await request('/api/companies/firm/email-verify','POST',{email:'office@acme.test',code:emailedCode},'candidate')).status,409);
    assert.equal((await request('/api/applications/second','PATCH',{status:'Interviewing',interviewDate:'2031-03-01T13:00:00.000Z'},'admin')).status,200);
    const calendar=await calendarReady;
    assert.equal(calendar.attachments[0].filename,'interview.ics');
    assert.match(atob(calendar.attachments[0].content),/BEGIN:VCALENDAR\r\n/);
  }finally{globalThis.fetch=originalFetch;}
  assert.ok(notices.some(n=>n.idempotencyKey.startsWith('interview:')));
  db.close();
});
