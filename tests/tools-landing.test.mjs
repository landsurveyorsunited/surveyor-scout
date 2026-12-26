// Tools (/tool/<slug>) and AI landing pages (/lp/<slug>): the server core stores items, versions and leads.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

test('server.js stays under the 1,000,000-byte platform limit', ()=>{
  assert.ok(readFileSync(new URL('../server.js',import.meta.url)).length<1e6);
});

const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
globalThis.fetch=async(url)=>{
  const u=new URL(String(url));
  if(u.host==='api.zippopotam.us')return json({places:[{'place name':'Denver','state abbreviation':'CO',latitude:'39.74',longitude:'-104.99'}]});
  if(u.host==='geo.fcc.gov')return json({results:[{county_name:'Denver County',state_code:'CO'}]});
  return json([]);
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    return {status:r.status,body:await r.json().catch(()=>null)};
  }
  return {request,db};
}
const TOOL={projectId:'99v1afvqfzm8sqtw7sq1',version:22,title:'Fenceline',role:'landing',projectType:'fence',handoff:'directory'};

test('admins add tools as drafts, publish them, and renamed slugs redirect', async()=>{
  const {request}=harness();
  assert.equal((await request('/api/lnd','POST',{kind:'tool',slug:'fenceline',data:TOOL},'someone')).status,403);
  for(const slug of['a','Bad Slug','lead','x--y','-ab',undefined])
    assert.equal((await request('/api/lnd','POST',{kind:'tool',slug,data:TOOL},'admin')).status,400,slug);
  const made=await request('/api/lnd','POST',{kind:'tool',slug:'fenceline',data:TOOL},'admin');
  assert.equal(made.status,200);
  const id=made.body.item.id;
  assert.equal(made.body.item.status,'draft');
  assert.equal((await request('/api/lnd','POST',{kind:'tool',slug:'fenceline',data:TOOL},'admin')).status,400,'slugs are unique');
  assert.equal((await request('/api/lnd/lp','POST',{},'admin')).status,404);

  assert.equal((await request('/api/lnd/tool/fenceline')).status,404,'drafts are hidden from visitors');
  assert.equal((await request('/api/lnd/tool/fenceline','GET',undefined,'admin')).body.item.data.title,'Fenceline');

  await request(`/api/lnd/${id}`,'PATCH',{status:'published'},'admin');
  assert.equal((await request('/api/lnd/tool/fenceline')).body.item.data.projectId,TOOL.projectId);

  await request(`/api/lnd/${id}`,'PATCH',{slug:'fence-studio'},'admin');
  assert.equal((await request('/api/lnd/tool/fenceline')).body.redirect,'fence-studio');
  assert.equal((await request('/api/lnd/tool/fence-studio')).status,200);
  assert.equal((await request('/api/lnd','POST',{kind:'tool',slug:'fenceline',data:TOOL},'admin')).status,400,'old slugs stay reserved for the redirect');
  assert.equal((await request(`/api/lnd/${id}`,'DELETE',undefined,'admin')).status,400,'published items must be unpublished first');

  await request('/api/lnd/switch','POST',{on:false},'admin');
  assert.equal((await request('/api/lnd/tool/fence-studio')).status,404,'kill switch hides everything');
  assert.equal((await request('/api/lnd/tool/fence-studio','GET',undefined,'admin')).status,200);
  assert.equal((await request('/api/lnd','GET',undefined,'admin')).body.on,false);
});

test('landing pages keep versions that can be restored', async()=>{
  const {request}=harness();
  const page={title:'Fence survey Denver',purpose:'fence-install',template:'map-first',copy:{hero:{headline:'v1'}}};
  const id=(await request('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data:page},'admin')).body.item.id;
  await request(`/api/lnd/${id}`,'PATCH',{data:{...page,copy:{hero:{headline:'v2'}}},note:'Edit: more urgent'},'admin');
  const v=(await request(`/api/lnd/${id}`,'GET',undefined,'admin')).body.versions;
  assert.deepEqual(v.map(x=>x.note),['Edit: more urgent']);
  const r=await request(`/api/lnd/${id}`,'PATCH',{restore:0,note:'Restore'},'admin');
  assert.equal(r.body.item.data.copy.hero.headline,'v1');
  assert.equal((await request(`/api/lnd/${id}`,'PATCH',{data:{blob:'x'.repeat(70000)}},'admin')).status,400,'oversized pages are refused');
});

test('published pages take validated leads, and signed-in leads become find-me requests', async()=>{
  const {request,db}=harness();
  const id=(await request('/api/lnd','POST',{kind:'lp',slug:'fence-denver',data:{title:'x'}},'admin')).body.item.id;
  const lead={kind:'lp',slug:'fence-denver',site:{city:'Denver',state:'CO'},contact:{name:'Pat',email:'pat@example.com'},projectType:'fence',timing:'asap',consent:true,utm:{source:'google'}};
  assert.equal((await request('/api/lnd/lead','POST',lead)).status,404,'drafts take no leads from visitors');
  await request(`/api/lnd/${id}`,'PATCH',{status:'published'},'admin');
  assert.equal((await request('/api/lnd/lead','POST',{...lead,consent:false})).status,400);
  assert.equal((await request('/api/lnd/lead','POST',{...lead,contact:{name:'Pat'}})).status,400);
  const anon=await request('/api/lnd/lead','POST',lead);
  assert.equal(anon.status,200);
  assert.equal(anon.body.signedIn,false);
  const signed=await request('/api/lnd/lead','POST',lead,'visitor');
  assert.equal(signed.status,200);
  assert.equal(signed.body.signedIn,true);
  assert.ok(signed.body.scout||signed.body.note,'the find-me request either went out or explains why not');
  const rows=db.prepare('SELECT * FROM lnd_leads').all();
  assert.equal(rows.length,2);
  assert.equal(JSON.parse(rows[0].data).utm.source,'google');
  const list=(await request('/api/lnd','GET',undefined,'admin')).body.leads;
  assert.equal(list.length,2);
  assert.equal(list[0].contact.name,'Pat');
  assert.ok(list.every(l=>!l.user_id),'visitor ids are not sent to the admin list');
  for(let i=0;i<4;i++)await request('/api/lnd/lead','POST',lead,'visitor');
  assert.equal((await request('/api/lnd/lead','POST',lead,'visitor')).status,429,'5 a day per signed-in visitor');
});
