// Marketplace RSS: published feeds, the reader, OPML, account watchlists and feed health.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import server,{schema} from '../server.js';

const EXT='https://news.example.com/feed.xml';
const extXml=`<?xml version="1.0"?><rss version="2.0"><channel><title>Example &amp; Co news</title><link>https://news.example.com/</link>
<item><title>Story one</title><link>https://news.example.com/1</link><pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate><description>First</description></item>
<item><title>Story two</title><link>https://news.example.com/2</link><pubDate>Tue, 02 Dec 2026 10:00:00 GMT</pubDate><description>Second</description></item>
</channel></rss>`;
let fetched=[];
globalThis.fetch=async(url)=>{
  fetched.push(String(url));
  if(String(url)===EXT)return new Response(extXml,{status:200});
  if(String(url).startsWith('https://broken.example.com'))return new Response('<html>nope</html>',{status:200});
  return new Response('<rss><channel><title>x</title></channel></rss>',{status:200});
};

function harness(){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const query=(sql,args=[])=>({bind:(...a)=>query(sql,a),async all(){return {results:db.prepare(sql).all(...args)};},
    async first(){return db.prepare(sql).get(...args)||null;},async run(){return {meta:{changes:db.prepare(sql).run(...args).changes}};}});
  const env={DB:{prepare:sql=>query(sql),async batch(st){const r=[];for(const s of st)r.push(await s.run());return r;}}};
  async function request(path,method='GET',body,user){
    const headers={'Content-Type':'application/json'};
    if(user){headers['x-websim-user-id']=user;headers['x-websim-username']=user;}
    if(user==='admin')headers['x-websim-user-role']='admin';
    const r=await server.fetch(new Request('https://site.test'+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
    const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
    return {status:r.status,type:r.headers.get('content-type'),body:data};
  }
  const t=new Date().toISOString(),old=new Date(Date.now()-40*864e5).toISOString();
  const add=(id,cat,title,price,first,last=t)=>db.prepare('INSERT INTO market_items(id,category,feed,title,data,first_seen,last_seen) VALUES (?,?,?,?,?,?,?)')
    .run(id,cat,cat+' 1',title,JSON.stringify({title,link:`https://www.ebay.com/itm/${id.slice(5)}`,image:'https://i.ebayimg.com/x.jpg',price,condition:'Used',shipping:'Free'}),first,last);
  add('ebay-111111111','Survey Grade GPS','Trimble R10 <GNSS> & base','8500.00 USD','2026-12-10T00:00:00.000Z');
  add('ebay-222222222','Total Station Deals','Leica TS16','12000.00 USD','2026-12-12T00:00:00.000Z');
  add('ebay-333333333','Survey Grade GPS','Ended listing','10.00 USD','2026-11-01T00:00:00.000Z',old);
  const far=new Date(Date.now()+30*864e5).toISOString();
  const lst=(id,status,vis,title)=>db.prepare('INSERT INTO listings(id,seller_id,seller_username,status,visibility,category,title,price,data,created_at,updated_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(id,'sel','sel',status,vis,'Survey Grade GPS',title,500,JSON.stringify({currency:'USD',photos:['https://cdn.test/p.jpg'],description:'Works great',ships:true}),'2026-12-15T00:00:00.000Z',t,far);
  lst('lst-aaa','active','public','Member rover');
  lst('lst-bbb','draft','public','Draft rover');
  lst('lst-ccc','active','followers','Followers only rover');
  lst('lst-ddd','sold','public','Sold rover');
  return {db,request};
}

test('master and category feeds are valid RSS, escaped, scoped and free of hidden listings',async()=>{
  const {request}=harness();
  const master=await request('/api/feeds/marketplace.xml');
  assert.equal(master.status,200);assert.match(master.type,/rss\+xml/);
  const x=master.body;
  assert.match(x,/^<\?xml/);assert.match(x,/<atom:link href="https:\/\/www\.surveyorscout\.com\/api\/feeds\/marketplace\.xml"/);
  assert.match(x,/Trimble R10 &lt;GNSS&gt; &amp; base/);
  assert.match(x,/Leica TS16/);assert.match(x,/Member rover/);
  assert.doesNotMatch(x,/Ended listing/,'items gone from their source for 14+ days are left out');
  for(const hidden of ['Draft rover','Followers only rover','Sold rover'])assert.doesNotMatch(x,new RegExp(hidden));
  assert.match(x,/<guid isPermaLink="false">ebay-111111111<\/guid>/);
  assert.match(x,/<link>https:\/\/www\.surveyorscout\.com\/api\/market\/item\/ebay-111111111-[^<]*\/share\?utm_source=rss&amp;utm_medium=feed<\/link>/);
  assert.ok(x.indexOf('Member rover')<x.indexOf('Leica TS16')&&x.indexOf('Leica TS16')<x.indexOf('Trimble'),'newest first');
  assert.equal((x.match(/<item>/g)||[]).length,3);

  const gps=await request('/api/feeds/marketplace/survey-grade-gps.xml');
  assert.equal(gps.status,200);assert.match(gps.body,/Trimble/);assert.match(gps.body,/Member rover/);assert.doesNotMatch(gps.body,/Leica/);
  const mem=await request('/api/feeds/marketplace/member-listings.xml');
  assert.match(mem.body,/Member rover/);assert.doesNotMatch(mem.body,/Trimble|Leica/);
  assert.equal((await request('/api/feeds/marketplace/nope.xml')).status,404);
  const cats=await request('/api/market?category=Survey%20Grade%20GPS');
  assert.ok(cats.body.categories.some(c=>c.slug==='computers-tablets'),'category slugs come with the category list');
});

test('public OPML lists every site feed; source addresses are admin only',async()=>{
  const {request}=harness();
  const o=await request('/api/feeds/marketplace.opml');
  assert.equal(o.status,200);assert.match(o.type,/opml/);
  assert.match(o.body,/xmlUrl="https:\/\/www\.surveyorscout\.com\/api\/feeds\/marketplace\.xml"/);
  assert.match(o.body,/xmlUrl="https:\/\/www\.surveyorscout\.com\/api\/feeds\/marketplace\/computers-tablets\.xml"/);
  assert.doesNotMatch(o.body,/rssground/);
  assert.equal((await request('/api/feeds/marketplace.opml?source=1','GET',undefined,'bob')).status,403);
  const src=await request('/api/feeds/marketplace.opml?source=1','GET',undefined,'admin');
  assert.match(src.body,/rssground\.com/);
});

test('reader: follow site and outside feeds, unread counts, mark read, limits and blocked addresses',async()=>{
  const {request,db}=harness();
  assert.equal((await request('/api/reader')).status,401);
  assert.equal((await request('/api/reader/follow','POST',{feed:'ss:cat:survey-grade-gps'},'bob')).status,201);
  assert.equal((await request('/api/reader/follow','POST',{feed:'ss:nope'},'bob')).status,404);
  // Our own address pasted in maps to the built-in feed.
  const own=await request('/api/reader/follow','POST',{url:'https://anywhere.test/api/feeds/marketplace.xml'},'bob');
  assert.equal(own.body.feedId,'ss:master');
  for(const bad of ['http://localhost/feed','http://10.0.0.5/rss','http://192.168.1.1/rss','file:///etc/passwd','http://[::1]/x','ftp://x.com/f'])
    assert.equal((await request('/api/reader/follow','POST',{url:bad},'bob')).status,400,bad);
  assert.equal((await request('/api/reader/follow','POST',{url:'https://broken.example.com/x'},'bob')).status,422);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM reader_feeds').get().n,0,'unreadable feeds are not kept');
  const ext=await request('/api/reader/follow','POST',{url:EXT},'bob');
  assert.equal(ext.status,201);assert.equal(ext.body.title,'Example & Co news');
  const home=await request('/api/reader','GET',undefined,'bob');
  assert.equal(home.body.feeds.length,3);
  assert.equal(home.body.feeds.find(f=>f.id==='ss:cat:survey-grade-gps').unread,2);
  assert.equal(home.body.feeds.find(f=>f.title==='Example & Co news').unread,2);
  const items=await request('/api/reader/items','GET',undefined,'bob');
  assert.ok(items.body.items.some(i=>i.title==='Story two'&&!i.own));
  const site=items.body.items.find(i=>i.title.startsWith('Trimble'));
  assert.equal(site.own,true);assert.match(site.link,/^\/item\/ebay-111111111-/);assert.ok(site.slug);
  await request('/api/reader/read','POST',{},'bob');
  const after=await request('/api/reader','GET',undefined,'bob');
  assert.ok(after.body.feeds.every(f=>f.unread===0));
  assert.equal((await request('/api/reader/follow','POST',{feed:'ss:master'},'bob')).body.already,true);
  await request('/api/reader/unfollow','POST',{feed:'ss:master'},'bob');
  assert.equal((await request('/api/reader','GET',undefined,'bob')).body.feeds.length,2);
  // Limit of 50.
  const ins=db.prepare("INSERT INTO feed_follows(user_id,feed_id,created_at) VALUES ('full',?,'x')");
  for(let i=0;i<50;i++)ins.run('rf-'+i);
  assert.equal((await request('/api/reader/follow','POST',{feed:'ss:master'},'full')).status,409);
});

test('OPML export then import round-trips without duplicates',async()=>{
  const {request}=harness();
  await request('/api/reader/follow','POST',{feed:'ss:cat:total-station-deals'},'bob');
  await request('/api/reader/follow','POST',{url:EXT},'bob');
  const opml=await request('/api/reader/opml','GET',undefined,'bob');
  assert.equal(opml.status,200);assert.match(opml.body,/<outline text="Following"/);
  assert.match(opml.body,new RegExp(`xmlUrl="${EXT.replace(/\./g,'\\.')}"`));
  // Re-importing into the same account adds nothing new from the Following folder.
  const again=await request('/api/reader/import','POST',{opml:opml.body},'bob');
  assert.equal(again.status,200);
  const total=(await request('/api/reader','GET',undefined,'bob')).body.feeds.length;
  // Into a fresh account: every site feed plus the outside one.
  const fresh=await request('/api/reader/import','POST',{opml:opml.body},'carol');
  assert.equal(fresh.body.invalid,0);
  const carol=(await request('/api/reader','GET',undefined,'carol')).body.feeds;
  assert.ok(carol.some(f=>f.url===EXT));
  assert.equal(new Set(carol.map(f=>f.id)).size,carol.length,'no duplicate follows');
  assert.equal(total,new Set((await request('/api/reader','GET',undefined,'bob')).body.feeds.map(f=>f.id)).size);
  const bad=await request('/api/reader/import','POST',{opml:'<opml><body><outline xmlUrl="http://localhost/x"/><outline xmlUrl="https://ok.example.org/rss"/></body></opml>'},'dave');
  assert.equal(bad.body.invalid,1);assert.equal(bad.body.added,1);
});

test('account watchlist: add, merge without duplicates, remove, sign-in required',async()=>{
  const {request}=harness();
  assert.equal((await request('/api/me/watchlist')).status,401);
  const it=(slug,title)=>({id:slug,slug,title,link:'https://www.ebay.com/itm/1',image:'https://i.ebayimg.com/a.jpg',price:'10.00 USD',feed:'x'});
  assert.equal((await request('/api/me/watchlist','PUT',{item:it('ebay-1-a','A')},'bob')).status,200);
  assert.equal((await request('/api/me/watchlist','PUT',{item:{slug:'../x'}},'bob')).status,400);
  const merged=await request('/api/me/watchlist/merge','POST',{items:[it('ebay-1-a','A again'),it('ebay-2-b','B'),{slug:'<bad>'}]},'bob');
  assert.deepEqual(merged.body.items.map(i=>i.slug).sort(),['ebay-1-a','ebay-2-b']);
  assert.equal(merged.body.items.find(i=>i.slug==='ebay-1-a').title,'A','merge keeps the existing entry');
  await request('/api/me/watchlist/remove','POST',{slug:'ebay-1-a'},'bob');
  assert.deepEqual((await request('/api/me/watchlist','GET',undefined,'bob')).body.items.map(i=>i.slug),['ebay-2-b']);
  assert.equal((await request('/api/me/watchlist','GET',undefined,'carol')).body.items.length,0);
});

test('feed health is admin only, and the scheduled pass refreshes a bounded number of stale sources',async()=>{
  const {request,db}=harness();
  assert.equal((await request('/api/admin/feeds','GET',undefined,'bob')).status,403);
  const h=await request('/api/admin/feeds','GET',undefined,'admin');
  assert.ok(h.body.sources.length>60);assert.ok(h.body.published.some(p=>p.id==='ss:master'));
  fetched=[];
  const run=await request('/api/maintenance/run','POST',{},'admin');
  assert.equal(run.status,200);assert.equal(run.body.feeds.market,6);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM market_feed_status').get().n,6);
  const r=await request('/api/admin/feeds/mf1/refresh','POST',{},'admin');
  assert.equal(r.status,200);assert.ok(r.body.lastTry);
});

test('canonical host is trusted, valid empty member categories stay available, and separate job/mentor feeds are not mixed into master',async()=>{
const {request,db}=harness();
const health=await request('/api/admin/feeds','GET',undefined,'admin');
assert.ok(health.body.sources.every(x=>typeof x.stale==='boolean'));
assert.ok(health.body.published.every(x=>x.url.startsWith('https://www.surveyorscout.com/')));
const t=new Date().toISOString();
const l=db.prepare('INSERT INTO market_items(id,category,feed,title,data,first_seen,last_seen) VALUES (?,?,?,?,?,?,?)');
for(const [id,cat,title] of [['ebay-444444444','Total Station Deals','Portable USB Power Bank'],['ebay-555555555','Surveying Jobs','Surveying job announcement'],['ebay-666666666','Land Mentor','Training announcement']]){
l.run(id,cat,cat,title,JSON.stringify({title,link:'https://www.ebay.com/itm/'+id.slice(5)}),t,t);
}
const master=await request('/api/feeds/marketplace.xml');
assert.doesNotMatch(master.body,/backend|site\.test|Portable USB Power Bank|Surveying job announcement|Training announcement/);
assert.match(master.body,/https:\/\/www\.surveyorscout\.com/);
const levels=await request('/api/feeds/marketplace/levels-lasers.xml');
assert.equal(levels.status,200);assert.doesNotMatch(levels.body,/<item>/);
assert.equal((await request('/api/feeds/marketplace/levels-and-lasers.xml')).status,200);
const levelsApi=await request('/api/market?category=Levels%20%26%20Lasers');
assert.equal(levelsApi.status,200);assert.ok(levelsApi.body.categories.some(c=>c.slug==='levels-lasers'));
const jobs=await request('/api/feeds/marketplace/surveying-jobs.xml');
assert.match(jobs.body,/Surveying job announcement/);
});
test('category memberships survive an overlapping provider id; fresh empty snapshot suppresses older cached item',async()=>{
const {request,db}=harness();
const h=(await request('/api/admin/feeds','GET',undefined,'admin')).body;
const collectors=h.sources.find(x=>x.category==='Data Collectors'),gps=h.sources.find(x=>x.category==='Survey Grade GPS');
const t=new Date().toISOString(),old=new Date(Date.now()-40*864e5).toISOString();
const write=db.prepare('INSERT INTO kv_cache(key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at');
const item={title:'Trimble R10 GNSS and TSC7 Data Collector',link:'https://www.ebay.com/itm/888888888?campid=123',published:'2026-12-05T00:00:00.000Z',price:'',condition:'Used'};
const other={title:'Power bank',link:'https://www.ebay.com/itm/899999999'};
write.run('market_feed:'+collectors.id,JSON.stringify({url:collectors.url,items:[item,{...item,link:item.link+'&mkcid=2'},other]}),t);
write.run('market_feed:'+gps.id,JSON.stringify({url:gps.url,items:[item]}),t);
const dc=(await request('/api/feeds/marketplace/data-collectors.xml')).body;
assert.equal((dc.match(/<guid isPermaLink="false">ebay-888888888<\/guid>/g)||[]).length,1);
assert.doesNotMatch(dc,/Power bank/);
assert.match(dc,/<pubDate>Sat, 05 Dec 2026/);
assert.match((await request('/api/feeds/marketplace/survey-grade-gps.xml')).body,/ebay-888888888/);
const master=(await request('/api/feeds/marketplace.xml')).body;
assert.equal((master.match(/<guid isPermaLink="false">ebay-888888888<\/guid>/g)||[]).length,1);
write.run('market_feed:'+collectors.id,JSON.stringify({url:collectors.url,items:[]}),t);
assert.doesNotMatch((await request('/api/feeds/marketplace/data-collectors.xml')).body,/ebay-888888888/);
write.run('market_feed:'+collectors.id,JSON.stringify({url:collectors.url,items:[item]}),old);
assert.doesNotMatch((await request('/api/feeds/marketplace/data-collectors.xml')).body,/ebay-888888888/);
});

test('member expiry, private/draft/sold and inactive partner records cannot leak into RSS; share keeps alias, canonical human path and tracking',async()=>{
const {request,db}=harness();
await request('/api/feeds/marketplace.xml');
const t=new Date().toISOString(),future=new Date(Date.now()+864e5).toISOString(),past=new Date(Date.now()-864e5).toISOString();
const ins=db.prepare('INSERT INTO listings(id,seller_id,seller_username,status,visibility,category,title,price,data,created_at,updated_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
ins.run('lst-0123456789ab','sel','sel','active','public','Survey Grade GPS','Expired member equipment',99,'{}',t,t,past);
ins.run('lst-0123456789ac','sel','sel','active','public','Survey Grade GPS','Unapproved paid vendor equipment',99,JSON.stringify({vendor:{orgId:'not-active'},sponsored:true}),t,t,future);
const m=await request('/api/feeds/marketplace/member-listings.xml');
assert.match(m.body,/Member rover/);
assert.doesNotMatch(m.body,/Expired member|Unapproved paid vendor|Draft rover|Followers only rover|Sold rover/);
assert.equal((await request('/api/market/item/lst-0123456789ab-expired/share')).status,404);
assert.equal((await request('/api/market/item/lst-0123456789ac-unapproved/share')).status,404);
const alias=await request('/api/market/item/ebay-111111111-trimble/share?utm_source=rss&utm_medium=feed');
assert.equal(alias.status,200);
assert.match(alias.body,/<link rel="canonical" href="https:\/\/www\.surveyorscout\.com\/item\/ebay-111111111-/);
assert.match(alias.body,/utm_source=rss&amp;utm_medium=feed/);
assert.doesNotMatch(alias.body,/site\.test|websim\.com/);
});

test('Scout Market campaign is the fresh-install default while an explicit configured campaign wins',async()=>{
  const { request }=harness();
  let r=await request('/api/admin/market','GET',undefined,'admin');
  assert.equal(r.status,200);assert.equal(r.body.campaignId,'5339290147');
  assert.equal(new URL(r.body.sample).searchParams.get('campid'),'5339290147');
  // Existing owner-selected settings remain authoritative.
  r=await request('/api/admin/market','PUT',{campaignId:'1234567890',customId:'qa'},'admin');
  assert.equal(r.status,200);assert.equal(new URL(r.body.sample).searchParams.get('campid'),'1234567890');
  assert.equal(new URL(r.body.sample).searchParams.get('customid'),'qa');
});
