// Recruiter Studio: approval creates the studio, jobs are matched to opted-in surveyors with reasons and gaps,
// invitations respect consent, blocks and the weekly limit, and the seeker's "Interested" opens a conversation.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const PLACES={'austin|texas':[30.27,-97.74],'round rock|texas':[30.51,-97.68],'tulsa|oklahoma':[36.15,-95.99],'denver|colorado':[39.74,-104.99]};
const realFetch=globalThis.fetch;
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  const hit=PLACES[`${u.searchParams.get('city')}|${u.searchParams.get('state')}`.toLowerCase()];
  return new Response(JSON.stringify(hit?[{lat:String(hit[0]),lon:String(hit[1])}]:[]),{status:200});
};
test.after(()=>{globalThis.fetch=realFetch;});
function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const sent=[];
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(n){sent.push(n);return {delivered:1};}},
    AI:{async chat(){return {content:'Strong field fit with an Austin base. Check the $90k pay claim.'};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();
    return {status:r.status,body:(()=>{try{return JSON.parse(text);}catch{return text;}})()};
  }
  const profile=(u,data)=>db.prepare('INSERT INTO profiles (user_id,username,data,created_at,updated_at) VALUES (?,?,?,?,?)').run(u,u,JSON.stringify({name:u,...data}),new Date().toISOString(),new Date().toISOString());
  return {request,db,sent,profile};
}
const talent=(o)=>({talent:{visible:true,headline:'Party chief',skills:['Trimble','Civil 3D'],licenses:[],city:'Austin',state:'TX',experienceYears:6,openToWork:true,...o}});
async function setup(){
  const h=harness();
  h.profile('rita',{});
  h.profile('sam',talent({}));                                            // actively seeking: recruiters allowed by default
  h.profile('pat',talent({openToWork:false,city:'Round Rock'}));          // not seeking, no explicit consent: hidden from recruiters
  h.profile('olga',talent({city:'Tulsa',state:'OK',willingToRelocate:true,preferredStates:['TX'],headline:'CAD technician',skills:['Civil 3D']}));
  h.profile('dan',talent({city:'Denver',state:'CO',recruiterContact:true,openToWork:false,headline:'Rod man'}));
  await h.request('/api/partners/recruiter','POST',{type:'application',name:'Rita',email:'rita@peak.test',company:'Peak Talent',state:'TX'},'rita');
  const app=(await h.request('/api/admin/partners?kind=recruiter','GET',undefined,'admin')).body.applications[0];
  const appr=await h.request(`/api/admin/partners/${app.id}`,'POST',{status:'approved'},'admin');
  const orgId=appr.body.studio.orgId;
  await h.request('/api/admin/partner-programs/recruiter','PUT',{open:true},'admin');
  const companyId=(await h.request('/api/studio/mine','GET',undefined,'rita')).body.orgs[0].companyId;
  const job=await h.request(`/api/companies/${companyId}/jobs`,'POST',{title:'Party Chief',location:'Austin, TX',description:'Lead a two-person crew. Trimble GNSS and Civil 3D.',
    experienceLevel:'Senior',status:'active',clientName:'Lone Star Surveying',clientState:'TX'},'rita');
  assert.equal(job.status,200,JSON.stringify(job.body));
  return {...h,orgId,companyId,jobId:job.body.job.id};
}

test('approval makes a studio that stays closed until launch; approved recruiter can list jobs',async()=>{
  const h=harness();h.profile('rita',{});
  await h.request('/api/partners/recruiter','POST',{type:'application',name:'Rita',email:'rita@peak.test',company:'Peak Talent'},'rita');
  const app=(await h.request('/api/admin/partners?kind=recruiter','GET',undefined,'admin')).body.applications[0];
  const r=await h.request(`/api/admin/partners/${app.id}`,'POST',{status:'approved'},'admin');
  assert.ok(r.body.studio.created);
  assert.equal((await h.request(`/api/studio/${r.body.studio.orgId}`,'GET',undefined,'rita')).status,403,'closed until launch');
  assert.equal((await h.request(`/api/studio/${r.body.studio.orgId}`,'GET',undefined,'admin')).status,200,'admins can preview');
  assert.equal((await h.request(`/api/studio/${r.body.studio.orgId}`,'GET',undefined,'sam')).status,404);
  const me=(await h.request('/api/me','GET',undefined,'rita')).body.user;
  assert.equal(me.partnerOrgs[0].kind,'recruiter');
  assert.equal(me.postableCompanies[0].kind,'agency');
  // An anonymous application can't get a studio.
  await h.request('/api/partners/vendor','POST',{type:'application',name:'Anon',email:'a@x.test'});
  const anon=(await h.request('/api/admin/partners?kind=vendor','GET',undefined,'admin')).body.applications[0];
  assert.match((await h.request(`/api/admin/partners/${anon.id}`,'POST',{status:'approved'},'admin')).body.studio.error,/not signed in/);
});

