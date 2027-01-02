const MARKET_FEEDS=(ab=>[["Survipod","y:5fff8c5d808ad"],["Survey Grade GPS","e:5f594b51a26ea","e:5f594b51a1a70","e:5f594b51a0e0c","e:5f594b519f4eb","e:5f594b519e6fc","e:5f594b51a3340","e:5f594b51a406b"],["3D Scanner Deals","e:5f594b51a0181","e:5f593f06703da","e:5f593f066f442","e:5f593f066e5b3","e:5f593f066d803","e:5f593f066c929"],["Total Station Deals","e:5f67e6aaf0720","e:5f58082289781","e:5f580822889d3","e:60db78d0dea1e"],["Survey Supply","L:hubs/surveysupply/videos/feed/all","L:hubs/surveysupply/photos/feed/all"],["Kubla Software","L:hubs/kubla/videos/feed/all","L:hubs/kubla/photos/feed/all"],["Safety Apparel","i:5f7f964a18371","L:hubs/safety-apparel/photos/feed/all","http://rssmix.com/u/12697408/rss.xml"],["Shipping Containers","e:6797cac6e3122"],["Gifts for Surveyors","e:63598202d83a6","e:60b80fd69dbe6","e:60b80fd69cb09","e:5f8ded8962972","e:60ac15d978ebe"],["Statewide Geosystems","L:hubs/statewide-geo/forum/topics/feed/all"],["Contour Map Generator","L:hubs/contourmapgenerator/forum/feed/all"],["Antique Survey Equipment","e:5fac4d4c080fa","e:5f5936de1b144","e:5f5936de1a495","e:5f5936de19861","e:5f5936de18ba1","e:5f5936de17df8","e:5f5936de16e13","e:5f5936de160a0"],["Surveyor Community","https://typefully.com/LandSurveyorsU/rss.xml"],["Polosoft Technologies","L:hubs/polosoft/forum/feed/all"],["Computers / Tablets","e:6127151a6ac39"],["Rare Survey Maps","e:6123e7f9ec8d9"],["Surveying Books","e:5f62a81d0e916","e:5f62a81d0d5ca","e:5f8ddd10663a7","e:60ac15d97b1af","e:60ac15d979f9b","L:hubs/docs/books/feed/all"],["Invertboot","L:hubs/invertboot/blog/feed/all","L:hubs/invertboot/videos/feed/all","L:hubs/invertboot/forum/topics/feed/all","L:hubs/invertboot/photos/feed/all"],["Surveying Jobs","http://rssmix.com/u/12744561/rss.xml"],["Surveying Articles","L:articles/feed/all"],["Land Mentor","http://rssmix.com/u/12697403/rss.xml"],["Data Collectors","e:5f692c330cda9","e:5f592e388361d","e:5f592e3882999","e:5f592e3881bd1","e:5f592e3880d17","e:5f592e387ffa0"],["Drone Survey Equipment","e:5f594d9d2b517","e:5f594d9d2a659"]].flatMap(([category,...urls])=>urls.map((u,n)=>({category,name:urls.length>1?`${category} ${n+1}`:category,url:(ab[u.slice(0,2)]||'')+(ab[u.slice(0,2)]?u.slice(2):u)}))).map((f,i)=>({id:`mf${i}`,...f})))({"e:":"https://www.rssground.com/services/ebay-rss/","y:":"https://www.rssground.com/services/youtube-rss/","i:":"https://www.rssground.com/services/instagram-rss/","L:":"https://landsurveyorsunited.com/"});
const MARKET_DEFAULT_CAMPAIGN='5339290147';
const MARKET_TTL_MS=6*3600*1000;
const MARKET_PUBLIC_ORIGIN='https://www.surveyorscout.com';
// Do not trust a client-supplied Host or forwarded-host header on public syndication.
const marketPublicOrigin=url=>/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname)?url.origin:MARKET_PUBLIC_ORIGIN;
const MARKET_SEPARATE_FEEDS=new Set(['Surveying Jobs','Land Mentor']);
const MARKET_CORE_MATCH={
'Survey Grade GPS':/\b(?:gps|gnss|rtk|rover|base station|geodetic|r10|r12i?|r8s?|r2)\b/i,
'3D Scanner Deals':/\b(?:3d scan(?:ner|ning)?|laser scan(?:ner|ning)?|lidar|terrestrial scan(?:ner|ning)?|rtc360|blk360|faro|focus3d)\b/i,
'Total Station Deals':/\b(?:total station|theodolite|robotic survey|surveying prism|ts\d{2}|ts0[367]|tcr\d+|tps\d+|s[3579] robotic|gt-?\d{3,4})\b/i,
'Data Collectors':/\b(?:data collect(?:or|ors|ion)|field controller|survey controller|field computer|tsc[2357]|fc-?\d{3,4}|cs[12]\d|ranger|allegro|survce|field genius)\b/i,
'Drone Survey Equipment':/\b(?:drone|uav|uas|phantom|mavic|matrice|rtk|photogrammetr\w*|lidar)\b/i,
};
// Strong title evidence is required for the five high-traffic equipment categories.
// The legacy source URLs are unchanged; irrelevant upstream items are simply omitted.
function marketRelevant(category,item){
const title=String(item?.title||'');
const rule=MARKET_CORE_MATCH[category];
return !rule||rule.test(title);
}
function marketHttpLink(link){try{const u=new URL(link);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password;}catch{return false;}}

