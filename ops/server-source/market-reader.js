const FEED_FRESH_DAYS=14;
const READER_MAX=50;
const READER_TTL_MS=3600*1000;
const WATCH_MAX=200;
function marketCatSlug(name){if(name==='Levels & Lasers')return 'levels-lasers';return slugify(name).replace(/-+/g,'-').replace(/^-|-$/g,'');}
function siteFeeds(){
return[
{id:'ss:master',slug:null,title:'Surveyor Scout Marketplace',category:null,path:'/api/feeds/marketplace.xml'},
{id:'ss:members',slug:'member-listings',title:'Surveyor Scout · Member listings',category:null,members:true,path:'/api/feeds/marketplace/member-listings.xml'},
...marketCategories().map(c=>({id:`ss:cat:${c.slug}`,slug:c.slug,title:`Surveyor Scout · ${c.name}`,category:c.name,path:`/api/feeds/marketplace/${c.slug}.xml`})),
];
}
const siteFeedById=id=>siteFeeds().find(f=>f.id===id)||null;
function siteFeedForPath(pathname){
const p=String(pathname||'').replace(/\/+$/,'');
return siteFeeds().find(f=>f.path===p)||null;
}
const feedText=(s,max=2000)=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g,'').slice(0,max);
const feedX=(s,max)=>xmlEsc(feedText(s,max));
const appBase=marketPublicOrigin;
const feedItemLink=(origin,slug)=>`${origin}/api/market/item/${encodeURIComponent(slug)}/share?utm_source=rss&utm_medium=feed`;
function feedMoney(p){
const m=String(p||'').match(/^([\d.,]+)\s*([A-Z]{3})$/);
if(!m)return String(p||'');
try{return Number(m[1].replace(/,/g,'')).toLocaleString('en-US',{style:'currency',currency:m[2]});}catch{return String(p);}
}
async function siteFeedItems(feed,origin,limit=50){
const since=new Date(Date.now()-FEED_FRESH_DAYS*864e5).toISOString();
const out=[];
if(!feed.members){
// The global market_items table stores only one category per provider item.
// Use the latest verified per-source snapshots to preserve category membership
// when another source also lists the same item (including Data Collectors).
const wanted=MARKET_FEEDS.filter(f=>feed.category?f.category===feed.category:!MARKET_SEPARATE_FEEDS.has(f.category));
const keys=new Map(wanted.map(f=>['market_feed:'+f.id,f]));
const cached=await all("SELECT key,value,updated_at FROM kv_cache WHERE key LIKE 'market_feed:%'");
const seenSnapshots=new Set(),byId=new Map();
const add=(d,category,source,observed,firstSeen=observed)=>{
if(!marketHttpLink(d.link)||!d.title||!marketRelevant(category,d))return;
const guid=marketItemId(d.link);
const old=byId.get(guid);
if(old&&old.observed>=observed)return;
const sourceTime=Date.parse(d.published||'');
const published=Number.isFinite(sourceTime)&&sourceTime<=Date.now()?new Date(sourceTime).toISOString():firstSeen;
byId.set(guid,{guid,slug:marketSlug(guid,d.title),title:d.title,link:feedItemLink(origin,marketSlug(guid,d.title)),image:/^https:\/\//.test(d.image||'')?d.image:'',price:d.price||'',
condition:d.condition||'',shipping:d.shipping||'',listingType:d.listingType||'',excerpt:d.excerpt||'',category,source,published,observed});
};
for(const c of cached){
const source=keys.get(c.key),snapshot=parse(c.value,null);
if(!source||snapshot?.url!==source.url||!Array.isArray(snapshot.items))continue;
seenSnapshots.add(source.name);
if(!(Date.parse(c.updated_at)>Date.parse(since)))continue;
for(const item of snapshot.items.slice(0,40))add(item,source.category,source.name,c.updated_at);
}
// Read only recent legacy rows for sources without a valid current snapshot;
// a verified empty snapshot suppresses outdated rows rather than re-publishing.
const rows=feed.category
?await all('SELECT id,category,feed,title,data,first_seen,last_seen FROM market_items WHERE category=? AND last_seen>? ORDER BY last_seen DESC,id LIMIT ?',feed.category,since,Math.min(2000,limit*20))
:await all('SELECT id,category,feed,title,data,first_seen,last_seen FROM market_items WHERE last_seen>? ORDER BY last_seen DESC,id LIMIT ?',since,Math.min(2000,limit*20));
for(const r of rows){
if(seenSnapshots.has(r.feed)||(!feed.category&&MARKET_SEPARATE_FEEDS.has(r.category)))continue;
const d=parse(r.data);
add({...d,title:r.title||d.title},r.category,r.feed||'',r.last_seen,r.first_seen);
}
out.push(...byId.values());
}
if(!feed.category||LISTING_CATEGORIES.includes(feed.category)){
await ensureStudioTables();
const rows=await all(`SELECT*FROM listings WHERE status='active' AND visibility='public' AND expires_at>? ${feed.category?'AND category = ?':''} AND(${vendorOrgSql} IS NULL OR ${vendorOrgSql} IN(SELECT id FROM partner_orgs WHERE status='active'))ORDER BY created_at DESC LIMIT ?`,
...(feed.category?[now(),feed.category,limit]:[now(),limit]));
for(const r of rows){
const d=parse(r.data);
const slug=marketSlug(r.id,r.title);
const photo=(d.photos||[]).find(x=>/^https:\/\//.test(String(x)))||'';
out.push({guid:r.id,slug,title:r.title||'Untitled',link:feedItemLink(origin,slug),image:photo,price:priceText(r.price,d.currency),
condition:d.condition||'',shipping:d.ships?'Ships':d.pickup?'Local pickup':'',listingType:'',excerpt:String(d.description||'').slice(0,300),
category:r.category||'',source:'Member',member:true,location:d.city?`${d.city}, ${d.state}`:'',published:d.publishedAt||r.created_at});
}
}
out.sort((a,b)=>String(b.published).localeCompare(String(a.published)));
return out.slice(0,limit);
}
const rfc822=iso=>{const d=new Date(iso);return(isNaN(d)?new Date():d).toUTCString();};
function rssXml({title,description,selfUrl,siteUrl,items}){
const body=items.map(it=>{
const facts=[feedMoney(it.price),it.condition,it.shipping==='Free'?'Free shipping':it.shipping,it.location].filter(Boolean).join(' · ');
const html=`${it.image?`<p><img src="${xmlEsc(it.image)}" alt="" style="max-width:100%"></p>`:''}${facts?`<p><strong>${xmlEsc(facts)}</strong></p>`:''}`
+`${it.excerpt?`<p>${xmlEsc(feedText(it.excerpt,600))}</p>`:''}<p><a href="${xmlEsc(it.link)}">View on Surveyor Scout</a></p>`;
return`    <item>
      <title>${feedX(it.title,300)}</title>
      <link>${feedX(it.link)}</link>
      <guid isPermaLink="false">${feedX(it.guid,200)}</guid>
      <pubDate>${rfc822(it.published)}</pubDate>
      ${it.category?`<category>${feedX(it.category,100)}</category>`:''}
      <description>${xmlEsc(feedText(html,4000))}</description>${it.image?`\n      <media:content url="${feedX(it.image)}" medium="image"/>`:''}
    </item>`;
}).join('\n');
return`<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${feedX(title,200)}</title>
    <link>${feedX(siteUrl)}</link>
    <description>${feedX(description,500)}</description>
    <language>en-us</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <ttl>60</ttl>
    <atom:link href="${feedX(selfUrl)}" rel="self" type="application/rss+xml"/>
${body}
  </channel>
</rss>
`;
}
async function publicFeed(url,slug){
const feed=slug===null?siteFeeds()[0]:siteFeeds().find(f=>f.slug===(slug==='levels-and-lasers'?'levels-lasers':slug));
if(!feed)return fail('Unknown feed',404);
const base=appBase(url);
const items=await siteFeedItems(feed,base,feed.id==='ss:master'?100:50);
const siteUrl=feed.category?`${base}/?mode=marketplace&category=${encodeURIComponent(feed.category)}`:`${base}/?mode=marketplace`;
const description=feed.members?'Equipment for sale by Surveyor Scout members.'
:feed.category?`${feed.category} on the Surveyor Scout marketplace.`:'New surveying equipment, tools and deals across every Surveyor Scout marketplace category.';
return new Response(rssXml({title:feed.title,description,selfUrl:`${base}${feed.path}`,siteUrl,items}),
{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'public, max-age=900','Access-Control-Allow-Origin':'*'}});
}
function opmlXml(title,groups){
const outline=f=>`      <outline type="rss" text="${feedX(f.title,200)}" title="${feedX(f.title,200)}" xmlUrl="${feedX(f.xmlUrl)}"${f.htmlUrl?` htmlUrl="${feedX(f.htmlUrl)}"`:''}/>`;
return`<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>${feedX(title,200)}</title>
    <dateCreated>${new Date().toUTCString()}</dateCreated>
  </head>
  <body>
${groups.filter(g=>g.feeds.length).map(g=>`    <outline text="${feedX(g.title,200)}" title="${feedX(g.title,200)}">\n${g.feeds.map(outline).join('\n')}\n    </outline>`).join('\n')}
  </body>
</opml>
`;
}
const opmlResponse=(xml,filename)=>new Response(xml,{headers:{'Content-Type':'text/x-opml; charset=utf-8','Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'no-store'}});
const siteOpmlGroup=url=>({title:'Surveyor Scout',feeds:siteFeeds().map(f=>({title:f.title,xmlUrl:`${appBase(url)}${f.path}`}))});
async function publicOpml(me,url){
if(url.searchParams.get('source')==='1'){
if(!me.isAdmin)return NA();
const groups=marketCategories().map(c=>({title:c.name,feeds:MARKET_FEEDS.filter(f=>f.category===c.name).map(f=>({title:f.name,xmlUrl:f.url}))}));
return opmlResponse(opmlXml('Surveyor Scout marketplace sources',groups),'surveyor-scout-sources.opml');
}
return new Response(opmlXml('Surveyor Scout Marketplace',[siteOpmlGroup(url)]),
{headers:{'Content-Type':'text/x-opml; charset=utf-8','Cache-Control':'public, max-age=3600','Access-Control-Allow-Origin':'*'}});
}
function checkFeedUrl(raw){
let u;
try{u=new URL(String(raw||'').trim());}catch{return null;}
if(!/^https?:$/.test(u.protocol)||u.username||u.password||!u.hostname.includes('.'))return null;
if(PRIVATE_HOST.test(u.hostname)||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)&&/^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(u.hostname))return null;
u.hash='';
return u.href.length<=1000?u.href:null;
}
function ownFeedFor(href){
try{const u=new URL(href);return/\/api\/feeds\/marketplace/.test(u.pathname)?siteFeedForPath(u.pathname):null;}catch{return null;}
}
async function fetchReaderFeed(row){
const t=now();
try{
const ctl=new AbortController();
const timer=setTimeout(()=>ctl.abort(),10000);
const r=await fetch(row.url,{signal:ctl.signal,redirect:'follow',headers:{'User-Agent':'Mozilla/5.0 (compatible; SurveyorScoutFeedReader/1.0)',Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'}});
clearTimeout(timer);
if(!r.ok)throw new Error(`HTTP ${r.status}`);
const xml=(await r.text()).slice(0,1500000);
if(!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml))throw new Error('Not an RSS or Atom feed');
const head=xml.split(/<item[\s>]|<entry[\s>]/i)[0];
const title=decodeXml(xmlTag(head,['title'])).slice(0,200)||row.title||new URL(row.url).hostname;
const alt=head.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)||head.match(/<link[^>]*href=["'](https?:[^"']+)["'][^>]*\/?>/i);
const site=(decodeXml(xmlTag(head,['link']))||(alt?decodeXml(alt[1]):'')).trim();
const items=parseMarketFeed(xml);
const stmts=items.map(it=>q(`INSERT INTO reader_items(feed_id,guid,title,link,image,summary,published,seen_at)VALUES(?,?,?,?,?,?,?,?)ON CONFLICT(feed_id,guid)DO UPDATE SET title=excluded.title,link=excluded.link,image=excluded.image,summary=excluded.summary,published=excluded.published`,
row.id,marketItemId(it.link),it.title,it.link,it.image,(it.excerpt||[feedMoney(it.price),it.condition].filter(Boolean).join(' · ')).slice(0,400),
isNaN(Date.parse(it.published))?null:new Date(it.published).toISOString(),t));
stmts.push(q(`DELETE FROM reader_items WHERE feed_id=? AND seen_at<? AND guid NOT IN(SELECT guid FROM reader_items WHERE feed_id=? ORDER BY seen_at DESC LIMIT 60)`,
row.id,new Date(Date.now()-30*864e5).toISOString(),row.id));
stmts.push(q('UPDATE reader_feeds SET title=?,site_url=?,last_try=?,last_ok=?,last_error=NULL,items=? WHERE id=?',
title,/^https?:\/\//.test(site)?site.slice(0,500):null,t,t,items.length,row.id));
await ENV.DB.batch(stmts);
return{ok:true,items:items.length,title};
}catch(e){
const error=String(e?.name==='AbortError'?'Timed out':e?.message||e).slice(0,200);
await run('UPDATE reader_feeds SET last_try=?,last_error=? WHERE id=?',t,error,row.id).catch(()=>{});
return{ok:false,error};
}
}
const readerFeedOut=(f,follow,unread)=>({id:f.id,title:f.title,url:f.url,siteUrl:f.siteUrl||null,own:!!f.own,
lastOk:f.lastOk||null,lastError:f.lastError||null,followedAt:follow?.created_at||null,unread});
async function myFollows(me){
return all('SELECT feed_id,created_at,last_read_at FROM feed_follows WHERE user_id=? ORDER BY created_at',me.id);
}
async function readerFeedRows(follows,origin){
const ext=follows.filter(f=>!f.feed_id.startsWith('ss:')).map(f=>f.feed_id);
const rows=ext.length?await all(`SELECT*FROM reader_feeds WHERE id IN(${ext.map(()=>'?').join(',')})`,...ext):[];
const byId=new Map(rows.map(r=>[r.id,r]));
return follows.map(fl=>{
if(fl.feed_id.startsWith('ss:')){
const s=siteFeedById(fl.feed_id);
return s&&{follow:fl,own:true,feed:s,info:{id:s.id,title:s.title,url:`${origin}${s.path}`,own:true}};
}
const r=byId.get(fl.feed_id);
return r&&{follow:fl,own:false,row:r,info:{id:r.id,title:r.title||r.url,url:r.url,siteUrl:r.site_url,lastOk:r.last_ok,lastError:r.last_error}};
}).filter(Boolean);
}
async function readerItemsFor(entry,origin,limit=50){
const lastRead=entry.follow.last_read_at||'';
if(entry.own){
return(await siteFeedItems(entry.feed,origin,limit)).map(it=>({...it,feedId:entry.feed.id,feedTitle:entry.feed.title,own:true,
link:`/item/${encodeURIComponent(it.slug)}`,date:it.published,isNew:String(it.published)>lastRead}));
}
const rows=await all('SELECT*FROM reader_items WHERE feed_id=? ORDER BY COALESCE(published,seen_at)DESC LIMIT ?',entry.row.id,limit);
return rows.map(r=>({guid:r.guid,title:r.title,link:r.link,image:r.image,excerpt:r.summary,feedId:entry.row.id,feedTitle:entry.info.title,
own:false,date:r.published||r.seen_at,isNew:String(r.seen_at)>lastRead}));
}
async function readerHome(me,url){
if(!me.id)return NS();
const entries=await readerFeedRows(await myFollows(me),appBase(url));
const feeds=[];
for(const e of entries){
const lastRead=e.follow.last_read_at||'';
let unread;
if(e.own)unread=(await siteFeedItems(e.feed,appBase(url),50)).filter(it=>String(it.published)>lastRead).length;
else unread=(await one('SELECT COUNT(*)AS n FROM reader_items WHERE feed_id=? AND seen_at>?',e.row.id,lastRead)).n;
feeds.push(readerFeedOut(e.info,e.follow,unread));
}
return ok({feeds,max:READER_MAX,catalog:siteFeeds().map(f=>({id:f.id,title:f.title,url:`${appBase(url)}${f.path}`,category:f.category}))});
}
async function readerItems(me,url){
if(!me.id)return NS();
const only=url.searchParams.get('feed')||'all';
let entries=await readerFeedRows(await myFollows(me),appBase(url));
if(only!=='all')entries=entries.filter(e=>e.info.id===only);
const stale=entries.filter(e=>!e.own&&!(Date.parse(e.row.last_try)>Date.now()-READER_TTL_MS)).slice(0,3);
if(stale.length){
await Promise.all(stale.map(e=>fetchReaderFeed(e.row)));
const fresh=await readerFeedRows(await myFollows(me),appBase(url));
entries=entries.map(e=>fresh.find(f=>f.info.id===e.info.id)||e);
}
const lists=await Promise.all(entries.map(e=>readerItemsFor(e,appBase(url),only==='all'?30:60)));
const items=lists.flat().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,only==='all'?120:60);
return ok({items});
}
async function readerFollow(me,body,url){
if(!me.id)return NS();
let feedId=null,created=null;
if(body.feed){
if(!siteFeedById(String(body.feed)))return fail('Unknown feed',404);
feedId=String(body.feed);
}else{
const href=checkFeedUrl(body.url);
if(!href)return fail('Enter a public http or https feed address.');
const own=ownFeedFor(href);
if(own)feedId=own.id;
else{
const existing=await one('SELECT*FROM reader_feeds WHERE url=?',href);
if(existing)feedId=existing.id;
else{
const row={id:uid('rf'),url:href,title:null};
await run('INSERT INTO reader_feeds(id,url,created_at)VALUES(?,?,?)',row.id,href,now());
const res=await fetchReaderFeed(row);
if(!res.ok){
await run('DELETE FROM reader_feeds WHERE id=?',row.id);
return fail(`We couldn't read a feed at that address (${res.error}).`,422);
}
feedId=row.id;created=res;
}
}
}
if(await one('SELECT 1 AS y FROM feed_follows WHERE user_id=? AND feed_id=?',me.id,feedId))return ok({success:true,feedId,already:true});
if((await one('SELECT COUNT(*)AS n FROM feed_follows WHERE user_id=?',me.id)).n>=READER_MAX)return fail(`You can follow up to ${READER_MAX} feeds.`,409);
await run('INSERT OR IGNORE INTO feed_follows(user_id,feed_id,created_at,last_read_at)VALUES(?,?,?,NULL)',me.id,feedId,now());
return ok({success:true,feedId,title:created?.title},201);
}
async function readerUnfollow(me,body){
if(!me.id)return NS();
await run('DELETE FROM feed_follows WHERE user_id=? AND feed_id=?',me.id,String(body.feed||''));
return ok({success:true});
}
async function readerMarkRead(me,body){
if(!me.id)return NS();
const t=now();
if(body.feed)await run('UPDATE feed_follows SET last_read_at=? WHERE user_id=? AND feed_id=?',t,me.id,String(body.feed));
else await run('UPDATE feed_follows SET last_read_at=? WHERE user_id=?',t,me.id);
return ok({success:true,readAt:t});
}
async function readerOpml(me,url){
if(!me.id)return NS();
const entries=await readerFeedRows(await myFollows(me),appBase(url));
const following={title:'Following',feeds:entries.map(e=>({title:e.info.title,xmlUrl:e.info.url,htmlUrl:e.info.siteUrl||undefined}))};
return opmlResponse(opmlXml('Surveyor Scout feeds',[siteOpmlGroup(url),following]),'surveyor-scout-feeds.opml');
}
function opmlOutlines(text){
const out=[];
const attr=(tag,name)=>{const m=tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`,'i'));return m?decodeXml(m[2]??m[3]):'';};
for(const m of String(text).matchAll(/<outline\b[^>]*>/gi)){
const xmlUrl=attr(m[0],'xmlUrl');
if(xmlUrl)out.push({url:xmlUrl,title:(attr(m[0],'title')||attr(m[0],'text')).slice(0,200)});
if(out.length>=300)break;
}
return out;
}
async function readerImport(me,body){
if(!me.id)return NS();
const text=String(body.opml||'');
if(!text||text.length>600000)return fail('Choose an OPML file under 600 KB.');
const outlines=opmlOutlines(text);
if(!outlines.length)return fail('No feeds were found in that file.');
const mine=new Set((await myFollows(me)).map(f=>f.feed_id));
let added=0,already=0,invalid=0,overLimit=0;
const t=now();
for(const o of outlines){
const href=checkFeedUrl(o.url);
if(!href){invalid++;continue;}
let feedId=ownFeedFor(href)?.id;
if(!feedId){
const existing=await one('SELECT id FROM reader_feeds WHERE url=?',href);
feedId=existing?.id;
if(!feedId){feedId=uid('rf');await run('INSERT INTO reader_feeds(id,url,title,created_at)VALUES(?,?,?,?)',feedId,href,o.title||null,t);}
}
if(mine.has(feedId)){already++;continue;}
if(mine.size>=READER_MAX){overLimit++;continue;}
await run('INSERT OR IGNORE INTO feed_follows(user_id,feed_id,created_at,last_read_at)VALUES(?,?,?,NULL)',me.id,feedId,t);
mine.add(feedId);added++;
}
return ok({success:true,added,already,invalid,overLimit,found:outlines.length});
}
function watchItemIn(it){
if(!it||typeof it!=='object')return null;
const slug=clean(it.slug,160);
if(!/^[a-z0-9-]+$/i.test(slug))return null;
const http=(v,re=/^https?:\/\//)=>(re.test(String(v||''))?clean(v,800):'');
return{id:clean(it.id,80)||slug,slug,title:clean(it.title,200)||'Untitled',link:http(it.link),image:http(it.image,/^https:\/\//),
price:clean(it.price,40),condition:clean(it.condition,60),shipping:clean(it.shipping,60),listingType:clean(it.listingType,60),
excerpt:clean(it.excerpt,300),feed:clean(it.feed,120),category:clean(it.category,120),
badge:it.badge==='Member'||it.badge==='Followers'?it.badge:undefined,watchedAt:clean(it.watchedAt,40)||now()};
}
async function watchList(me){
const rows=await all('SELECT data FROM watch_items WHERE user_id=? ORDER BY created_at DESC LIMIT ?',me.id,WATCH_MAX);
return rows.map(r=>parse(r.data,null)).filter(Boolean);
}
async function watchRoute(me,m,body,at){
if(!at('/api/me/watchlist')&&!at('/api/me/watchlist/remove')&&!at('/api/me/watchlist/merge'))return undefined;
if(!me.id)return NS();
if(at('/api/me/watchlist')&&m==='GET')return ok({items:await watchList(me)});
if(at('/api/me/watchlist')&&m==='PUT'){
const it=watchItemIn(body.item);
if(!it)return fail('Unknown item');
if((await one('SELECT COUNT(*)AS n FROM watch_items WHERE user_id=?',me.id)).n>=WATCH_MAX&&!(await one('SELECT 1 AS y FROM watch_items WHERE user_id=? AND slug=?',me.id,it.slug)))
return fail(`Your watchlist holds up to ${WATCH_MAX} items.`,409);
const fresh=!(await one('SELECT 1 AS y FROM watch_items WHERE user_id=? AND slug=?',me.id,it.slug));
await run('INSERT INTO watch_items(user_id,slug,data,created_at)VALUES(?,?,?,?)ON CONFLICT(user_id,slug)DO UPDATE SET data=excluded.data',me.id,it.slug,JSON.stringify(it),it.watchedAt);
if(fresh)await vendorCountSave(it.slug);
return ok({success:true});
}
if(at('/api/me/watchlist/remove')&&m==='POST'){
await run('DELETE FROM watch_items WHERE user_id=? AND slug=?',me.id,clean(body.slug,160));
return ok({success:true});
}
if(at('/api/me/watchlist/merge')&&m==='POST'){
const have=(await one('SELECT COUNT(*)AS n FROM watch_items WHERE user_id=?',me.id)).n;
const items=(Array.isArray(body.items)?body.items:[]).map(watchItemIn).filter(Boolean).slice(0,Math.max(0,WATCH_MAX-have));
if(items.length)await ENV.DB.batch(items.map(it=>q('INSERT OR IGNORE INTO watch_items(user_id,slug,data,created_at)VALUES(?,?,?,?)',me.id,it.slug,JSON.stringify(it),it.watchedAt)));
return ok({items:await watchList(me)});
}
return null;
}
async function marketFeedStatus(id,error,items){
const t=now();
await run(`INSERT INTO market_feed_status(feed_id,last_try,last_ok,last_error,items)VALUES(?,?,?,?,?)ON CONFLICT(feed_id)DO UPDATE SET last_try=excluded.last_try,last_ok=COALESCE(excluded.last_ok,market_feed_status.last_ok),last_error=excluded.last_error,items=CASE WHEN excluded.last_ok IS NULL THEN market_feed_status.items ELSE excluded.items END`,
id,t,error?null:t,error||null,items??0).catch(()=>{});
}
async function adminFeedHealth(me,url){
if(!me.isAdmin)return NA();
const status=new Map((await all('SELECT*FROM market_feed_status')).map(r=>[r.feed_id,r]));
const followers=new Map((await all('SELECT feed_id,COUNT(*)AS n FROM feed_follows GROUP BY feed_id')).map(r=>[r.feed_id,r.n]));
const ext=await one('SELECT COUNT(*)AS feeds,SUM(CASE WHEN last_error IS NOT NULL THEN 1 ELSE 0 END)AS failing FROM reader_feeds WHERE id IN(SELECT DISTINCT feed_id FROM feed_follows)');
const snapshots=new Map((await all("SELECT key,value,updated_at FROM kv_cache WHERE key LIKE 'market_feed:%'")).map(r=>[r.key,r]));

return ok({
sources:MARKET_FEEDS.map(f=>{
const s=status.get(f.id)||{},row=snapshots.get('market_feed:'+f.id),snapshot=parse(row?.value,null);
const items=snapshot?.url===f.url&&Array.isArray(snapshot.items)?snapshot.items:[];
const relevant=items.filter(it=>marketHttpLink(it.link)&&marketRelevant(f.category,it));
return{id:f.id,category:f.category,name:f.name,url:f.url,lastTry:s.last_try||null,lastOk:s.last_ok||null,lastError:s.last_error||null,items:s.items||0,
snapshotAt:row?.updated_at||null,stale:!(Date.parse(row?.updated_at)>Date.now()-MARKET_TTL_MS),cachedItems:items.length,relevantItems:relevant.length,uniqueRelevantItems:new Set(relevant.map(it=>marketItemId(it.link))).size};}),

published:siteFeeds().map(f=>({id:f.id,title:f.title,url:`${appBase(url)}${f.path}`,followers:followers.get(f.id)||0})),
outside:{feeds:ext?.feeds||0,failing:ext?.failing||0,follows:[...followers].filter(([k])=>!k.startsWith('ss:')).reduce((n,[,v])=>n+v,0)},
});
}
async function adminFeedRefresh(me,id){
if(!me.isAdmin)return NA();
const f=MARKET_FEEDS.find(x=>x.id===id);
if(!f)return fail('Unknown feed',404);
const items=await marketFetchFeed(f,true);
const s=await one('SELECT*FROM market_feed_status WHERE feed_id=?',id);
return ok({id,items:items.length,lastTry:s?.last_try||null,lastOk:s?.last_ok||null,lastError:s?.last_error||null});
}
async function feedsMaintenance(){
const status=new Map((await all('SELECT feed_id,last_try FROM market_feed_status')).map(r=>[r.feed_id,r.last_try||'']));
const due=MARKET_FEEDS.filter(f=>!(Date.parse(status.get(f.id))>Date.now()-MARKET_TTL_MS))
.sort((a,b)=>(status.get(a.id)||'').localeCompare(status.get(b.id)||'')).slice(0,6);
await Promise.all(due.map(f=>marketFetchFeed(f,true)));
const ext=await all(`SELECT*FROM reader_feeds WHERE id IN(SELECT DISTINCT feed_id FROM feed_follows)AND(last_try IS NULL OR last_try<?)ORDER BY COALESCE(last_try,'')LIMIT 5`,
new Date(Date.now()-READER_TTL_MS).toISOString());
await Promise.all(ext.map(fetchReaderFeed));
return{market:due.length,outside:ext.length};
}
async function feedsRoute(me,m,url,body,at,getP){
if(at('/api/feeds/marketplace.xml')&&m==='GET')return publicFeed(url,null);
if(at('/api/feeds/marketplace.opml')&&m==='GET')return publicOpml(me,url);
if(at('/api/feeds/marketplace/:file')&&m==='GET'){const f=getP().file;return/\.xml$/.test(f)?publicFeed(url,f.slice(0,-4)):fail('Not found',404);}
if(at('/api/reader')&&m==='GET')return readerHome(me,url);
if(at('/api/reader/items')&&m==='GET')return readerItems(me,url);
if(at('/api/reader/follow')&&m==='POST')return readerFollow(me,body,url);
if(at('/api/reader/unfollow')&&m==='POST')return readerUnfollow(me,body);
if(at('/api/reader/read')&&m==='POST')return readerMarkRead(me,body);
if(at('/api/reader/opml')&&m==='GET')return readerOpml(me,url);
if(at('/api/reader/import')&&m==='POST')return readerImport(me,body);
if(at('/api/admin/feeds')&&m==='GET')return adminFeedHealth(me,url);
if(at('/api/admin/feeds/:id/refresh')&&m==='POST')return adminFeedRefresh(me,getP().id);
{const r=await watchRoute(me,m,body,at);if(r!==undefined)return r;}
return undefined;
}
