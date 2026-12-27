// Marvin v2: guest allowance, sources line, photos, saved chats, feedback, admin knowledge base,
// public knowledge search for Survey Academy, and Boundary AI's own allowance. Network is faked.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import server,{schema,marvinSearches,marvinState} from '../server.js';
import {seedServerText} from './server-text.mjs';

const PAGE='<html><head><title>Monument Records Guide</title></head><body><nav>menu</nav><h1>Monument records</h1><p>A corner record must be filed within 90 days after a monument is set or found during a boundary survey in Example County.</p><p>Include the monument description, ties to bearing trees and the surveyor license number.</p></body></html>';
const realFetch=globalThis.fetch;
globalThis.fetch=async(url)=>{
  const u=String(url);
  if(u.includes('example-records.org'))return new Response(PAGE,{headers:{'content-type':'text/html'}});
  return new Response('offline',{status:503});
};
test.after(()=>{globalThis.fetch=realFetch;});

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);seedServerText(db);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const calls=[];
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},
    AI:{async chat({messages}){calls.push(messages);return {content:'Answer.'};}}};
  const call=async(method,path,{user='u1',guest=false,admin=false,body,origin}={})=>{
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;if(!guest)headers['x-websim-username']=user;}
    if(guest)headers['x-websim-user-is-anonymous']='true';
    if(admin)headers['x-websim-user-role']='owner';
    if(origin)headers.Origin=origin;
    const r=await server.fetch(new Request(`https://example.test${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
    const text=await r.text();
    let json=null;try{json=JSON.parse(text);}catch{}
    return {status:r.status,body:json,text,headers:r.headers};
  };
  const ask=(text,opts={})=>call('POST','/api/ai/generate',{...opts,body:{messages:[{role:'user',text}],stream:true,...(opts.extra||{})}});
  return {call,ask,calls,db};
}
const lines=(text)=>text.trim().split('\n').map((l)=>JSON.parse(l));

test('guests get 3 free questions, then a sign-in prompt; no id at all must sign in',async()=>{
  const h=harness();
  for(let i=0;i<3;i++){const r=await h.ask('What is a vara?',{user:'anon1',guest:true});assert.equal(r.status,200);assert.equal(lines(r.text)[0].guestLeft,2-i);}
  const fourth=await h.ask('One more',{user:'anon1',guest:true});
  assert.equal(fourth.status,429);assert.equal(fourth.body.signIn,true);
  const none=await h.ask('Hi',{user:null});
  assert.equal(none.status,401);assert.equal(none.body.signIn,true);
  // Members are unaffected.
  assert.equal((await h.ask('Hi',{user:'member'})).status,200);
  // Guests never get member facts, and Marvin is told they are a guest.
  assert.match(h.calls.at(-2)[0].content,/aren't signed in/);
});

test('the first stream line lists sources; Marvin gets the action rules; a photo goes to the model as an image',async()=>{
  const h=harness();
  const r=await h.ask('Explain grid vs ground',{extra:{persona:'surveyor',photo:'data:image/jpeg;base64,/9j/AAAA'}});
  const out=lines(r.text);
  assert.ok(Array.isArray(out[0].sources));
  assert.equal(out.at(-1).done,true);
  const msgs=h.calls.at(-1);
  assert.match(msgs[0].content,/## Actions/);
  assert.match(msgs[0].content,/NEVER do surveying arithmetic yourself/);
  assert.match(msgs[0].content,/a land surveyor \(technical help/);
  const last=msgs.at(-1).content;
  assert.ok(Array.isArray(last)&&last.some((p)=>p.type==='image_url'));
  // A bad photo is ignored rather than sent.
  await h.ask('Hello',{extra:{photo:'javascript:alert(1)'}});
  assert.equal(typeof h.calls.at(-1).at(-1).content,'string');
});

test('site searches: routing for the evaluation questions',()=>{
  const {questions}=JSON.parse(fs.readFileSync(new URL('./fixtures/marvin-evals.json',import.meta.url),'utf8'));
  for(const x of questions)assert.deepEqual(marvinSearches(x.q).sort(),[...x.searches].sort(),x.q);
  assert.equal(marvinState('renew my license in Texas'),'TX');
  assert.equal(marvinState('jobs in TX please'),'TX');
  assert.equal(marvinState('Is it OR or AND'),null);
});

test('live listings reach the prompt and the sources, with site links',async()=>{
  const h=harness();
  h.db.prepare('INSERT INTO companies (id,data,created_at,updated_at) VALUES (?,?,?,?)').run('comp-77',JSON.stringify({name:'Kenai Land Surveys',slug:'kenai-land-surveys',address:{city:'Kenai',state:'AK'},services:['Boundary']}),'2026-01-01','2026-01-01');
  const r=await h.ask('Find a surveyor near me in Kenai, Alaska');
  const src=lines(r.text)[0].sources;
  assert.ok(src.some((s)=>s.kind==='firm'&&s.url==='/surveyor/kenai-land-surveys'));
  assert.match(h.calls.at(-1)[0].content,/Live results from Surveyor Scout/);
});

test('saved chats: members only, own chats only, newest first',async()=>{
  const h=harness();
  const msgs=[{id:'a',role:'user',text:'Hi'},{id:'b',role:'assistant',text:'Hello',sources:[{kind:'lecture',title:'PLSS',url:'https://x.test'}]}];
  assert.equal((await h.call('PUT','/api/marvin/chats/chat-one',{guest:true,user:'anon',body:{messages:msgs}})).status,401);
  assert.equal((await h.call('PUT','/api/marvin/chats/chat-one',{body:{messages:msgs}})).status,200);
  assert.equal((await h.call('PUT','/api/marvin/chats/chat-two',{body:{messages:[{role:'user',text:'Second'}]}})).status,200);
  const list=(await h.call('GET','/api/marvin/chats')).body.chats;
  assert.deepEqual(list.map((c)=>c.title),['Second','Hi']);
  assert.equal((await h.call('GET','/api/marvin/chats/chat-one',{user:'u2'})).status,404);
  assert.equal((await h.call('PUT','/api/marvin/chats/chat-one',{user:'u2',body:{messages:msgs}})).status,404,'cannot overwrite someone else\'s chat');
  const got=(await h.call('GET','/api/marvin/chats/chat-one')).body.chat;
  assert.equal(got.messages[1].sources[0].title,'PLSS');
  await h.call('DELETE','/api/marvin/chats/chat-one');
  assert.equal((await h.call('GET','/api/marvin/chats')).body.chats.length,1);
});

test('feedback: one vote per answer, reviewed by admins',async()=>{
  const h=harness();
  assert.equal((await h.call('POST','/api/marvin/feedback',{guest:true,user:'anon',body:{vote:'down'}})).status,401);
  await h.call('POST','/api/marvin/feedback',{body:{vote:'up',answerId:'ans1',question:'Q',answer:'A'}});
  await h.call('POST','/api/marvin/feedback',{body:{vote:'down',answerId:'ans1',question:'Q',answer:'A',note:'Wrong curve formula'}});
  assert.equal((await h.call('GET','/api/admin/marvin/feedback')).status,403);
  const f=(await h.call('GET','/api/admin/marvin/feedback?vote=down',{admin:true})).body;
  assert.equal(f.items.length,1);assert.equal(f.items[0].note,'Wrong curve formula');assert.deepEqual(f.counts,{up:0,down:1});
  await h.call('POST',`/api/admin/marvin/feedback/${f.items[0].id}`,{admin:true,body:{reviewed:true}});
  assert.equal((await h.call('GET','/api/admin/marvin/feedback?vote=down',{admin:true})).body.items.length,0);
});

test('admin knowledge base: add a page or text, Marvin and Survey Academy can search it',async()=>{
  const h=harness();
  assert.equal((await h.call('POST','/api/admin/marvin/knowledge',{body:{title:'x',text:'y'.repeat(100)}})).status,403);
  const bad=await h.call('POST','/api/admin/marvin/knowledge',{admin:true,body:{url:'http://192.168.1.1/x'}});
  assert.equal(bad.body.source.status,'error');
  const page=(await h.call('POST','/api/admin/marvin/knowledge',{admin:true,body:{url:'https://example-records.org/guide'}})).body.source;
  assert.equal(page.status,'ready');assert.equal(page.title,'Monument Records Guide');assert.ok(page.passages>=1);
  await h.call('POST','/api/admin/marvin/knowledge',{admin:true,body:{title:'Office SOP',text:'Every boundary survey gets a second-person check of the closure and the legal description before the plat is signed. '.repeat(2)}});
  const list=(await h.call('GET','/api/admin/marvin/knowledge',{admin:true})).body;
  assert.equal(list.sources.length,3);
  const t=(await h.call('GET','/api/admin/marvin/test?q='+encodeURIComponent('When must a corner record be filed after a monument is set?'),{admin:true})).body;
  assert.equal(t.knowledge[0].title,'Monument Records Guide');
  // Marvin reads it.
  const r=await h.ask('When must a corner record be filed after a monument is set?');
  assert.ok(lines(r.text)[0].sources.some((s)=>s.title==='Monument Records Guide'));
  assert.match(h.calls.at(-1)[0].content,/filed within 90 days/);
  // Survey Academy's Marvin can search it (CORS only for the Academy).
  const pub=await h.call('GET','/api/public/marvin-knowledge?q='+encodeURIComponent('corner record filed monument'),{user:null,origin:'https://surveyacademy.on.websim.com'});
  assert.equal(pub.status,200);assert.equal(pub.headers.get('access-control-allow-origin'),'https://surveyacademy.on.websim.com');
  assert.equal(pub.body.passages[0].title,'Monument Records Guide');
  const other=await h.call('GET','/api/public/marvin-knowledge?q=x',{user:null,origin:'https://evil.example'});
  assert.equal(other.headers.get('access-control-allow-origin'),null);
  // Removing a source takes it out of Marvin's reading.
  await h.call('DELETE',`/api/admin/marvin/knowledge/${page.id}`,{admin:true});
  const t2=(await h.call('GET','/api/admin/marvin/test?q='+encodeURIComponent('When must a corner record be filed after a monument is set?'),{admin:true})).body;
  assert.ok(!t2.knowledge.some((k)=>k.title==='Monument Records Guide'));
});

test('Boundary AI has its own allowance, separate from Marvin',async()=>{
  const h=harness();
  for(let i=0;i<30;i++)h.db.prepare('INSERT INTO ai_usage (user_id,created_at) VALUES (?,?)').run('u1',new Date().toISOString());
  assert.equal((await h.ask('Hi')).status,429);
  const b=await h.call('POST','/api/boundary/analyze',{body:{description:'Fence 3 ft over the line',jurisdiction:'Texas'}});
  assert.equal(b.status,200);
});

test('public mode: plain-language guide, the page and searched place, and nearby firms from it',async()=>{
  const h=harness();
  h.db.prepare('INSERT INTO companies (id,data,created_at,updated_at) VALUES (?,?,?,?)').run('comp-88',JSON.stringify({name:'Valley Boundary Co',slug:'valley-boundary',address:{city:'Phoenix',state:'AZ'},services:['Boundary']}),'2026-01-01','2026-01-01');
  const r=await h.ask('I need a survey for a new fence, who can do it?',{extra:{persona:'public',page:{path:'/find',where:'Phoenix, Arizona',project:'fence'}}});
  const sys=h.calls.at(-1)[0].content;
  assert.match(sys,/Talking with a property owner or member of the public/);
  assert.match(sys,/searched for surveyors near: Phoenix, Arizona/);
  assert.match(sys,/find-a-surveyor search/);
  assert.ok(lines(r.text)[0].sources.some((s)=>s.title==='Valley Boundary Co'),'the searched place picks the state');
  await h.ask('How do I restore a lost corner?',{extra:{persona:'surveyor'}});
  assert.doesNotMatch(h.calls.at(-1)[0].content,/Talking with a property owner/);
});

test('crew: join a claimed firm, shown on the account; unclaimed firms must be claimed first',async()=>{
  const h=harness();
  h.db.prepare('INSERT INTO companies (id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('comp-c1','boss',JSON.stringify({name:'Claimed Co',slug:'claimed-co'}),'2026-01-01','2026-01-01');
  h.db.prepare('INSERT INTO companies (id,data,created_at,updated_at) VALUES (?,?,?,?)').run('comp-u1',JSON.stringify({name:'Unclaimed Co'}),'2026-01-01','2026-01-01');
  assert.equal((await h.call('POST','/api/crew',{guest:true,user:'anon',body:{companyId:'comp-c1'}})).status,401);
  assert.equal((await h.call('POST','/api/crew',{body:{companyId:'comp-u1'}})).status,409);
  const r=await h.call('POST','/api/crew',{body:{companyId:'comp-c1',title:'Party Chief'}});
  assert.equal(r.status,200);assert.deepEqual(r.body.crew.map((c)=>[c.name,c.title]),[['Claimed Co','Party Chief']]);
  assert.equal((await h.call('GET','/api/crew')).body.crew.length,1);
  await h.call('DELETE','/api/crew/comp-c1');
  assert.equal((await h.call('GET','/api/crew')).body.crew.length,0);
});

test('owner mode: Marvin reads the firm\'s numbers and open leads without contact details, only for its managers',async()=>{
  const h=harness();
  h.db.prepare('INSERT INTO companies (id,owner_id,data,created_at,updated_at) VALUES (?,?,?,?,?)').run('comp-o1','boss',JSON.stringify({name:'Mesa Lines LLC',slug:'mesa-lines',address:{city:'Mesa',state:'AZ'}}),'2026-01-01','2026-01-01');
  h.db.prepare("INSERT INTO company_members (company_id,user_id,role,created_at) VALUES ('comp-o1','boss','owner','2026-01-01')").run();
  h.db.prepare("INSERT INTO inquiries (id,user_id,company_id,reference,idem_key,project_type,site,contact,status,created_at) VALUES ('i1','home','comp-o1','SQ-1','k','boundary',?,?,'received',?)")
    .run(JSON.stringify({city:'Gilbert',county:'Maricopa',state:'AZ',street:'9 Secret Ln'}),JSON.stringify({name:'Pat Home',email:'pat@home.test',phone:'480-555-0000'}),new Date().toISOString());
  await h.ask('Draft a reply to my newest lead',{user:'boss',extra:{persona:'employer',page:{path:'/org',firm:'comp-o1'}}});
  const sys=h.calls.at(-1)[0].content;
  assert.match(sys,/Helping a surveying company owner/);
  assert.match(sys,/Firm: Mesa Lines LLC/);
  assert.match(sys,/SQ-1: .* in Gilbert, Maricopa County, AZ/);
  assert.doesNotMatch(sys,/pat@home\.test|480-555-0000|9 Secret Ln/);
  assert.match(sys,/their company hub/);
  // Someone who doesn't manage the firm gets no firm data, even with its id in the page.
  await h.ask('Summarise my month',{user:'nosy',extra:{persona:'employer',page:{path:'/org',firm:'comp-o1'}}});
  assert.doesNotMatch(h.calls.at(-1)[0].content,/Mesa Lines LLC|SQ-1/);
});
