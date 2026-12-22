// Firm profiles: facts vs. job-import guesses, honest quote delivery, and indexable public pages. No network.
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
  const ins=(id,owner,data)=>db.prepare('INSERT INTO companies(id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run(id,owner,JSON.stringify(data),old,old);
  // Complete, claimed firm.
  ins('firm','owner',{name:'Acme Surveying',slug:'acme',address:{street:'1 Main St',city:'Denver',state:'CO',zip:'80202'},phone:'303-555-0100',services:['Boundary Surveys','ALTA/NSPS Surveys'],serviceArea:['Denver County']});
  // Unclaimed firm with a phone number only.
  ins('ridge',null,{name:'Ridge Line Surveying',slug:'ridge',address:{city:'Austin',state:'TX'},phone:'512-555-0100',services:['Topographic Surveys']});
  // Firm created by a job import: services and city are guesses.
  ins('comp-feed-x',null,{name:'Summit Geomatics',slug:'summit-geomatics-id',address:{city:'Boise',state:'ID'},services:['Boundary Surveys'],specialization:['Boundary'],importedNote:'Added from a Indeed job listing',source:{type:'feed'},website:'https://summit.test'});
  for(const u of ['owner','a','b','c','d','rec','seeker','admin'])db.prepare("INSERT INTO profiles(user_id,username,data,created_at) VALUES (?,?,'{}',?)").run(u,u,old);
  return {db,request};
}


test('quote requests only go to firms that can receive them, and say where they went',async()=>{
  const {request}=harness();
  const msg={senderName:'Pat',senderEmail:'pat@example.com',message:'Need a boundary survey for 2 acres.'};
  let r=await request('/api/contact','POST',{...msg,companyId:'ridge'},null);
  assert.equal(r.status,409);assert.match(r.body.error,/hasn't claimed.*512-555-0100/);
  r=await request('/api/contact','POST',{...msg,companyId:'firm'},null);
  assert.equal(r.status,200);assert.equal(r.body.delivered,'inbox');
  const firm=(await request('/api/companies/firm')).body.company;
  assert.equal(firm.inquiryDelivery,'inbox');
  assert.equal((await request('/api/companies/ridge')).body.company.inquiryDelivery,null);
});

test('job-import guesses stay leads until someone confirms them',async()=>{
  const {request}=harness();
  let c=(await request('/api/companies/comp-feed-x',undefined,undefined,'seeker')).body.company;
  assert.deepEqual(c.services,[]);assert.deepEqual(c.leads.services,['Boundary Surveys']);
  assert.equal(c.officeUnconfirmed,true);assert.equal(c.leads.jobLocation,'Boise, ID');
  // An admin publishes the services: they become facts, the office is still unconfirmed.
  let r=await request('/api/companies/comp-feed-x','PATCH',{services:['Boundary Surveys']},'admin');
  assert.equal(r.status,200);assert.deepEqual(r.body.company.services,['Boundary Surveys']);assert.equal(r.body.company.officeUnconfirmed,true);
  r=await request('/api/companies/comp-feed-x','PATCH',{address:{street:'9 Ridge Rd',city:'Meridian',state:'ID',zip:'83642'}},'admin');
  assert.equal(r.body.company.officeUnconfirmed,false);assert.equal(r.body.company.leads,null);
  c=(await request('/api/companies/comp-feed-x',undefined,undefined,'seeker')).body.company;
  assert.deepEqual(c.services,['Boundary Surveys']);assert.equal(c.address.city,'Meridian');
});

test('public profile pages: one URL per firm, real 404s, and only complete firms are indexable',async()=>{
  const {request}=harness();
  let r=await request('/api/public/surveyor/acme',undefined,undefined,null);
  assert.equal(r.status,200);
  assert.match(r.body,/<title>Acme Surveying \| Land Surveying in Denver, CO<\/title>/);
  assert.match(r.body,/<h1>Acme Surveying<\/h1>/);
  assert.match(r.body,/href="tel:3035550100"/);
  assert.match(r.body,/Request a quote/);
  assert.match(r.body,/"@type":"LocalBusiness"/);
  // Without a profile domain nothing is offered for indexing.
  assert.match(r.body,/name="robots" content="noindex, follow"/);
  r=await request('/api/public/surveyor/firm',undefined,undefined,null);
  assert.equal(r.status,301);
  assert.equal((await request('/api/public/surveyor/nobody',undefined,undefined,null)).status,404);
  // The unclaimed firm has no quote form; the import stub shows no guessed facts.
  assert.doesNotMatch((await request('/api/public/surveyor/ridge',undefined,undefined,null)).body,/Request a quote/);
  r=await request('/api/public/surveyor/summit-geomatics-id',undefined,undefined,null);
  assert.equal(r.status,200);assert.match(r.body,/Office not confirmed · hiring near Boise, ID/);assert.doesNotMatch(r.body,/Boundary Surveys|LocalBusiness/);

  assert.equal((await request('/api/admin/keys','PUT',{profileBase:'https://websim.com'},'admin')).status,400);
  assert.equal((await request('/api/admin/keys','PUT',{profileBase:'https://surveyors.example.com/'},'admin')).status,200);
  r=await request('/api/public/surveyor/acme',undefined,undefined,null);
  assert.match(r.body,/<link rel="canonical" href="https:\/\/surveyors.example.com\/surveyor\/acme">/);
  assert.match(r.body,/content="index, follow/);
  assert.match((await request('/api/public/surveyor/summit-geomatics-id',undefined,undefined,null)).body,/content="noindex, follow"/);
  const map=(await request('/api/public/sitemap.xml',undefined,undefined,null)).body;
  assert.match(map,/surveyor\/acme/);assert.match(map,/surveyor\/ridge/);assert.doesNotMatch(map,/summit/);
  assert.equal((await request('/api/config',undefined,undefined,null)).body.profileBase,'https://surveyors.example.com');
  const ready=(await request('/api/admin/profiles',undefined,undefined,'admin')).body;
  assert.equal(ready.ready,2);assert.equal(ready.notReady[0].id,'comp-feed-x');
});
