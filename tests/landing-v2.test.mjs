// Landing pages v2: blocks, migration of v1 pages, audience routing (the recruiting-lead fix), fact rules,
// uniqueness, the publish gate, slugs, structured data, the next-page advisor ranking, and a server round trip.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
import * as L from '../src/services/lpBlocks.ts';

const V1_COPY={hero:{eyebrow:'Denver, CO',headline:'Know your line',subhead:'Sub',cta:'Go'},law:{title:'Law',body:'Body'},steps:{title:'Steps',items:[{title:'A',body:'a'}]},
  faq:{title:'FAQ',items:[{q:'Q?',a:'A.'}]},lead:{title:'Send it',subhead:'s',button:'Send'},cta:{headline:'End',body:'b',button:'Go'}};
const FACTS={purpose:'Fence installation',country:'US',state:'CO',stateName:'Colorado',city:'Denver',county:'Denver',zip:'',place:'Denver, CO',lat:39.74,lng:-104.99,
  firmsInState:212,firmsNearby:14,fenceLawCitation:'Colo. Rev. Stat. § 35-46-102',surveySystem:L.surveySystem('CO'),regionCode:'US-CO',demand:{searches:87,noCoverage:12,days:90,asOf:'2026-12-26',scope:'Denver County, CO'}};

test('v1 pages become blocks in their old order; recruiting pages lose the quote form', ()=>{
  const owner=L.view({purpose:'fence-install',template:'field-report',page:{copy:V1_COPY}});
  assert.deepEqual(owner.page.blocks.map(b=>b.type),['hero','law','steps','stats','tool','lead','faq','cta']);
  assert.equal(owner.layout,'classic');
  assert.equal(owner.page.blocks[0].d.headline,'Know your line');
  // The old "Recruit surveyors" purpose turned signed-in job seekers into survey requests. Now: onboarding to jobs, no tool.
  const rec=L.view({purpose:'surveyor-recruiting',template:'map-first',page:{copy:V1_COPY}});
  const types=rec.page.blocks.map(b=>b.type);
  assert.ok(!types.includes('lead')&&!types.includes('tool')&&types.includes('onboard'));
  assert.equal(L.AUDIENCES[L.purposeOf('surveyor-recruiting').audience].path,'/jobs');
});

test('drafts render only when asked', ()=>{
  const item={purpose:'fence-install',template:'neighborly',layout:'quote-funnel',page:{blocks:[{id:'a',type:'hero',d:{headline:'Live'}}]},
    draft:{page:{blocks:[{id:'a',type:'hero',d:{headline:'Draft'}}]},template:'map-first',layout:'answer-sheet',reviewer:'J'}};
  assert.equal(L.view(item).page.blocks[0].d.headline,'Live');
  assert.equal(L.view(item,true).page.blocks[0].d.headline,'Draft');
  assert.equal(L.view(item,true).layout,'answer-sheet');
});

test('recipes: only property owners get the quote form and tool; pros get onboarding', ()=>{
  for(const [id,l] of Object.entries(L.LAYOUTS))for(const a of l.for){
    const r=L.recipeFor(id,a);
    if(a==='owner')assert.ok(r.includes('lead')&&!r.includes('onboard'),id);
    else assert.ok(r.includes('onboard')&&!r.includes('lead')&&!r.includes('tool')&&!r.includes('law'),`${id}/${a}`);
  }
  for(const [id,p] of Object.entries(L.PURPOSES)){
    assert.ok(L.LAYOUTS[p.layout].for.includes(p.audience),`${id} default layout fits its audience`);
    if(p.audience!=='owner')assert.ok(p.path||L.AUDIENCES[p.audience].path,`${id} has somewhere to go`);
  }
});

