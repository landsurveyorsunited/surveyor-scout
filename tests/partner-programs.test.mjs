// Recruiter and vendor programs: waiting list and applications are stored and reviewed by admins only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}}};
  return async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    return {status:r.status,body:await r.json()};
  };
}

test('waitlist and applications are stored, deduplicated by email, and listed for admins only',async()=>{
  const request=harness();
  assert.equal((await request('/api/partners/recruiter','POST',{email:'bad'})).status,400);
  assert.equal((await request('/api/partners/unknown','POST',{email:'a@b.co'})).status,404);
  const w=await request('/api/partners/recruiter','POST',{type:'waitlist',email:'Rita@Example.test'});
  assert.equal(w.status,201);assert.equal(w.body.position,1);
  assert.equal((await request('/api/partners/recruiter','POST',{type:'waitlist',email:'rita@example.test'})).body.updated,true);
  assert.equal((await request('/api/partners/recruiter','POST',{type:'application',email:'rita@example.test'})).status,400,'name required');
  const a=await request('/api/partners/vendor','POST',{type:'application',name:'Vic Vendor',email:'vic@example.test',company:'GNSS Co',details:{products:'Receivers'}},'vic');
  assert.equal(a.status,201);
  assert.equal((await request('/api/admin/partners')).status,403);
  assert.equal((await request('/api/admin/partners','GET',undefined,'vic')).status,403);
  const all=await request('/api/admin/partners','GET',undefined,'admin');
  assert.equal(all.body.applications.length,2);
  const ven=await request('/api/admin/partners?kind=vendor','GET',undefined,'admin');
  assert.equal(ven.body.applications.length,1);assert.equal(ven.body.applications[0].details.products,'Receivers');
  const id=ven.body.applications[0].id;
  assert.equal((await request(`/api/admin/partners/${id}`,'POST',{status:'approved',note:'Good fit'},'vic')).status,403);
  const r=await request(`/api/admin/partners/${id}`,'POST',{status:'approved',note:'Good fit'},'admin');
  assert.equal(r.body.status,'approved');
});