let marketSettingsCache=null;
async function marketSettings(){
if(marketSettingsCache&&Date.now()-marketSettingsCache.at<30000)return marketSettingsCache.v;
const row=await one("SELECT value,updated_at FROM kv_cache WHERE key='market_settings'").catch(()=>null);
const v={campaignId:MARKET_DEFAULT_CAMPAIGN,customId:'',...parse(row?.value,{}),updatedAt:row?.updated_at||null};
marketSettingsCache={at:Date.now(),v};
return v;
}
const isEbayHost=h=>/(^|\.)ebay\.(com|ca|co\.uk|com\.au|de|fr|it|es|ie|at|ch|nl|be|pl|com\.hk|com\.sg|com\.my|ph|in)$/i.test(h);
function withCampaign(link,s){
if(!link||!s.campaignId)return link;
let u;
try{u=new URL(link);}catch{return link;}
if(!isEbayHost(u.hostname))return link;
if(!u.searchParams.has('mkcid')){u.searchParams.set('mkevt','1');u.searchParams.set('mkcid','1');u.searchParams.set('mkrid','711-53200-19255-0');u.searchParams.set('toolid','10049');}
u.searchParams.set('campid',s.campaignId);
u.searchParams.set('customid',s.customId||'');
return u.toString();
}
function parseMarketFeed(xml){
const blocks=xml.match(/<item[\s>][\s\S]*?<\/item>/gi)||xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi)||[];
return blocks.slice(0,40).map(b=>{
const atomLink=b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)||b.match(/<link[^>]*href=["']([^"']+)["']/i);
const link=(decodeXml(xmlTag(b,['link']))||(atomLink?decodeXml(atomLink[1]):'')).trim();
const rawBody=xmlTag(b,['encoded','description','summary','content']).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1');
const html=rawBody.includes('&lt;')&&!rawBody.includes('<')?rawBody.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&'):rawBody;
const text=decodeXml(rawBody);
const field=label=>(text.match(new RegExp(`${label}:\\s*([^\\n]+)`,'i'))||[])[1]?.trim()||'';
let image=(b.match(/<(?:media:thumbnail|media:content|enclosure)[^>]*url=["']([^"']+\.(?:jpe?g|png|webp|gif)[^"']*)["']/i)||html.match(/<img[^>]+src=["']([^"']+)["']/i)||[])[1]||'';
const yt=link.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
if(!image&&yt)image=`https://i.ytimg.com/vi/${yt[1]}/hqdefault.jpg`;
image=decodeXml(image).replace(/^http:/,'https:').replace(/(i\.ebayimg\.com\/.*\/s-l)\d+(\.\w+)$/,'$1500$2');
const price=field('Price');
return{
title:decodeXml(xmlTag(b,['title'])).slice(0,200),
link,
image:/^https:\/\//.test(image)?image.slice(0,600):'',
price,condition:field('Condition'),shipping:field('Shipping cost'),listingType:field('Listing type'),
published:decodeXml(xmlTag(b,['pubDate','published','updated','date'])),
excerpt:price?'':text.slice(0,220),
};
}).filter(it=>it.title&&/^https?:\/\//.test(it.link));
}
async function marketFetchFeed(feed,force){
const key=`market_feed:${feed.id}`;
const row=await one('SELECT value,updated_at FROM kv_cache WHERE key=?',key).catch(()=>null);
const cached=parse(row?.value,null);
if(!force&&cached?.url===feed.url&&Array.isArray(cached.items)&&Date.now()-Date.parse(row.updated_at)<MARKET_TTL_MS)return cached.items;
const ctl=new AbortController();
const timer=setTimeout(()=>ctl.abort(),12000);
try{
const r=await fetch(feed.url,{signal:ctl.signal,headers:{'User-Agent':'Mozilla/5.0 (compatible; SurveyorScoutFeedReader/1.0)',Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'}});
if(!r.ok)throw new Error(`HTTP ${r.status}`);
if(Number(r.headers.get('content-length'))>4_000_000)throw new Error('Oversized RSS/Atom response');
const reader=r.body?.getReader();
let xml='';
if(reader){
const decoder=new TextDecoder();let bytes=0;
while(true){
const {done,value}=await reader.read();
if(done)break;
bytes+=value.byteLength;
if(bytes>4_000_000){await reader.cancel();throw new Error('Oversized RSS/Atom response');}
xml+=decoder.decode(value,{stream:true});
}
xml+=decoder.decode();
}else xml=await r.text();
// Transport success alone is not feed success: reject HTML block pages, and
// bound processing. A structurally valid empty RSS/Atom feed is a real result.
if(xml.length>4_000_000||!/^\s*(?:<\?xml[^>]*>\s*)?(?:<rss[\s>]|<feed[\s>]|<rdf:RDF[\s>])/i.test(xml)||!/<\/(?:rss|feed|rdf:RDF)>\s*$/i.test(xml))throw new Error('Invalid or oversized RSS/Atom response');
const items=parseMarketFeed(xml);
await run(KVSQL,
key,JSON.stringify({url:feed.url,items}),now());
await marketRemember(items,feed).catch(e=>console.error('market_items:',e));
await marketFeedStatus(feed.id,null,items.length);
return items;
}catch(e){
await marketFeedStatus(feed.id,String(e?.name==='AbortError'?'Timed out':e?.message||e).slice(0,200),null);
return cached?.url===feed.url&&Array.isArray(cached.items)&&Date.now()-Date.parse(row?.updated_at)<FEED_FRESH_DAYS*864e5?cached.items:[];
}finally{clearTimeout(timer);}
}
function marketCategories(){
const seen=new Map();
for(const f of MARKET_FEEDS)seen.set(f.category,(seen.get(f.category)||0)+1);
for(const category of LISTING_CATEGORIES)if(!seen.has(category))seen.set(category,0);
return[...seen].map(([name,feeds])=>({name,feeds,slug:marketCatSlug(name)}));
}
async function marketList(url){
const categories=marketCategories();
const cat=url.searchParams.get('category')||MARKET_FEEDS.find(f=>/ebay-rss/.test(f.url)).category;
const feeds=MARKET_FEEDS.filter(f=>f.category===cat);
if(!categories.some(c=>c.name===cat))return fail('Unknown category',404);
const[s,lists]=await Promise.all([marketSettings(),Promise.all(feeds.map(f=>marketFetchFeed(f)))]);
const seen=new Set();
const items=[];
lists.forEach((list,i)=>list.forEach(it=>{
const id=marketItemId(it.link);
if(seen.has(id)||!marketRelevant(cat,it))return;
seen.add(id);
items.push({...it,id,slug:marketSlug(id,it.title),link:withCampaign(it.link,s),feed:feeds[i].name});
}));
return new Response(JSON.stringify({categories,category:cat,items}),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=120'}});
}
function marketHash(str,seed){
let h=seed>>>0;
for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}
return(h>>>0).toString(36).padStart(7,'0');
}
function marketItemId(link){
let ebay=null;
try{const u=new URL(link);if(isEbayHost(u.hostname))ebay=u.pathname.match(/^\/itm\/(?:[^/]+\/)?(\d{9,15})(?:\/|$)/i);}catch{}
if(ebay)return`ebay-${ebay[1]}`;
const key=String(link).replace(/[?#].*$/,'').replace(/^https?:\/\/(www\.)?/i,'').toLowerCase();
return`i${marketHash(key,0x811c9dc5)}${marketHash(key,0x01000193)}`;
}
const marketSlug=(id,title)=>{
const words=String(title||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-[^-]*$/,'');
return words?`${id}-${words}`:id;
};
const marketIdFromSlug=slug=>(String(slug).match(/^(ebay-\d{9,15}|i[a-z0-9]{14})/)||[])[1]||'';
async function marketRemember(items,feed){
if(!items.length)return;
const t=now();
await ENV.DB.batch(items.map(it=>q(`INSERT INTO market_items(id,category,feed,title,data,first_seen,last_seen)VALUES(?,?,?,?,?,?,?)ON CONFLICT(id)DO UPDATE SET category=excluded.category,feed=excluded.feed,title=excluded.title,data=excluded.data,last_seen=excluded.last_seen`,
marketItemId(it.link),feed.category,feed.name,it.title,JSON.stringify(it),t,t)));
}
async function marketFindItem(id){
const row=await one('SELECT category,feed,data,last_seen FROM market_items WHERE id=?',id).catch(()=>null);
if(row)return{...parse(row.data),category:row.category,feed:row.feed,lastSeen:row.last_seen};
const rows=await all("SELECT key,value,updated_at FROM kv_cache WHERE key LIKE 'market_feed:%'");
for(const r of rows){
const feed=MARKET_FEEDS.find(f=>`market_feed:${f.id}`===r.key);
const it=feed&&(parse(r.value,{}).items||[]).find(x=>marketItemId(x.link)===id);
if(it){
// A historical detail lookup should not renew a listing's last_seen timestamp.
return{...it,category:feed.category,feed:feed.name,lastSeen:r.updated_at};
}
}
return null;
}
const MARKET_STOP=new Set(('the a an and or for with of in on to by from at as is it its this that new used lot lots item items survey surveying surveyor surveyors '+
'free shipping ship fast tested working works good great excellent condition only set kit w no not very nice rare vintage original oem genuine').split(' '));
const marketWords=t=>new Set(String(t).toLowerCase().replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>w.length>1&&!MARKET_STOP.has(w)));
const marketPrice=p=>{const m=String(p||'').match(/[\d.,]+/);const n=m?Number(m[0].replace(/,/g,'')):NaN;return n>0?n:0;};
function marketRelated(item,pool,n=8){
const words=marketWords(item.title);
const price=marketPrice(item.price);
const title=item.title.trim().toLowerCase();
const titles=new Set([title]);
return pool
.filter(x=>x.id!==item.id)
.map((x,i)=>{
const xw=marketWords(x.title);
let shared=0;
for(const w of xw)if(words.has(w))shared++;
let score=shared/Math.sqrt(Math.max(1,words.size)*Math.max(1,xw.size));
const xp=marketPrice(x.price);
if(price&&xp&&Math.abs(Math.log(xp/price))<Math.log(1.5))score+=0.15;
if(x.feed===item.feed)score+=0.05;
return{x,score,i};
})
.sort((a,b)=>b.score-a.score||a.i-b.i)
.filter(({x})=>{const t=x.title.trim().toLowerCase();if(titles.has(t))return false;titles.add(t);return true;})
.slice(0,n)
.map(s=>s.x);
}
const marketOut=(it,s)=>({
id:it.id,slug:marketSlug(it.id,it.title),title:it.title,link:withCampaign(it.link,s),image:it.image||'',price:it.price||'',
condition:it.condition||'',shipping:it.shipping||'',listingType:it.listingType||'',excerpt:it.excerpt||'',
published:it.published||'',feed:it.feed,category:it.category,
});
async function marketItem(slug){
const id=marketIdFromSlug(slug);
const item=id&&await marketFindItem(id);
if(!item)return fail('This listing could not be found.',404);
item.id=id;
if(id.startsWith('ebay-'))item.details=await marketDescribe(id,item);
const feeds=MARKET_FEEDS.filter(f=>f.category===item.category);
const[s,lists]=await Promise.all([marketSettings(),Promise.all(feeds.map(f=>marketFetchFeed(f)))]);
const seen=new Set();
const pool=[];
lists.forEach((list,i)=>list.forEach(it=>{
const pid=marketItemId(it.link);
if(seen.has(pid))return;
seen.add(pid);
pool.push({...it,id:pid,feed:feeds[i].name,category:item.category});
}));
return new Response(JSON.stringify({
item:{...marketOut(item,s),listed:seen.has(id),details:item.details||null},
related:marketRelated(item,pool).map(x=>marketOut(x,s)),
}),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=120'}});
}
async function marketSharePage(slug,url){
const id=marketIdFromSlug(slug);
const item=id?await marketFindItem(id):await listingShareItem(slug);
const target=new URL(`${marketPublicOrigin(url)}/`);
if(item)target.pathname='/item/'+encodeURIComponent(item.slug||marketSlug(id,item.title));else target.pathname='/marketplace';
for(const k of['utm_source','utm_medium','utm_campaign'])if(url.searchParams.get(k))target.searchParams.set(k,url.searchParams.get(k).slice(0,40));
const esc=v=>String(v??'').replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&#39;','"':'&quot;'}[c]));
const archived=!!(item&&id&&!(Date.parse(item.lastSeen)>Date.now()-FEED_FRESH_DAYS*864e5));
const p=item&&!archived?String(item.price||'').match(/^([\d.,]+)\s*([A-Z]{3})$/):null;
const title=item?`${item.title}${p?` — ${Number(p[1].replace(/,/g,'')).toLocaleString('en-US',{style:'currency',currency:p[2]})}`:''}`:'Surveying Equipment Marketplace';
const desc=item
?[item.condition,item.shipping==='Free'?'Free shipping':'',`${item.category} on Surveyor Scout`].filter(Boolean).join(' · ')
:'This marketplace listing could not be found.';
const safeDesc=archived?`Historical listing · availability and price not verified · ${desc}`:desc;
const canonical=`${target.origin}${target.pathname}`;
const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(safeDesc)}">
${(!item||archived)?'<meta name="robots" content="noindex,follow">':''}
<meta property="og:site_name" content="Surveyor Scout">
<meta property="og:type" content="${item&&!archived?'product':'website'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(safeDesc)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:url" content="${esc(canonical)}">
${item?.image?`<meta property="og:image" content="${esc(item.image)}">\n<meta name="twitter:image" content="${esc(item.image)}">`:''}
${p?`<meta property="product:price:amount" content="${esc(p[1].replace(/,/g,''))}">\n<meta property="product:price:currency" content="${esc(p[2])}">`:''}
<meta name="twitter:card" content="${item?.image?'summary_large_image':'summary'}">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(safeDesc)}">
${item?`<meta http-equiv="refresh" content="0; url=${esc(target.href)}">`:''}
</head><body><p>${!item?'Listing not found. ':archived?'Historical listing; current availability is unverified. ':''}<a href="${esc(target.href)}">${esc(title)}</a></p>${item?`<script>location.replace(${JSON.stringify(target.href).replace(/</g,'\\u003c')});</script>`:''}</body></html>`;
return new Response(html,{status:item?200:404,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=600'}});
}
async function marketAdminOut(){
const s=await marketSettings();
const ebayFeeds=MARKET_FEEDS.filter(f=>/ebay/i.test(f.url)).length;
return{campaignId:s.campaignId,customId:s.customId||'',defaultCampaignId:MARKET_DEFAULT_CAMPAIGN,updatedAt:s.updatedAt,feeds:MARKET_FEEDS.length,ebayFeeds,
sample:withCampaign('https://www.ebay.com/itm/840174326608?mkevt=1&mkcid=1&mkrid=711-53200-19255-0&campid=0000000000&customid=&toolid=10049',s)};
}
async function marketAdminGet(me){
if(!me.isAdmin)return NA();
return ok(await marketAdminOut());
}
async function marketAdminPut(me,body){
if(!me.isAdmin)return NA();
const prev=await marketSettings();
const campaignId=String(body.campaignId??prev.campaignId).trim();
const customId=clean(body.customId??prev.customId??'',64);
if(!/^\d{10}$/.test(campaignId))return fail('An eBay Partner Network campaign ID is 10 digits.');
if(customId&&!/^[\w-]+$/.test(customId))return fail('Custom ID can use letters, numbers, dashes and underscores only.');
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('market_settings',?,?)${KVU}`,
JSON.stringify({campaignId,customId}),now());
marketSettingsCache=null;
await audit(me,'settings.market','settings',null,'eBay campaign ID',{from:prev.campaignId,to:campaignId,customId});
return ok(await marketAdminOut());
}
const EBAY_REFRESH_MS=7*864e5;
const EBAY_RETRY_MS=864e5;
const EBAY_DAILY_BUDGET=4500;
let ebayKeysCache=null;
async function ebayKeys(){
if(ebayKeysCache&&Date.now()-ebayKeysCache.at<30000)return ebayKeysCache.v;
const row=await one("SELECT value,updated_at FROM kv_cache WHERE key='ebay_api'").catch(()=>null);
const v={appId:'',certId:'',...parse(row?.value,{}),updatedAt:row?.updated_at||null};
ebayKeysCache={at:Date.now(),v};
return v;
}
async function ebayToken(k,force){
const row=force?null:await one("SELECT value FROM kv_cache WHERE key='ebay_token'").catch(()=>null);
const t=parse(row?.value,null);
if(t&&t.appId===k.appId&&t.exp>Date.now()+120000)return t.token;
const r=await fetch('https://api.ebay.com/identity/v1/oauth2/token',{
method:'POST',
headers:{'Content-Type':'application/x-www-form-urlencoded',Authorization:`Basic ${btoa(`${k.appId}:${k.certId}`)}`},
body:`grant_type=client_credentials&scope=${encodeURIComponent('https://api.ebay.com/oauth/api_scope')}`,
signal:AbortSignal.timeout(8000),
});
const j=await r.json().catch(()=>({}));
if(!r.ok||!j.access_token)throw Object.assign(new Error(j.error_description||`eBay sign-in failed (${r.status}).`),{status:400});
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('ebay_token',?,?)${KVU}`,
JSON.stringify({token:j.access_token,exp:Date.now()+(Number(j.expires_in)||7200)*1000,appId:k.appId}),now());
return j.access_token;
}
const ebayCallsToday=async()=>((await one("SELECT n FROM usage_daily WHERE day=? AND type='ebay_api'",now().slice(0,10)).catch(()=>null))||{}).n||0;
const SAFE_TAGS=new Set('p br b strong i em u s ul ol li h1 h2 h3 h4 h5 h6 table thead tbody tfoot tr td th div span img a hr blockquote pre center font small sup sub'.split(' '));
function sanitizeHtml(html){
const s=String(html||'').replace(/<!--[\s\S]*?-->/g,'')
.replace(/<(script|style|iframe|object|embed|noscript|svg|math|template|form|textarea|select|button|head|title|xml)\b[\s\S]*?<\/\1\s*>/gi,'')
.replace(/<(script|style|iframe|object|embed|link|meta|base)\b[^>]*>/gi,'');
const escText=t=>t.replace(/&(?!#?\w+;)/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const escAttr=t=>String(t).replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const re=/<\/?([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
let out='',last=0,m;
while((m=re.exec(s))){
out+=escText(s.slice(last,m.index));
last=re.lastIndex;
const tag=m[1].toLowerCase();
if(!SAFE_TAGS.has(tag))continue;
const t=tag==='font'||tag==='center'?'span':tag;
if(m[0][1]==='/'){if(!['br','hr','img'].includes(t))out+=`</${t}>`;continue;}
const attr=n=>{const a=m[2].match(new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i'));return a?(a[1]??a[2]??a[3]??''):'';};
let attrs='';
if(t==='a'){const h=attr('href').trim();if(/^https?:\/\//i.test(h))attrs=` href="${escAttr(h)}" target="_blank" rel="nofollow noopener noreferrer"`;}
if(t==='img'){
const src=attr('src').trim().replace(/^http:/i,'https:');
if(!/^https:\/\//i.test(src))continue;
attrs=` src="${escAttr(src)}" alt="${escAttr(attr('alt').slice(0,200))}" loading="lazy"`;
}
if(t==='td'||t==='th'){const cs=attr('colspan');if(/^\d{1,2}$/.test(cs))attrs=` colspan="${cs}"`;}
out+=`<${t}${attrs}>`;
}
return out+escText(s.slice(last));
}
function ebayDetailsFrom(j){
const imgs=[j.image?.imageUrl,...(j.additionalImages||[]).map(i=>i?.imageUrl)]
.map(u=>String(u||'').replace(/^http:/,'https:')).filter(u=>/^https:\/\//.test(u));
const loc=j.itemLocation||{};
return{
description:sanitizeHtml(j.description||'').slice(0,80000),
shortDescription:clean(j.shortDescription,1000),
conditionDescription:clean(j.conditionDescription,1000),
aspects:(j.localizedAspects||[]).slice(0,40).map(a=>({name:clean(a.name,80),value:clean(a.value,300)})).filter(a=>a.name&&a.value),
images:[...new Set(imgs)].slice(0,12),
seller:j.seller?.username?{username:clean(j.seller.username,80),feedbackPercentage:clean(j.seller.feedbackPercentage,10),feedbackScore:Number(j.seller.feedbackScore)||0}:null,
location:[loc.city,loc.stateOrProvince,loc.country&&loc.country!=='US'?loc.country:''].filter(Boolean).map(x=>clean(x,60)).join(', '),
};
}
async function ebayGetItem(legacyId){
const k=await ebayKeys();
if(!k.appId||!k.certId)return null;
if((await ebayCallsToday())>=EBAY_DAILY_BUDGET)return null;
await run(`INSERT INTO usage_daily(day,type,n)VALUES(?,'ebay_api',1)ON CONFLICT(day,type)DO UPDATE SET n=n+1`,now().slice(0,10));
const call=async(token,path)=>fetch(`https://api.ebay.com/buy/browse/v1/${path}`,{
headers:{Authorization:`Bearer ${token}`,'X-EBAY-C-MARKETPLACE-ID':'EBAY_US',Accept:'application/json'},signal:AbortSignal.timeout(8000),
});
let token=await ebayToken(k);
let r=await call(token,`item/get_item_by_legacy_id?legacy_item_id=${legacyId}`);
if(r.status===401){token=await ebayToken(k,true);r=await call(token,`item/get_item_by_legacy_id?legacy_item_id=${legacyId}`);}
if(r.status===404)return{gone:true};
let j=await r.json().catch(()=>({}));
if(!r.ok&&(j.errors||[]).some(e=>e.errorId===11006)){
r=await call(token,`item/get_items_by_item_group?item_group_id=${legacyId}`);
j=await r.json().catch(()=>({}));
if(r.ok)j={...(j.items||[])[0],description:j.commonDescriptions?.[0]?.description||j.items?.[0]?.description};
}
if(!r.ok)throw new Error((j.errors||[])[0]?.message||`eBay item lookup failed (${r.status})`);
return ebayDetailsFrom(j);
}
async function marketDescribe(id,item){
const d=item.details;
const fresh=d?.at&&Date.now()-Date.parse(d.at)<EBAY_REFRESH_MS;
const backoff=item.detailsFailedAt&&Date.now()-Date.parse(item.detailsFailedAt)<EBAY_RETRY_MS;
if(fresh||backoff)return d||null;
try{
const got=await ebayGetItem(id.slice(5));
if(!got)return d||null;
if(got.gone)return d||null;
const details={...got,at:now()};
const{category,feed,details:_o,detailsFailedAt:_f,id:_i,...rest}=item;
await run('UPDATE market_items SET data=? WHERE id=?',JSON.stringify({...rest,details}),id);
return details;
}catch(e){
console.warn('eBay details:',e?.message||e);
const{category,feed,id:_i,...rest}=item;
await run('UPDATE market_items SET data=? WHERE id=?',JSON.stringify({...rest,detailsFailedAt:now()}),id).catch(()=>{});
return d||null;
}
}
async function ebayAdminOut(){
const k=await ebayKeys();
const described=await one("SELECT COUNT(*)AS n FROM market_items WHERE json_extract(data,'$.details.at')IS NOT NULL").catch(()=>null);
return{configured:!!(k.appId&&k.certId),appId:k.appId||'',certIdHint:k.certId?`…${k.certId.slice(-4)}`:'',updatedAt:k.updatedAt,
callsToday:await ebayCallsToday(),dailyBudget:EBAY_DAILY_BUDGET,described:described?.n||0};
}
async function ebayAdminGet(me){
if(!me.isAdmin)return NA();
return ok(await ebayAdminOut());
}
async function ebayAdminPut(me,body){
if(!me.isAdmin)return NA();
const prev=await ebayKeys();
const appId=String(body.appId??prev.appId).trim();
const certId=String(body.certId||'').trim()||prev.certId;
if(!appId&&!certId){
await run("DELETE FROM kv_cache WHERE key IN('ebay_api','ebay_token')");
}else{
if(!/^[\w-]{10,100}$/.test(appId))return fail('That does not look like an eBay App ID (Client ID).');
if(!/^[\w-]{10,100}$/.test(certId||''))return fail('That does not look like an eBay Cert ID (Client Secret).');
try{await ebayToken({appId,certId},true);}catch(e){return fail(`eBay did not accept these keys: ${e.message}`);}
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('ebay_api',?,?)${KVU}`,
JSON.stringify({appId,certId}),now());
}
ebayKeysCache=null;
await run("UPDATE market_items SET data=json_remove(data,'$.detailsFailedAt')WHERE json_extract(data,'$.detailsFailedAt')IS NOT NULL").catch(()=>{});
await audit(me,'settings.ebay_api','settings',null,'eBay API keys',{appId:appId?`…${appId.slice(-6)}`:'',cleared:!appId&&!certId});
return ok(await ebayAdminOut());
}