test('every owner purpose uses a project type the server accepts', ()=>{
  const src=readFileSync(new URL('../server.js',import.meta.url),'utf8');
  const block=src.slice(src.indexOf('const PROPERTY_PROJECTS={'),src.indexOf('};',src.indexOf('const PROPERTY_PROJECTS={')));
  const keys=[...block.matchAll(/^(\w+):\{/gm)].map(m=>m[1]);
  assert.ok(keys.length>5);
  for(const [id,p] of Object.entries(L.PURPOSES))if(p.audience==='owner')assert.ok(keys.includes(p.projectType),`${id}: ${p.projectType}`);
});

test('fact rules: invented numbers, prices and guarantees are cut; researched numbers stay', ()=>{
  const ok=L.allowedNumbers(FACTS);
  const t='There are 212 firms in Colorado. Most surveys take 14 days. It costs about $450. We guarantee a reply. Follow these 3 steps. Statute 35-46-102 applies.';
  const out=L.checkNumbers(L.guard(t),ok);
  assert.match(out,/212 firms/); assert.match(out,/3 steps/); assert.match(out,/35-46-102/);
  assert.doesNotMatch(out,/\$450|guarantee/);
  assert.match(out,/14 days/,'14 is a researched number (firms nearby), so it passes the code check; the AI checker handles meaning');
  assert.doesNotMatch(L.checkNumbers('Over 9,000 surveys done.',ok),/9,000/);
});

test('cleanBlock keeps the shape, never takes links from the AI, and leaves button labels alone', ()=>{
  const d=L.cleanBlock('resources',{title:'Links',items:[{label:'x',url:'https://evil.example'}]},undefined,{items:[{label:'County recorder',url:'https://county.gov'}]});
  assert.deepEqual(d.items,[{label:'County recorder',url:'https://county.gov'}]);
  const f=L.cleanBlock('faq',{title:'FAQ',items:[{q:'How long?',a:'About 2 weeks.'},{q:'',a:'no question'}]},L.allowedNumbers(FACTS));
  assert.equal(f.items.length,1);
  const h=L.cleanBlock('hero',{headline:'<b>Hi</b>',cta:'Save 100%'});
  assert.equal(h.headline,'Hi'); assert.equal(h.cta,'Save 100%');
});

test('uniqueness: place-swapped pages read as duplicates, different pages do not', ()=>{
  const a='Planning a fence in Denver? Colorado law lets neighbors share the cost of a partition fence. A licensed surveyor marks the line before you dig, so the fence sits on your side and the HOA signs off.';
  const b=a.replaceAll('Denver','Boulder');
  const c='Elevation certificates in Boulder County record how high your lowest floor sits above the base flood elevation, which your insurer uses to price a flood policy.';
  const fa={city:'Denver',state:'CO',stateName:'Colorado'},fb={city:'Boulder',state:'CO',stateName:'Colorado'};
  assert.ok(L.maxOverlap(a,fa,[{text:b,facts:fb}])>0.9);
  assert.ok(L.maxOverlap(a,fa,[{text:c,facts:fb}])<0.1);
});

test('the publish gate needs a headline, meta, 4 local facts, a fact check, uniqueness and a reviewer', ()=>{
  const page={blocks:[{id:'h',type:'hero',d:{headline:'H'}}],meta:{title:'T',description:'D',keywords:[]},facts:FACTS,checked:true};
  assert.equal(L.qualityGate({page,reviewer:'Jane Doe, PLS'},0.2).ok,true);
  assert.equal(L.qualityGate({page,reviewer:''},0.2).ok,false);
  assert.equal(L.qualityGate({page:{...page,checked:false},reviewer:'J'},0.2).ok,false);
  assert.equal(L.qualityGate({page,reviewer:'J'},0.75).ok,false);
  assert.equal(L.qualityGate({page:{...page,facts:{...FACTS,firmsNearby:0,firmsInState:0,lat:null,fenceLawCitation:'',demand:undefined,surveySystem:'',county:''}},reviewer:'J'},null).ok,false);
});

test('slugs come from a formula and always pass the server rule', ()=>{
  const rule=/^[a-z0-9](-?[a-z0-9]){1,39}$/;
  assert.equal(L.slugFor('fence-install',{state:'CO',city:'Denver'}),'fence-survey-denver-co');
  assert.equal(L.slugFor('vendor-gnss',{state:''}),'gnss-vendors-us');
  for(const [id] of Object.entries(L.PURPOSES))for(const g of [{state:'CO',city:'Colorado Springs'},{state:'NC',county:'Mecklenburg'},{state:'TX',zip:'78701'},{state:''},{state:'CA',city:'Rancho Santa Margarita Something Long'}])
    assert.match(L.slugFor(id,g),rule,`${id} ${JSON.stringify(g)}`);
  assert.equal(L.surveySystem('TX'),'metes and bounds');
  assert.match(L.surveySystem('CO'),/township and range/);
});

test('structured data and geo meta tags', ()=>{
  const page={blocks:[{id:'f',type:'faq',d:{items:[{q:'Q?',a:'A.'}]}},{id:'s',type:'steps',d:{title:'How',items:[{title:'One',body:'1'}]}},{id:'x',type:'faq',hidden:true,d:{items:[]}}],meta:{title:'T',description:'D'},facts:FACTS};
  const {ld,metaTags}=L.headFor({url:'https://x.test/?lp=a',purpose:'fence-install',page,geoOpts:{radiusMi:10,coords:true,wikidata:'Q16554'},reviewer:'Jane Doe, PLS',updatedAt:'2026-12-26T00:00:00Z'});
  const types=ld['@graph'].map(n=>n['@type']);
  assert.deepEqual(types,['Organization','WebPage','BreadcrumbList','Service','FAQPage','HowTo']);
  const svc=ld['@graph'][3];
  assert.equal(svc.areaServed['@type'],'GeoCircle'); assert.equal(svc.areaServed.geoRadius,16093);
  const web=ld['@graph'][1];
  assert.equal(web.reviewedBy.name,'Jane Doe, PLS');
  assert.equal(web.spatialCoverage.name,'Denver'); assert.equal(web.spatialCoverage.containedInPlace.name,'Denver County');
  assert.equal(web.spatialCoverage.sameAs,'https://www.wikidata.org/wiki/Q16554');
  assert.deepEqual(metaTags,{'geo.region':'US-CO','geo.placename':'Denver',ICBM:'39.74, -104.99','geo.position':'39.74;-104.99'});
  const pro=L.headFor({url:'u',purpose:'vendor-general',page:{blocks:[],facts:{...FACTS,state:'',stateName:'United States',city:'',county:''}},geoOpts:{radiusMi:0,coords:false,wikidata:''},reviewer:''});
  assert.ok(!pro.ld['@graph'].some(n=>n['@type']==='Service'));
  assert.equal(pro.metaTags.ICBM,undefined);
});

test('advisor ranks real gaps, skips places that already have a page, and adds pro audiences', async()=>{
  globalThis.localStorage={_:{},getItem(k){return this._[k]??null;},setItem(k,v){this._[k]=v;}};
  const {rank,hide}=await import('../src/services/lpAdvisor.ts');
  const rows=[{state:'CO',county:'Denver',project:'fence',searches:80,noCoverage:10},{state:'CO',county:'Elbert',project:'flood',searches:20,noCoverage:15},{state:'TX',county:'Travis',project:'boundary',searches:5,noCoverage:0},{state:'CO',county:'Denver',project:'not_sure',searches:99,noCoverage:9}];
  const pages=[{id:'p1',slug:'x',purpose:'fence-install',geo:{state:'CO',county:'Denver'},page:{}}];
  const out=rank(pages,[],rows,{CO:5,NY:1});
  const keys=out.map(s=>s.key);
  assert.ok(!keys.includes('fence-install|CO|Denver'),'already has a page');
  assert.ok(keys.includes('elevation-certificate|CO|Elbert'));
  assert.ok(keys.includes('lsu-firm-leads|CO|'),'34 searches found no surveyor in CO');
  assert.ok(keys.includes('lsu-seeker|CO|')&&!keys.includes('lsu-seeker|NY|'));
  assert.ok(keys.includes('vendor-general||')&&keys.includes('recruiter-onboarding||'));
  for(const s of out)assert.ok(L.LAYOUTS[s.layout].for.includes(L.purposeOf(s.purpose).audience),s.key);
  hide('elevation-certificate|CO|Elbert',7);
  assert.ok(!rank(pages,[],rows,{}).some(s=>s.key==='elevation-certificate|CO|Elbert'));
});

test('a full v2 page with a draft fits the server store and reads back for visitors', async()=>{
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  const req=async(path,method='GET',body,user)=>{const headers={'Content-Type':'application/json'};if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);return {status:r.status,body:await r.json().catch(()=>null)};};
  // A generous page: every block type, long copy everywhere.
  const long=n=>'Surveyors in Denver mark the line before the fence goes in. '.repeat(n).slice(0,n);
  // Every block type at the cleaner's maximum lengths (the worst case the AI can produce).
  const raw={eyebrow:long(200),headline:long(200),subhead:long(400),cta:'Go',button:'Go',title:long(200),body:long(1000),q:long(200),a:long(800),
    items:Array.from({length:9},()=>({title:long(200),body:long(1000),q:long(200),a:long(800)})),rows:Array.from({length:9},()=>({name:long(100),what:long(300),when:long(300)}))};
  const blocks=Object.keys(L.BLOCK_INFO).map((type,i)=>({id:'b'+i,type,d:L.cleanBlock(type,raw)}));
  const page={blocks,meta:{title:long(60),description:long(160),keywords:['a','b']},facts:FACTS,questions:Array(8).fill(long(150)),issues:Array(10).fill(long(200)),checked:true,uniqueness:0.2,review:{score:8,notes:long(400)},strategy:{angle:long(200),promise:long(200),primaryKeyword:'fence survey denver'}};
  const data={title:'Fence · Denver',purpose:'fence-install',geo:{state:'CO',city:'Denver'},template:'neighborly',layout:'quote-funnel',toolSlug:'',notes:'',country:'US',geoOpts:{radiusMi:10,coords:true,wikidata:''},reviewer:'Jane Doe, PLS',page,draft:null};
  // The draft is stored as a diff over the published page (blocks and meta, plus anything that changed).
  const draft=L.draftOf({page,template:'neighborly',layout:'quote-funnel',geoOpts:data.geoOpts,reviewer:data.reviewer},page);
  assert.equal(draft.page.facts,undefined,'unchanged facts are not copied into the draft');
  const worst=JSON.stringify({...data,draft}).length;
  // A typical generated page: one layout's recipe (8 sections), not every section type.
  const typical=blocks.filter(b=>L.recipeFor('quote-funnel','owner').includes(b.type));
  const tsize=JSON.stringify({...data,page:{...page,blocks:typical},draft:{...draft,page:{...draft.page,blocks:typical}}}).length;
  assert.ok(tsize<4e4,`a typical page plus draft at maximum lengths is ${tsize} characters`);
  console.log(`size: every section type maxed, with draft = ${worst}; one layout maxed, with draft = ${tsize}; limit 60000`);
  const c=await req('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data},'admin');
  assert.equal(c.status,200);
  const id=c.body.item.id;
  const d=await req(`/api/lnd/${id}`,'PATCH',{data:{...data,draft:{page:{...page,blocks:blocks.slice(0,2)},template:'map-first',layout:'answer-sheet'}},note:'Draft saved'},'admin');
  assert.equal(d.status,200);
  await req(`/api/lnd/${id}`,'PATCH',{status:'published'},'admin');
  const pub=await req('/api/lnd/lp/fence-survey-denver-co','GET',undefined,'visitor');
  assert.equal(pub.status,200);
  const v=L.view({...pub.body.item.data});
  assert.equal(v.page.blocks.length,blocks.length,'visitors see the published blocks, not the draft');
  assert.equal(L.view({...pub.body.item.data},true).layout,'answer-sheet');
});

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  const req=async(path,method='GET',body,user)=>{const headers={'Content-Type':'application/json'};if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://example.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);return {status:r.status,body:await r.json().catch(()=>null)};};
  return {db,req};
}
const lp=(n,extra={})=>({title:`P${n}`,purpose:'fence-install',geo:{state:'CO',city:`Town${n}`},template:'neighborly',layout:'quote-funnel',toolSlug:'',notes:'',page:{blocks:[],meta:{title:`T${n}`,description:'D'},facts:{place:`Town${n}, CO`,stateName:'Colorado'},checked:true},reviewer:'Pat Lee, PLS',...extra});

test('the shortened schema expands to plain SQL and creates the landing tables', ()=>{
  assert.ok(!schema.includes('~'));
  assert.match(schema,/CREATE TABLE IF NOT EXISTS profiles\(user_id TEXT PRIMARY KEY,/);
  assert.match(schema,/CREATE TABLE IF NOT EXISTS lnd_views\(day TEXT NOT NULL,slug TEXT NOT NULL,n INTEGER NOT NULL DEFAULT 0/);
  const {db}=harness();
  for(const t of ['lnd','lnd_leads','lnd_views'])assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name=?").get(t),t);
});

test('public list and view counts cover published pages only', async()=>{
  const {req}=harness();
  const a=(await req('/api/lnd','POST',{kind:'lp',slug:'fence-survey-town1-co',data:lp(1)},'admin')).body.item;
  await req('/api/lnd','POST',{kind:'lp',slug:'fence-survey-town2-co',data:lp(2)},'admin');
  await req(`/api/lnd/${a.id}`,'PATCH',{status:'published'},'admin');
  const pub=(await req('/api/lnd/pub')).body.items;
  assert.deepEqual(pub.map(x=>x.slug),['fence-survey-town1-co']);
  assert.equal(pub[0].meta.title,'T1'); assert.equal(pub[0].place,'Town1, CO'); assert.equal(pub[0].data,undefined);
  for(const slug of ['fence-survey-town1-co','fence-survey-town1-co','fence-survey-town2-co','nope'])assert.equal((await req('/api/lnd/view','POST',{slug})).status,200);
  const list=(await req('/api/lnd','GET',undefined,'admin')).body;
  assert.deepEqual(list.views,{'fence-survey-town1-co':2});
  await req('/api/lnd/switch','POST',{on:false},'admin');
  assert.deepEqual((await req('/api/lnd/pub')).body.items,[]);
});

test('quote ranges need 5 quotes from 3 firms and never name one', async()=>{
  const {db,req}=harness();
  assert.deepEqual((await req('/api/lnd/quotes?state=CO&project=fence')).body,{n:0},'works before any quote table exists');
  const add=(i,firm,cents,state='CO',type='fence')=>{
    db.prepare("INSERT INTO inquiries(id,user_id,company_id,reference,idem_key,project_type,site,contact,created_at)VALUES(?,?,?,?,?,?,?,?,?)").run('i'+i,'u','c'+firm,'r'+i,'k'+i,type,JSON.stringify({state}),'{}',new Date().toISOString());
    db.prepare("INSERT INTO inquiry_quotes(id,inquiry_id,company_id,items,total_cents,created_at)VALUES(?,?,?,?,?,?)").run('q'+i,'i'+i,'c'+firm,'[]',cents,new Date().toISOString());
  };
  add(1,1,40000);add(2,1,50000);add(3,2,60000);add(4,2,70000);
  assert.deepEqual((await req('/api/lnd/quotes?state=CO&project=fence')).body,{n:0});
  add(5,2,80000);
  assert.deepEqual((await req('/api/lnd/quotes?state=CO&project=fence')).body,{n:0},'5 quotes but only 2 firms');
  add(6,3,90000);add(7,3,99000,'TX');
  const r=(await req('/api/lnd/quotes?state=co&project=fence')).body;
  assert.deepEqual(r,{n:6,low:500,mid:600,high:700});
  assert.ok(!JSON.stringify(r).includes('c1'));
});

test('no more than 20 new landing pages publish in a week; edits to live pages are not counted', async()=>{
  const {req}=harness();
  const ids=[];
  for(let i=0;i<21;i++)ids.push((await req('/api/lnd','POST',{kind:'lp',slug:`page-${i}-co`,data:lp(i)},'admin')).body.item.id);
  for(let i=0;i<20;i++)assert.equal((await req(`/api/lnd/${ids[i]}`,'PATCH',{status:'published'},'admin')).status,200);
  const blocked=await req(`/api/lnd/${ids[20]}`,'PATCH',{status:'published'},'admin');
  assert.equal(blocked.status,429); assert.match(blocked.body.error,/20 new pages a week/);
  assert.equal((await req(`/api/lnd/${ids[0]}`,'PATCH',{data:lp(0,{title:'edited'})},'admin')).status,200);
  assert.equal((await req(`/api/lnd/${ids[0]}`,'PATCH',{status:'published'},'admin')).status,200,'republishing a live page is not a new page');
  // Taking a page down and putting it back up this week doesn't use another slot.
  assert.equal((await req(`/api/lnd/${ids[1]}`,'PATCH',{status:'draft'},'admin')).status,200);
  assert.equal((await req(`/api/lnd/${ids[1]}`,'PATCH',{status:'published'},'admin')).status,200,'republishing after unpublishing');
});

test('the server re-checks the publish checklist', async()=>{
  const {req}=harness();
  const bare=(n)=>({...lp(n),reviewer:'',page:{...lp(n).page,checked:false}});
  const id=(await req('/api/lnd','POST',{kind:'lp',slug:'unchecked-co',data:bare(1)},'admin')).body.item.id;
  const r=await req(`/api/lnd/${id}`,'PATCH',{status:'published'},'admin');
  assert.equal(r.status,422); assert.match(r.body.error,/checklist/);
  assert.equal((await req(`/api/lnd/${id}`,'PATCH',{status:'published',data:lp(1)},'admin')).status,200,'publishes once the checklist passes');
});

test('version history keeps 30 edits', async()=>{
  const {req}=harness();
  const id=(await req('/api/lnd','POST',{kind:'lp',slug:'v-co',data:lp(0)},'admin')).body.item.id;
  for(let i=1;i<=35;i++)await req(`/api/lnd/${id}`,'PATCH',{data:lp(i),note:`e${i}`},'admin');
  const v=(await req(`/api/lnd/${id}`,'GET',undefined,'admin')).body.versions;
  assert.equal(v.length,30); assert.equal(v[0].note,'e35');
});
