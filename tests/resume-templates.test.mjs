// Résumé templates on profiles: the 9 templates render any résumé safely, the profile API sends the
// chosen template and the new sections only to the people allowed to see them, and Marvin ranks
// open jobs against the asker's own résumé.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema,MARVIN_MATCH_RE,resumeJobMatch} from '../server.js';
import {TEMPLATES} from '../src/components/Career/templates/index.js';
import {SAMPLES} from '../src/components/Career/templates/samples.js';

const realFetch=globalThis.fetch;
globalThis.fetch=async()=>new Response('offline',{status:503});
test.after(()=>{globalThis.fetch=realFetch;});

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const calls=[];
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},
    AI:{async chat({messages}){calls.push(messages);return {content:'Answer.'};}}};
  const call=async(method,path,{user='u1',body}={})=>{
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    const r=await server.fetch(new Request(`https://example.test${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
    const text=await r.text();let json=null;try{json=JSON.parse(text);}catch{}
    return {status:r.status,body:json,text};
  };
  return {call,calls,db};
}

const EMPTY={name:'',credentials:'',title:'',location:'',email:'',phone:'',links:[],summary:'',licenses:[],experience:[],education:[],
  skills:[],software:[],equipment:[],certifications:[],projects:[],publications:[]};
const full=(id)=>{const s=SAMPLES[id];return {...EMPTY,...s,experience:(s.experience||[]).map((e)=>({bullets:[],...e})),education:(s.education||[]).map((e)=>({note:'',...e}))};};

test('all 9 templates render an empty résumé, a full one, and escape what people type',()=>{
  assert.equal(TEMPLATES.length,9);
  for(const t of TEMPLATES){
    const empty=t.render(EMPTY,{accent:t.accent});
    assert.match(empty,/class="page /);assert.match(empty,/Your Name/);
    assert.doesNotMatch(empty,/<h2>Experience<\/h2>/,`${t.id} hides empty sections`);
    const filled=t.render(full(t.id),{accent:'#123456',dense:true});
    assert.match(filled,/--accent:#123456/);assert.match(filled,/ dense"/);
    const evil=t.render({...EMPTY,name:'<script>alert(1)</script>',summary:'"><img src=x onerror=alert(1)>',skills:['<b>x</b>']},{accent:t.accent});
    assert.doesNotMatch(evil,/<script>|<img|<b>x/,`${t.id} escapes input`);
  }
});

const RESUME={name:'Dana Ruiz',credentials:'PLS',headline:'Party Chief',city:'Austin',state:'TX',email:'dana@example.com',phone:'555-0100',
  links:'linkedin.com/in/dana',summary:'Boundary and topo surveys.',skills:'Boundary, ALTA/NSPS',equipment:'Trimble R12',software:'Civil 3D',certifications:'OSHA 30',
  licenses:[{type:'RPLS',state:'TX',number:'6789',expiry:''}],
  experience:[{id:'a',title:'Party Chief',company:'Hill Country Surveying',location:'Austin, TX',start:'2019',end:'',details:'• Ran a 3-person crew'}],
  education:[{id:'e',degree:'B.S. Geomatics',school:'Texas A&M',year:'2015',note:'Honors thesis on GNSS'}],
  projects:[{id:'p',name:'I-35 corridor',client:'TxDOT',type:'Route survey',size:'12 mi'}],publications:'Ruiz, D. (2024). Corner records.',
  template:'field',theme:{accent:'#dc2626',dense:true,hide:['publications']},
  visibility:{basics:'public',summary:'public',experience:'public',licenses:'public',skills:'public',education:'employers',contact:'employers'}};

test('the profile sends the chosen template and new sections, filtered by who is looking',async()=>{
  const h=harness();
  assert.equal((await h.call('PUT','/api/userdata/surveyorScoutResume',{body:{value:RESUME}})).status,200);
  const pub=(await h.call('GET','/api/profiles/u1',{user:null})).body.profile;
  assert.equal(pub.viewer,'public');
  assert.equal(pub.template,'field');
  assert.deepEqual(pub.theme,{accent:'#dc2626',dense:true,hide:['publications']});
  assert.equal(pub.credentials,'PLS');assert.deepEqual(pub.links,['linkedin.com/in/dana']);
  assert.deepEqual(pub.projects,[{name:'I-35 corridor',client:'TxDOT',type:'Route survey',size:'12 mi'}]);
  assert.deepEqual(pub.publications,['Ruiz, D. (2024). Corner records.']);
  // Employers-only sections and contact details stay hidden from the public, and licence numbers from everyone else.
  assert.equal(pub.education,undefined);assert.equal(pub.email,undefined);assert.equal(pub.phone,undefined);
  assert.equal(pub.licenses[0].number,undefined);
  const self=(await h.call('GET','/api/profiles/u1')).body.profile;
  assert.equal(self.education[0].note,'Honors thesis on GNSS');assert.equal(self.email,'dana@example.com');
  // Bad values never reach the page.
  await h.call('PUT','/api/userdata/surveyorScoutResume',{body:{value:{...RESUME,template:'<x>',theme:{accent:'red;background:url(x)',hide:'all'}}}});
  const bad=(await h.call('GET','/api/profiles/u1',{user:null})).body.profile;
  assert.equal(bad.template,'modern');assert.deepEqual(bad.theme,{accent:'',dense:false,hide:[]});
});

test('the match question is recognised, and a job is scored on licence, state, tools and role',()=>{
  for(const q of ['Which jobs match my résumé?','What jobs fit my resume','jobs for me','Find jobs that suit me'])assert.ok(MARVIN_MATCH_RE.test(q),q);
  for(const q of ['Show me open survey jobs','Write a resume summary','How do I renew my license?'])assert.ok(!MARVIN_MATCH_RE.test(q),q);
  const good=resumeJobMatch(RESUME,{title:'Party Chief',location:'Round Rock, TX',licenseRequired:'RPLS preferred',description:'Trimble R12 and Civil 3D'});
  const bad=resumeJobMatch(RESUME,{title:'Hydrographic Surveyor',location:'Tampa, FL',licenseRequired:'CFedS required',description:'Multibeam'});
  assert.ok(good.score>bad.score);
  assert.ok(good.why.some((w)=>/PLS/.test(w)));assert.ok(good.why.some((w)=>/Trimble R12/.test(w)));
  assert.deepEqual(bad.gaps,['CFEDS required']);
});

test('Marvin gets jobs ranked against the asker\'s résumé, from the question or the résumé context',async()=>{
  const h=harness();
  await h.call('PUT','/api/userdata/surveyorScoutResume',{body:{value:RESUME}});
  const job=(id,data)=>h.db.prepare("INSERT INTO jobs(id,user_id,company_id,data,created_at,updated_at) VALUES (?,?,?,?,?,?)").run(id,'x','c',JSON.stringify({status:'active',expiresAt:'2099-01-01',...data}),'2026-01-01','2026-01-01');
  job('j-tx',{title:'Party Chief',slug:'party-chief-austin',location:'Austin, TX',licenseRequired:'RPLS',description:'Trimble R12 boundary work'});
  job('j-fl',{title:'Hydrographic Surveyor',slug:'hydro-tampa',location:'Tampa, FL',description:'Multibeam'});
  job('j-old',{title:'Party Chief',slug:'old',location:'Austin, TX',status:'filled'});
  const ask=(text,extra={})=>h.call('POST','/api/ai/generate',{body:{messages:[{role:'user',text}],stream:true,...extra}});
  await ask('Which jobs match my résumé?');
  const sys=h.calls.at(-1)[0].content;
  assert.match(sys,/Open jobs ranked against that résumé/);
  assert.match(sys,/\[Party Chief\]\(\/job\/party-chief-austin\)/);
  assert.doesNotMatch(sys,/hydro-tampa|\(\/job\/old\)/);
  assert.doesNotMatch(sys,/dana@example\.com|555-0100|6789/,'no contact details or licence numbers');
  await ask('What should I work on?',{context:{kind:'resume'}});
  assert.match(h.calls.at(-1)[0].content,/party-chief-austin/);
  // Someone without a résumé is pointed to /resume.
  await h.call('POST','/api/ai/generate',{user:'u2',body:{messages:[{role:'user',text:'Which jobs match my résumé?'}],stream:true}});
  assert.match(h.calls.at(-1)[0].content,/haven't filled in a résumé/);
});