test('matches rank consenting surveyors with reasons and gaps',async()=>{
  const h=await setup();
  const m=await h.request(`/api/studio/${h.orgId}/jobs/${h.jobId}/matches`,'GET',undefined,'rita');
  assert.equal(m.status,200,JSON.stringify(m.body));
  const names=m.body.matches.map((x)=>x.username);
  assert.ok(names.includes('sam'));
  assert.ok(!names.includes('pat'),'not seeking and no consent');
  const sam=m.body.matches.find((x)=>x.username==='sam');
  assert.equal(sam.band,'strong');
  assert.ok(sam.reasons.includes('Party chief'));
  assert.ok(sam.reasons.some((r)=>/mi away/.test(r)));
  assert.ok(sam.reasons.some((r)=>/Knows Trimble/.test(r)));
  const olga=m.body.matches.find((x)=>x.username==='olga');
  assert.ok(olga.reasons.some((r)=>/Will relocate to TX/.test(r)),JSON.stringify(olga));
  const dan=m.body.matches.find((x)=>x.username==='dan');
  assert.ok(dan, 'explicit consent counts even when not seeking');
  assert.ok(dan.gaps.some((g)=>/not open to relocating/.test(g)));
  assert.ok(m.body.matches[0].score>=m.body.matches.at(-1).score);
  const sum=await h.request(`/api/studio/${h.orgId}/jobs/${h.jobId}/matches/sam/summary`,'POST',{},'rita');
  assert.match(sum.body.summary,/Strong field fit/);
});

test('invite → seeker says Interested → conversation; consent, limits and blocks are enforced',async()=>{
  const h=await setup();
  await h.request(`/api/studio/${h.orgId}/jobs/${h.jobId}/matches`,'GET',undefined,'rita');
  const inv=await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'sam',action:'invite',message:'Great crew, Austin based.'},'rita');
  assert.equal(inv.status,200,JSON.stringify(inv.body));assert.equal(inv.body.pipeline.stage,'contacted');
  assert.ok(h.sent.some((n)=>n.recipients.includes('sam')&&/Peak Talent thinks you'd fit Party Chief/.test(n.title)));
  assert.equal((await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'sam',action:'invite'},'rita')).status,409);
  assert.equal((await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'pat',action:'invite'},'rita')).status,403,'no consent');
  const mine=await h.request('/api/me/talent-invites','GET',undefined,'sam');
  assert.equal(mine.body.invites[0].job.employer,'Lone Star Surveying');assert.equal(mine.body.invites[0].message,'Great crew, Austin based.');
  const yes=await h.request(`/api/me/talent-invites/${mine.body.invites[0].id}`,'POST',{response:'interested'},'sam');
  assert.ok(yes.body.conversationId);
  const board=await h.request(`/api/studio/${h.orgId}/pipeline?jobId=${h.jobId}`,'GET',undefined,'rita');
  assert.equal(board.body.cards.find((c)=>c.talent.username==='sam').stage,'interested');
  assert.equal((await h.request('/api/messages','GET',undefined,'rita')).body.conversations.length,1);
  // Interview with a calendar file for both sides; placed → seeker may review the agency.
  const card=board.body.cards.find((c)=>c.talent.username==='sam');
  await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'sam',action:'interview',at:'2027-02-01T15:00:00Z'},'rita');
  const ics=await h.request(`/api/me/talent-invites/${card.id}/calendar`,'GET',undefined,'sam');
  assert.match(ics.body,/BEGIN:VCALENDAR/);
  await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'sam',action:'stage',stage:'placed'},'rita');
  const slug=(await h.request('/api/studio/mine','GET',undefined,'rita')).body.orgs[0].slug;
  const pub=await h.request(`/api/recruiters/${slug}`,'GET',undefined,'sam');
  assert.equal(pub.body.placements,1);assert.equal(pub.body.canReview,true);assert.equal(pub.body.jobs.length,1);
  assert.equal((await h.request(`/api/recruiters/${slug}/reviews`,'POST',{rating:5,text:'Fast'},'sam')).status,200);
  assert.equal((await h.request(`/api/recruiters/${slug}/reviews`,'POST',{rating:5},'olga')).status,403);
  // Blocking stops invitations and messages from the agency.
  await h.request('/api/me/partner-blocks','POST',{orgId:h.orgId},'olga');
  assert.equal((await h.request(`/api/studio/${h.orgId}/pipeline`,'POST',{jobId:h.jobId,userId:'olga',action:'invite'},'rita')).status,403);
  assert.equal((await h.request('/api/messages','POST',{to:'olga',text:'Hi'},'rita')).status,403);
  assert.ok(!(await h.request(`/api/studio/${h.orgId}/jobs/${h.jobId}/matches?refresh=1`,'GET',undefined,'rita')).body.matches.some((x)=>x.username==='olga'));
  // A cold message to someone without consent is refused; with consent it counts against the weekly limit.
  assert.equal((await h.request('/api/messages','POST',{to:'pat',text:'Hi'},'rita')).status,403);
  await h.request('/api/admin/partner-programs/recruiter','PUT',{settings:{firstMessagesPerWeek:2}},'admin');
  assert.equal((await h.request('/api/messages','POST',{to:'dan',text:'Hi Dan'},'rita')).status,200,'second first contact this week');
  assert.equal((await h.request('/api/messages','POST',{to:'dan',text:'Following up'},'rita')).status,200,'replies in an open conversation are free');
  await h.db.prepare("UPDATE conversations SET last_at = NULL").run();
  h.profile('eve',talent({city:'Austin'}));
  assert.equal((await h.request('/api/messages','POST',{to:'eve',text:'Hi Eve'},'rita')).status,429,'third first contact is over the limit');
  const rep=await h.request('/api/me/partner-reports','POST',{userId:'rita',reason:'Spammy'},'dan');
  assert.equal(rep.status,200);
});

