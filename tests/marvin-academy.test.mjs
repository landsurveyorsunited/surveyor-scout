// Marvin and Survey Academy: lectures are read as data, searched per question and linked. Network is faked.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema,parseAcademyLectures,academyMatches,academyPrompt,ACADEMY_SITE} from '../server.js';
import {seedServerText} from './server-text.mjs';

const LECTURES_JS=`export const CATEGORIES = {};
export const LECTURES = [
  {
    id: 'plss-retracement',
    title: 'PLSS Retracement',
    category: 'boundary',
    blurb: 'Rules for restoring existent, obliterated and lost corners.',
    body: \`
<p>The PLSS divides land into townships and sections.</p>
<h2>Existent, obliterated, lost</h2>
<p>A lost corner is one whose position cannot be determined from traces of the original marks or from reliable testimony. Restore a lost section corner by proportionate measurement from existent corners on the original lines. Never treat an obliterated corner as lost.</p>
\`,
    quiz: []
  },
  {
    id: 'water-boundaries',
    title: "Water Boundaries",
    category: 'boundary',
    blurb: 'Accretion versus avulsion.',
    body: \`<h2>Avulsion</h2><p>Avulsion is a sudden, perceptible change of a river's course; the boundary stays where it was before the avulsion, unlike gradual accretion which moves it.</p>\`,
    quiz: []
  }
];
export const STATE_LECTURE = (L) => ({ title: \`PLSS in \${L}\` });
`;
const CATALOG={courses:[{id:'c1',title:'Land Surveying Starter',summary:'A jurisdiction-neutral core.',category:'Geospatial & Mapping',href:'release.html?c=land-surveying-starter'},
  {id:'bad',title:'Evil',href:'javascript:alert(1)'}]};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);seedServerText(db);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const calls=[];
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},
    AI:{async chat({messages}){calls.push(messages);return {content:'ok'};}}};
  return {env,calls,async ask(text){
    const r=await server.fetch(new Request('https://example.test/api/ai/generate',{method:'POST',headers:{'Content-Type':'application/json','x-websim-user-id':'u1','x-websim-username':'u1'},
      body:JSON.stringify({messages:[{role:'user',text}],stream:true})}),env);
    await r.text();return calls.at(-1)[0].content;
  }};
}

test('lecture file is parsed as text, not run',()=>{
  const ls=parseAcademyLectures(LECTURES_JS);
  assert.deepEqual(ls.map(l=>l.id),['plss-retracement','water-boundaries']);
  assert.equal(ls[1].title,'Water Boundaries');
  assert.match(ls[0].body,/proportionate measurement/);
  assert.deepEqual(parseAcademyLectures('alert(1)'),[]);
});

test('Marvin quotes matching Academy lectures and links them; career questions get no excerpts',async()=>{
  const seen=[];
  const realFetch=globalThis.fetch;
  globalThis.fetch=async(url)=>{
    const u=String(url);seen.push(u);
    if(u.endsWith('/lectures_data.js'))return new Response(LECTURES_JS);
    if(u.endsWith('/api/catalog/all'))return Response.json(CATALOG);
    if(u.endsWith('/api/lectures'))return Response.json({lectures:[]});
    return new Response('no',{status:404});
  };
  try{
    const h=harness();
    const sys=await h.ask('How do I restore a lost section corner?');
    assert.match(sys,/## Survey Academy/);
    assert.match(sys,/Excerpts from Marvin's knowledge base/);
    assert.match(sys,/PLSS Retracement — Existent, obliterated, lost/);
    assert.ok(sys.includes(`${ACADEMY_SITE}/lecture.html?id=plss-retracement`));
    assert.ok(sys.includes(`${ACADEMY_SITE}/release.html?c=land-surveying-starter`));
    assert.ok(!sys.includes('javascript:'),'unsafe course links are replaced');
    const sys2=await h.ask('Write me a cover letter for a party chief job');
    assert.match(sys2,/### Academy lectures/);
    assert.doesNotMatch(sys2,/Excerpts from Marvin's knowledge base/);
    // Fetched once, then served from cache.
    assert.equal(seen.filter(u=>u.endsWith('/lectures_data.js')).length,1);
  }finally{globalThis.fetch=realFetch;}
});

test('without the catalog Marvin still knows the Academy home page',()=>{
  const p=academyPrompt(null,[]);
  assert.match(p,/surveyacademy\.on\.websim\.com/);
  assert.deepEqual(academyMatches(null,'lost corner'),[]);
});
