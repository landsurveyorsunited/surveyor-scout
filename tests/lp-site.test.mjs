// The crawlable site on www.surveyorscout.com (ops/lp-site.mjs behind middleware.js), end to end against server.js.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';
import {handle} from '../ops/lp-site.mjs';
import {surveySystem} from '../src/services/lpBlocks.ts';

const API='https://api.test', SITE='https://www.surveyorscout.com';
function setup(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}},NOTIFICATIONS:{async send(){return {delivered:1};}}};
  const law=readFileSync(new URL('../data/state-law.json',import.meta.url),'utf8');
  const calls=[];
  // The renderer's fetch: API calls go to server.js as an anonymous visitor; the static law file comes from the site.
  const fetchImpl=async(url,init={})=>{
    const u=new URL(String(url));calls.push(u.pathname);
    if(u.pathname==='/data/state-law.json')return new Response(law);
    if(u.origin!==API)return new Response('nope',{status:404});
    return server.fetch(new Request('https://example.test'+u.pathname+u.search,{method:init.method||'GET',headers:{'content-type':'application/json'},body:init.body}),env);
  };
  const admin=async(path,method,body)=>(await (await server.fetch(new Request('https://example.test'+path,{method,headers:{'content-type':'application/json','x-websim-user-id':'admin','x-websim-username':'admin','x-websim-user-role':'admin'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env)).json());
  const send=(path,body)=>server.fetch(new Request('https://example.test'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}),env);
  const get=(path,host=SITE)=>handle(new Request(host+path),{api:API,fetchImpl});
  return {admin,get,send,calls};
}
const facts={purpose:'Fence installation',country:'US',state:'CO',stateName:'Colorado',city:'Denver',county:'Denver',zip:'',place:'Denver, CO',lat:39.74,lng:-104.99,firmsInState:212,firmsNearby:0,
  fenceLawCitation:'Colo. Rev. Stat. § 35-46-102',fenceLawSummary:'Colorado addresses partition fences.',fenceLawSource:'https://leg.colorado.gov/x',surveySystem:surveySystem('CO'),regionCode:'US-CO',demand:{searches:87,noCoverage:12,days:90,asOf:'2026-12-26',scope:'Denver County, CO'}};
const blocks=[
  {id:'h',type:'hero',d:{eyebrow:'Denver, CO',headline:'Fence going up in Denver? Mark the line first.',subhead:'See licensed surveyors who cover your street.',cta:'Find surveyors'}},
  {id:'s',type:'stats',d:{}},{id:'p',type:'priceRange',d:{title:''}},
  {id:'l',type:'law',d:{title:'Colorado fence law',body:'Neighbors may share a partition fence.'}},
  {id:'x',type:'faq',hidden:true,d:{items:[{q:'Hidden?',a:'Should not show.'}]}},
  {id:'q',type:'faq',d:{title:'Questions',items:[{q:'Do I need a survey to build a fence in Denver?',a:'Not always, but it shows where your line is.'}]}},
  {id:'f',type:'lead',d:{title:'Send it to local firms',subhead:'One form.',button:'Send request'}},
  {id:'t',type:'trust',d:{title:'About this page'}},
  {id:'r',type:'resources',d:{title:'Links',items:[{label:'Denver assessor',url:'https://denvergov.org/assessor'},{label:'bad',url:'javascript:alert(1)'}]}},
];
const page=(extra={})=>({title:'Fence · Denver',purpose:'fence-install',geo:{state:'CO',city:'Denver'},template:'field-report',layout:'quote-funnel',toolSlug:'',notes:'',reviewer:'Jane Doe, PLS #123',geoOpts:{radiusMi:10,coords:true,wikidata:''},
  page:{blocks,facts,meta:{title:'Fence survey in Denver, CO',description:'Find licensed surveyors who cover Denver and mark the line before the fence goes in.'},checked:true},...extra});

test('a published page renders as complete HTML with its tags, and drafts stay hidden', async()=>{
  const {admin,get}=setup();
  const it=(await admin('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data:page()})).item;
  assert.equal((await get('/survey/co/fence-survey-denver-co')).status,404,'draft is not public');
  await admin(`/api/lnd/${it.id}`,'PATCH',{status:'published'});
  await admin(`/api/lnd/${it.id}`,'PATCH',{data:{...page(),draft:{page:{blocks:[{id:'h',type:'hero',d:{headline:'SECRET DRAFT'}}]},template:'neighborly',layout:'classic'}}});
  const r=await get('/survey/co/fence-survey-denver-co');
  assert.equal(r.status,200);
  assert.match(r.headers.get('cache-control'),/s-maxage/);
  const h=await r.text();
  assert.match(h,/<title>Fence survey in Denver, CO<\/title>/);
  assert.match(h,/<link rel="canonical" href="https:\/\/www\.surveyorscout\.com\/survey\/co\/fence-survey-denver-co">/);
  assert.match(h,/<meta name="geo.region" content="US-CO">/);
  assert.match(h,/<meta name="ICBM" content="39.74, -104.99">/);
  assert.match(h,/<h1>Fence going up in Denver\? Mark the line first\.<\/h1>/);
  assert.match(h,/<b>212<\/b><span class="mut">surveying firms listed in Colorado/);
  assert.match(h,/Do I need a survey to build a fence in Denver\?/);
  assert.match(h,/Reviewed by Jane Doe, PLS #123/);
  assert.match(h,/Read the statute/);
  assert.match(h,/href="https:\/\/denvergov.org\/assessor"/);
  assert.doesNotMatch(h,/javascript:alert/);
  assert.doesNotMatch(h,/Should not show|SECRET DRAFT/);
  assert.doesNotMatch(h,/median quote/,'no price range without 5 quotes from 3 firms');
  assert.match(h,/id="lf"/,'lead form is on the page');
  assert.match(h,/action="\/" onsubmit=/,'address box goes to the directory');
  const ld=JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(ld['@graph'].map(n=>n['@type']),['Organization','WebPage','BreadcrumbList','Service','FAQPage']);
  assert.equal(ld['@graph'][2].itemListElement[1].item,`${SITE}/survey/co`);
});

test('a lead sent from the crawlable page is stored like one from the app', async()=>{
  const {admin,get,send}=setup();
  const it=(await admin('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data:page()})).item;
  await admin(`/api/lnd/${it.id}`,'PATCH',{status:'published'});
  const h=await (await get('/survey/co/fence-survey-denver-co')).text();
  // The body the page's script builds: same route and fields as the app's LeadForm.
  assert.match(h,/fetch\('\/api\/lnd\/lead'/);
  assert.match(h,/kind:'lp',slug:"fence-survey-denver-co",projectType:"fence"/);
  const r=await send('/api/lnd/lead',{kind:'lp',slug:'fence-survey-denver-co',projectType:'fence',timing:'two_weeks',message:'',consent:true,utm:{source:'google'},site:{city:'Denver',zip:'',state:'CO'},contact:{name:'Ann',email:'ann@example.com',phone:''}});
  assert.equal(r.status,200);
  const leads=(await admin('/api/lnd','GET')).leads;
  assert.equal(leads.length,1); assert.equal(leads[0].slug,'fence-survey-denver-co'); assert.deepEqual(leads[0].utm,{source:'google'});
});

test('hubs, old slugs, wrong states, sitemap, robots and llms.txt', async()=>{
  const {admin,get}=setup();
  const a=(await admin('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data:page()})).item;
  await admin(`/api/lnd/${a.id}`,'PATCH',{status:'published'});
  const b=(await admin('/api/lnd','POST',{kind:'lp',slug:'gnss-vendors-us',data:page({purpose:'vendor-general',geo:{state:''},title:'Vendors',page:{blocks:[{id:'h',type:'hero',d:{headline:'Sell to surveyors'}},{id:'o',type:'onboard',d:{title:'Apply',button:'Apply now'}}],meta:{title:'Sell to surveyors',description:'Reach firms.'},facts:{state:'',stateName:'United States',place:'the United States'},checked:true}})})).item;
  await admin(`/api/lnd/${b.id}`,'PATCH',{status:'published'});
  await admin(`/api/lnd/${a.id}`,'PATCH',{slug:'denver-fence-survey-co'});

  const old=await get('/survey/co/fence-survey-denver-co');
  assert.equal(old.status,301); assert.equal(old.headers.get('location'),'/survey/co/denver-fence-survey-co');
  const wrong=await get('/survey/tx/denver-fence-survey-co');
  assert.equal(wrong.status,301); assert.equal(wrong.headers.get('location'),'/survey/co/denver-fence-survey-co');
  assert.equal((await get('/survey/CO/denver-fence-survey-co')).headers.get('location'),'/survey/co/denver-fence-survey-co');
  assert.equal((await get('/survey/co/nope')).status,404);
  assert.equal((await get('/survey/zz')).status,404);

  const vend=await (await get('/survey/us/gnss-vendors-us')).text();
  assert.match(vend,/href="\/#\/join\/vendors">Apply now/);
  assert.doesNotMatch(vend,/id="lf"/,'no quote form for vendors');

  const hub=await (await get('/survey')).text();
  assert.match(hub,/href="\/survey\/co">Colorado/); assert.match(hub,/href="\/survey\/us">United States/);
  const co=await (await get('/survey/co')).text();
  assert.match(co,/<h1>Land surveying in Colorado<\/h1>/);
  assert.match(co,/township and range/); assert.match(co,/Adverse possession generally takes \d+ years in Colorado/);
  assert.match(co,/href="\/survey\/co\/denver-fence-survey-co"/);

  const sm=await (await get('/sitemap.xml')).text();
  for(const u of ['/','/survey','/survey/co','/survey/us','/survey/co/denver-fence-survey-co','/survey/us/gnss-vendors-us'])assert.ok(sm.includes(`<loc>${SITE}${u}</loc>`),u);
  const robots=await (await get('/robots.txt')).text();
  assert.match(robots,/User-agent: GPTBot\nAllow: \//); assert.match(robots,/User-agent: ClaudeBot/); assert.match(robots,/Sitemap: https:\/\/www.surveyorscout.com\/sitemap.xml/);
  const llms=await (await get('/llms.txt')).text();
  assert.match(llms,/^# Surveyor Scout/); assert.match(llms,/\[Fence survey in Denver, CO\]\(https:\/\/www.surveyorscout.com\/survey\/co\/denver-fence-survey-co\)/);
});

test('preview deployments are never indexed', async()=>{
  const {get}=setup();
  const r=await get('/robots.txt','https://surveyor-scout-git-main.vercel.app');
  assert.equal(await r.text(),'User-agent: *\nDisallow: /\n');
  assert.equal((await get('/survey','https://x.vercel.app')).headers.get('x-robots-tag'),'noindex');
});

test('the master switch empties the public site', async()=>{
  const {admin,get}=setup();
  const a=(await admin('/api/lnd','POST',{kind:'lp',slug:'fence-survey-denver-co',data:page()})).item;
  await admin(`/api/lnd/${a.id}`,'PATCH',{status:'published'});
  await admin('/api/lnd/switch','POST',{on:false});
  assert.equal((await get('/survey/co/fence-survey-denver-co')).status,404);
  assert.doesNotMatch(await (await get('/sitemap.xml')).text(),/fence-survey/);
});

test('middleware.js only claims the new paths and points at the backend', ()=>{
  const src=readFileSync(new URL('../middleware.js',import.meta.url),'utf8');
  assert.match(src,/runtime: 'nodejs'/);
  for(const path of ['/survey','/survey/:path*','/surveyor/:slug','/surveyors','/jobs/:slug','/welcome/:path*','/jobs.xml','/sitemap.xml','/robots.txt','/llms.txt','/api/:path*']) assert.ok(src.includes(`'${path}'`), path);
  assert.doesNotMatch(src, /'\/jobs\/:path\*'/);
  assert.match(src,/h7eggk0pal4mop14xi4q\.c\.websim\.com/);
});