test('live-job limit, clients, saved searches and legacy recruiter migration',async()=>{
  const h=await setup();
  await h.request('/api/admin/partner-programs/recruiter','PUT',{settings:{liveJobs:1}},'admin');
  const second=await h.request(`/api/companies/${h.companyId}/jobs`,'POST',{title:'CAD Tech',location:'Austin, TX',description:'Civil 3D drafting.',status:'active',confidentialClient:true},'rita');
  assert.equal(second.status,409);assert.match(second.body.error,/allows 1 live job/);
  const draft=await h.request(`/api/companies/${h.companyId}/jobs`,'POST',{title:'CAD Tech',location:'Austin, TX',description:'Civil 3D drafting.',status:'draft',confidentialClient:true},'rita');
  assert.equal(draft.status,200);
  const jobs=await h.request(`/api/studio/${h.orgId}/jobs`,'GET',undefined,'rita');
  assert.equal(jobs.body.jobs.length,2);assert.equal(jobs.body.jobs.find((j)=>j.title==='Party Chief').clientName,'Lone Star Surveying');
  await h.request(`/api/studio/${h.orgId}/clients`,'POST',{name:'Hill Country Geo',notes:'Pays fast'},'rita');
  const cl=(await h.request(`/api/studio/${h.orgId}/clients`,'GET',undefined,'rita')).body.clients.map((c)=>c.name);
  assert.deepEqual(cl,['Hill Country Geo','Lone Star Surveying']);
  const ss=await h.request(`/api/studio/${h.orgId}/searches`,'POST',{query:{state:'TX',relocate:true}},'rita');
  assert.equal(ss.body.matching,2,'sam in TX + olga relocating to TX');
  const home=(await h.request(`/api/studio/${h.orgId}`,'GET',undefined,'rita')).body.home;
  assert.equal(home.liveJobs,1);assert.equal(home.liveLimit,1);
  // An agency approved through the older admin queue also gets a studio.
  h.profile('lee',{});
  assert.equal((await h.request('/api/recruiter','POST',{agencyName:'Old Agency',state:'TX',email:'lee@old.test'},'lee')).status,200);
  const pending=(await h.request('/api/admin/recruiters','GET',undefined,'admin')).body.applications[0];
  assert.equal((await h.request(`/api/admin/recruiters/${pending.id}`,'POST',{decision:'approve'},'admin')).status,200);
  const orgs=(await h.request('/api/admin/partner-orgs?kind=recruiter','GET',undefined,'admin')).body.orgs.map((o)=>o.name);
  assert.ok(orgs.includes('Old Agency'));
  assert.ok(orgs.includes('Peak Talent'));
});
