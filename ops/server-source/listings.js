const LISTING_CATEGORIES=['Survey Grade GPS','Total Station Deals','3D Scanner Deals','Data Collectors','Drone Survey Equipment','Levels & Lasers',
'Tripods, Prisms & Accessories','Software','Computers / Tablets','Vehicles & Trailers','Safety Apparel','Antique Survey Equipment','Rare Survey Maps',
'Surveying Books','Shipping Containers','Gifts for Surveyors','Other'];
const LISTING_CONDITIONS=['New','Like new','Used','For parts'];
const LISTING_CURRENCIES=['USD','CAD','AUD','GBP','EUR'];
const LISTING_DAYS=60;
const MAX_ACTIVE_LISTINGS=50;
const MAX_NEW_LISTINGS_PER_DAY=20;
const listingIdFromSlug=slug=>(String(slug).match(/^(lst-[a-z0-9]{12})/)||[])[1]||'';
const newListingId=()=>`lst-${crypto.randomUUID().replace(/-/g,'').slice(0,12)}`;
const plusDays=n=>new Date(Date.now()+n*864e5).toISOString();
const EMAIL_RE=/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i;
function listingInput(b,prev,strict){
const d={...prev};
const has=k=>b[k]!==undefined&&b[k]!==null;
const bool=k=>{if(has(k))d[k]=!!b[k];};
const text=(k,max)=>{if(has(k))d[k]=clean(String(b[k]).replace(/<[^>]*>/g,''),max);};
text('title',120);text('brand',60);text('model',80);text('city',80);text('serial',60);text('description',8000);
if(has('year'))d.year=/^\d{4}$/.test(String(b.year).trim())?String(b.year).trim():'';
if(has('category'))d.category=LISTING_CATEGORIES.includes(b.category)?b.category:'';
if(has('condition'))d.condition=LISTING_CONDITIONS.includes(b.condition)?b.condition:'';
if(has('currency'))d.currency=LISTING_CURRENCIES.includes(b.currency)?b.currency:'USD';
if(has('price')){const p=Number(String(b.price).replace(/[^\d.]/g,''));d.price=p>0&&p<=10000000?Math.round(p*100)/100:0;}
if(has('quantity'))d.quantity=Math.min(999,Math.max(1,Math.floor(Number(b.quantity))||1));
if(has('state'))d.state=String(b.state).trim().toUpperCase().replace(/[^A-Z]/g,'').slice(0,2);
if(has('zip'))d.zip=String(b.zip).trim().replace(/[^\w -]/g,'').slice(0,10);
if(has('shippingCost')){const c=Number(b.shippingCost);d.shippingCost=b.shippingCost===''||!(c>=0)?null:Math.min(100000,Math.round(c*100)/100);}
bool('obo');bool('pickup');bool('ships');
if(has('visibility'))d.visibility=b.visibility==='followers'?'followers':'public';
if(has('photos')){
if(!Array.isArray(b.photos))return{error:'Photos must be a list.'};
d.photos=[...new Set(b.photos.map(u=>String(u||'').trim()).filter(u=>/^https:\/\/[^\s"'<>]{5,600}$/.test(u)))].slice(0,10);
}
if(has('specs')&&typeof b.specs==='object'){
const s=b.specs;
d.specs={accuracy:clean(s.accuracy,80),firmware:clean(s.firmware,60),calibrated:/^\d{4}-\d{2}(-\d{2})?$/.test(String(s.calibrated||''))?String(s.calibrated):'',
hours:clean(s.hours,20),accessories:clean(s.accessories,500)};
}
if(has('contact')&&typeof b.contact==='object'){
const c=b.contact;
d.contact={email:!!c.email,phone:!!c.phone,emailAddr:clean(c.emailAddr,160),phoneNum:clean(c.phoneNum,40).replace(/[^\d+()\-. x]/gi,'')};
}
d.currency||='USD';d.quantity||=1;d.photos||=[];d.visibility||='public';
d.contact||={email:false,phone:false,emailAddr:'',phoneNum:''};
d.specs||={};
if(d.pickup===undefined&&d.ships===undefined)d.pickup=true;
const blob=`${d.title||''} ${d.description||''}`;
if(SPAM.test(blob))return{error:'This listing looks like spam. Please remove promotional wording and try again.'};
if((blob.match(/https?:\/\//gi)||[]).length>3)return{error:'Please keep links in the description to three or fewer.'};
if(d.contact.email&&!EMAIL_RE.test(d.contact.emailAddr))return{error:'Enter a valid email address, or turn off email contact.'};
if(d.contact.phone&&d.contact.phoneNum.replace(/\D/g,'').length<7)return{error:'Enter a valid phone number, or turn off phone contact.'};
if(strict){
if(!d.title||d.title.length<5)return{error:'Give the item a title of at least 5 characters.'};
if(!d.category)return{error:'Pick a category.'};
if(!d.condition)return{error:'Pick the condition.'};
if(!d.price)return{error:'Enter a price.'};
if(!d.city||!/^[A-Z]{2}$/.test(d.state||''))return{error:'Enter the city and 2-letter state where the item is.'};
if(!d.pickup&&!d.ships)return{error:'Choose local pickup, shipping, or both.'};
}
return{data:d};
}
const priceText=(p,cur)=>(p?`${Number(p).toFixed(2)} ${cur||'USD'}`:'');
function listingOut(row,me,summary){
const d=parse(row.data);
const mine=!!me.id&&me.id===row.seller_id;
const expired=row.status==='active'&&!(row.expires_at>now());
const c=d.contact||{};
return{
id:row.id,slug:marketSlug(row.id,row.title),kind:'listing',
status:expired?'expired':row.status,visibility:row.visibility,
title:row.title||'Untitled',category:row.category||'',brand:d.brand||'',model:d.model||'',year:d.year||'',
condition:d.condition||'',price:row.price||0,currency:d.currency||'USD',priceText:priceText(row.price,d.currency),obo:!!d.obo,quantity:d.quantity||1,
description:summary?String(d.description||'').slice(0,220):d.description||'',
photos:summary?(d.photos||[]).slice(0,1):d.photos||[],
specs:summary?undefined:d.specs||{},
city:d.city||'',state:d.state||'',lat:row.lat??null,lng:row.lng??null,
pickup:!!d.pickup,ships:!!d.ships,shippingCost:d.shippingCost??null,
seller:{id:row.seller_id,username:row.seller_username,avatarUrl:`https://images.websim.com/avatar/${row.seller_username}`},
contact:summary?undefined:{
email:me.id&&c.email?c.emailAddr:'',phone:me.id&&c.phone?c.phoneNum:'',
hiddenUntilSignIn:!me.id&&!!(c.email||c.phone),
},
createdAt:row.created_at,updatedAt:row.updated_at,expiresAt:row.expires_at,publishedAt:d.publishedAt||null,mine,
...vendorListingFields(d),
...((mine||me.isAdmin)&&!summary?{serial:d.serial||'',zip:d.zip||'',contactPrefs:c,reports:row.reports||0}:{}),
};
}
async function isFollowing(me,sellerId){
return!!me.id&&!!(await one('SELECT 1 AS y FROM follows WHERE follower_id=? AND followee_id=?',me.id,sellerId));
}
async function listingVisible(row,me){
if(me.isAdmin||(me.id&&me.id===row.seller_id))return true;
if(!['active','sold'].includes(row.status))return false;
return row.visibility!=='followers'||(await isFollowing(me,row.seller_id));
}
async function listListings(me,url){
const sp=url.searchParams;
const where=[],args=[];
const t=now();
const mine=sp.get('mine')==='1';
const sellerName=clean(sp.get('seller'),60);
let sellerId=null;
if(sellerName){
const prof=await one('SELECT user_id FROM profiles WHERE lower(username)=lower(?)',sellerName);
if(!prof)return ok({listings:[]});
sellerId=prof.user_id;
}
if(mine){
if(!me.id)return NS();
where.push(`seller_id = ? AND ${vendorOrgSql} IS NULL`);args.push(me.id);
}else if(sellerId&&me.id===sellerId){
where.push(`seller_id = ? AND status != 'removed' AND (${vendorOrgSql} IS NULL OR status = 'active')`);args.push(sellerId);
}else{
if(sellerId){where.push('seller_id = ?');args.push(sellerId);}
where.push("status = 'active' AND expires_at > ?");args.push(t);
if(me.id){
where.push("(visibility = 'public' OR seller_id = ? OR seller_id IN (SELECT followee_id FROM follows WHERE follower_id = ?))");args.push(me.id,me.id);
}else where.push("visibility = 'public'");
}
if(sp.get('following')==='1'){
if(!me.id)return ok({listings:[]});
where.push('seller_id IN (SELECT followee_id FROM follows WHERE follower_id = ?)');args.push(me.id);
}
const cat=sp.get('category');
if(cat&&LISTING_CATEGORIES.includes(cat)){where.push('category = ?');args.push(cat);}
const qtext=clean(sp.get('q'),80).toLowerCase();
if(qtext){where.push('lower(title) LIKE ?');args.push(`%${qtext.replace(/[%_]/g,'')}%`);}
if(sp.get('vendor'))where.push(`${vendorOrgSql} IS ${sp.get('vendor')==='1'?'NOT ':''}NULL`);
const rows=await all(`SELECT*FROM listings WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`,...args);
return ok({listings:await vendorEnrich(rows.map(r=>listingOut(r,me,true)),me),categories:LISTING_CATEGORIES,conditions:LISTING_CONDITIONS,currencies:LISTING_CURRENCIES});
}
async function getListing(me,slug){
const id=listingIdFromSlug(slug);
const row=id&&await one('SELECT*FROM listings WHERE id=?',id);
if(!row||!(await listingVisible(row,me)))return fail('This listing could not be found.',404);
const[enriched]=await vendorEnrich([listingOut(row,me,false)],me);
if(!enriched)return fail('This listing could not be found.',404);
await vendorCountView(row,me);
const prof=await one('SELECT is_verified,created_at FROM profiles WHERE user_id=?',row.seller_id);
const out=enriched;
out.seller={...out.seller,isVerified:!!prof?.is_verified,memberSince:prof?.created_at||null,
activeListings:((await one("SELECT COUNT(*)AS n FROM listings WHERE seller_id=? AND status='active' AND expires_at>? AND visibility='public'",row.seller_id,now()))||{}).n||0};
out.canMessage=!!me.id&&me.id!==row.seller_id;
out.following=await isFollowing(me,row.seller_id);
const more=await all("SELECT*FROM listings WHERE category=? AND id!=? AND status='active' AND expires_at>? AND visibility='public' ORDER BY updated_at DESC LIMIT 8",row.category,row.id,now());
return ok({listing:out,related:await vendorEnrich(more.map(r=>listingOut(r,me,true)),me)});
}
async function listingShareItem(slug){
const id=listingIdFromSlug(slug);
const row=id&&await one(`SELECT*FROM listings WHERE id=? AND visibility='public' AND (status='sold' OR (status='active' AND expires_at>?)) AND (${vendorOrgSql} IS NULL OR ${vendorOrgSql} IN(SELECT id FROM partner_orgs WHERE status='active'))`,id,now());
if(!row)return null;
const d=parse(row.data);
return{slug:marketSlug(row.id,row.title),title:row.title,price:priceText(row.price,d.currency),condition:d.condition,image:(d.photos||[])[0]||'',
category:`${row.category}${row.status==='sold'?' · Sold':''}${d.city?` · ${d.city}, ${d.state}`:''}`};
}
async function ensureProfileRow(me){
const t=now();
await run('INSERT OR IGNORE INTO profiles(user_id,username,data,created_at,updated_at)VALUES(?,?,?,?,?)',me.id,me.username,'{}',t,t);
}
async function notifyFollowersOfListing(me,row){
if(!ENV.NOTIFICATIONS)return;
const fans=await all('SELECT follower_id FROM follows WHERE followee_id=? LIMIT 1000',me.id);
if(!fans.length)return;
const d=parse(row.data);
await notify(fans.map(f=>f.follower_id),`@${me.username} listed ${row.title}`.slice(0,200),
[priceText(row.price,d.currency)&&`${Number(row.price).toLocaleString('en-US')} ${d.currency}`,d.city&&`${d.city}, ${d.state}`].filter(Boolean).join(' · '),
`/item/${encodeURIComponent(marketSlug(row.id,row.title))}`,`listing:${row.id}`);
}
async function listingLocation(d,prev){
if(prev&&prev.city===d.city&&prev.state===d.state&&prev.lat!=null)return{lat:prev.lat,lng:prev.lng};
if(!d.city||!d.state)return{lat:null,lng:null};
const loc=await geocodeCityState(d.city,d.state,`${d.city}|${d.state}`).catch(()=>null);
return{lat:loc?Math.round(loc.lat*100)/100:null,lng:loc?Math.round(loc.lng*100)/100:null};
}
async function createListing(me,body){
if(!me.id)return fail('Sign in to sell an item.',401);
const publish=body.status!=='draft';
const{data:d,error}=listingInput(body||{},{},publish);
if(error)return fail(error);
const day=new Date(Date.now()-864e5).toISOString();
const recent=await one(`SELECT COUNT(*)AS n FROM listings WHERE seller_id=? AND created_at>? AND ${vendorOrgSql} IS NULL`,me.id,day);
if(recent&&recent.n>=MAX_NEW_LISTINGS_PER_DAY)return fail(`You can create up to ${MAX_NEW_LISTINGS_PER_DAY} listings a day. Please try again tomorrow.`,429);
if(publish){
const active=await one(`SELECT COUNT(*)AS n FROM listings WHERE seller_id=? AND status='active' AND expires_at>? AND ${vendorOrgSql} IS NULL`,me.id,now());
if(active&&active.n>=MAX_ACTIVE_LISTINGS)return fail(`You can have up to ${MAX_ACTIVE_LISTINGS} active listings. Mark some as sold first.`,429);
}
const loc=await listingLocation(d);
const t=now();
if(publish)d.publishedAt=t;
const row={id:newListingId(),seller_id:me.id,seller_username:me.username,status:publish?'active':'draft',visibility:d.visibility,
category:d.category||'',title:d.title||'Untitled',price:d.price||0,lat:loc.lat,lng:loc.lng,created_at:t,updated_at:t,expires_at:plusDays(LISTING_DAYS)};
const{visibility,title,category,price,...rest}=d;
row.data=JSON.stringify(rest);
await ensureProfileRow(me);
await run(`INSERT INTO listings(id,seller_id,seller_username,status,visibility,category,title,price,data,lat,lng,created_at,updated_at,expires_at)VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,row.id,row.seller_id,row.seller_username,row.status,row.visibility,row.category,row.title,row.price,
row.data,row.lat,row.lng,row.created_at,row.updated_at,row.expires_at);
if(publish)await notifyFollowersOfListing(me,row);
return ok({listing:listingOut(row,me,false)},201);
}
async function updateListing(me,id,body){
if(!me.id)return NS();
const row=await one('SELECT*FROM listings WHERE id=?',id);
if(!row||(row.seller_id!==me.id&&!me.isAdmin))return NF();
if(row.status==='removed'&&!me.isAdmin)return fail('This listing was removed by a moderator.',403);
if(parse(row.data).vendor?.orgId)return fail('Edit this in your Vendor Studio.',409);
const prev={...parse(row.data),title:row.title,category:row.category,price:row.price,visibility:row.visibility};
const action=body.action;
let status=row.status;
let expires=row.expires_at;
if(action==='sold')status='sold';
else if(action==='draft')status='draft';
else if(action==='publish'||action==='renew'){status='active';expires=plusDays(LISTING_DAYS);}
else if(action&&action!=='save')return fail('Unknown action.');
const{data:d,error}=listingInput(action&&action!=='save'?{}:body||{},prev,status==='active');
if(error)return fail(error);
if(status==='active'&&row.status!=='active'){
const active=await one(`SELECT COUNT(*)AS n FROM listings WHERE seller_id=? AND status='active' AND expires_at>? AND ${vendorOrgSql} IS NULL`,row.seller_id,now());
if(active&&active.n>=MAX_ACTIVE_LISTINGS)return fail(`You can have up to ${MAX_ACTIVE_LISTINGS} active listings. Mark some as sold first.`,429);
}
const firstPublish=status==='active'&&!d.publishedAt;
if(firstPublish)d.publishedAt=now();
const loc=await listingLocation(d,{...prev,lat:row.lat,lng:row.lng});
const{visibility,title,category,price,...rest}=d;
const t=now();
const next={...row,status,visibility,title:title||'Untitled',category:category||'',price:price||0,data:JSON.stringify(rest),lat:loc.lat,lng:loc.lng,updated_at:t,expires_at:expires};
await run('UPDATE listings SET status=?,visibility=?,title=?,category=?,price=?,data=?,lat=?,lng=?,updated_at=?,expires_at=? WHERE id=?',
next.status,next.visibility,next.title,next.category,next.price,next.data,next.lat,next.lng,t,next.expires_at,id);
if(firstPublish)await notifyFollowersOfListing({id:row.seller_id,username:row.seller_username},next);
return ok({listing:listingOut(next,me,false)});
}
async function deleteListing(me,id){
if(!me.id)return NS();
const row=await one('SELECT seller_id,data FROM listings WHERE id=?',id);
if(!row||row.seller_id!==me.id)return NF();
if(parse(row.data).vendor?.orgId)return fail('Edit this in your Vendor Studio.',409);
await ENV.DB.batch([q('DELETE FROM listings WHERE id=?',id),q('DELETE FROM listing_reports WHERE listing_id=?',id)]);
return ok({success:true});
}
async function reportListing(me,id,body){
if(!me.id)return fail('Sign in to report a listing.',401);
const row=await one('SELECT*FROM listings WHERE id=?',id);
if(!row||!(await listingVisible(row,me)))return NF();
if(row.seller_id===me.id)return fail('You cannot report your own listing.');
if(await one('SELECT 1 AS y FROM listing_reports WHERE listing_id=? AND user_id=?',id,me.id))return ok({success:true});
await ENV.DB.batch([
q('INSERT INTO listing_reports(id,listing_id,user_id,reason,created_at)VALUES(?,?,?,?,?)',uid('lrep'),id,me.id,clean(body.reason,500)||'No reason given',now()),
q('UPDATE listings SET reports=reports+1 WHERE id=?',id),
]);
return ok({success:true});
}
async function adminListings(me,url){
if(!me.isAdmin)return NA();
const reported=url.searchParams.get('filter')!=='all';
const rows=reported
?await all("SELECT*FROM listings WHERE id IN(SELECT listing_id FROM listing_reports WHERE resolved_at IS NULL)ORDER BY reports DESC,updated_at DESC LIMIT 200")
:await all('SELECT*FROM listings ORDER BY updated_at DESC LIMIT 200');
const ids=rows.map(r=>r.id);
const reps=ids.length?await all(`SELECT listing_id,reason,created_at FROM listing_reports WHERE resolved_at IS NULL AND listing_id IN(${ids.map(()=>'?').join(',')})ORDER BY created_at DESC`,...ids):[];
return ok({listings:rows.map(r=>({...listingOut(r,me,true),reports:r.reports||0,
reasons:reps.filter(x=>x.listing_id===r.id).slice(0,10).map(x=>({reason:x.reason,at:x.created_at}))}))});
}
async function adminListingAction(me,id,body){
if(!me.isAdmin)return NA();
const row=await one('SELECT*FROM listings WHERE id=?',id);
if(!row)return NF();
const t=now();
if(body.action==='remove'){
await ENV.DB.batch([q("UPDATE listings SET status='removed',updated_at=? WHERE id=?",t,id),q('UPDATE listing_reports SET resolved_at=? WHERE listing_id=? AND resolved_at IS NULL',t,id)]);
await audit(me,'listing.remove','listing',id,row.title,{reason:clean(body.reason,300),seller:row.seller_username,was:row.status});
}else if(body.action==='restore'){
await run("UPDATE listings SET status='active',updated_at=?,expires_at=? WHERE id=?",t,row.expires_at>t?row.expires_at:plusDays(LISTING_DAYS),id);
await audit(me,'listing.restore','listing',id,row.title,{seller:row.seller_username});
}else if(body.action==='dismiss'){
await ENV.DB.batch([q('UPDATE listing_reports SET resolved_at=? WHERE listing_id=? AND resolved_at IS NULL',t,id),q('UPDATE listings SET reports=0 WHERE id=?',id)]);
await audit(me,'listing.dismiss_reports','listing',id,row.title,{seller:row.seller_username});
}else return fail('Unknown action.');
return ok({success:true});
}
async function followStats(me,userId){
const n=async(sql,...a)=>((await one(sql,...a))||{}).n||0;
return{
followers:await n('SELECT COUNT(*)AS n FROM follows WHERE followee_id=?',userId),
following:await n('SELECT COUNT(*)AS n FROM follows WHERE follower_id=?',userId),
isFollowing:await isFollowing(me,userId),
};
}
async function setFollow(me,userId,on){
if(!me.id)return fail('Sign in to follow members.',401);
if(userId===me.id)return fail('You cannot follow yourself.');
if(!(await one('SELECT 1 AS y FROM profiles WHERE user_id=?',userId)))return fail('That member was not found.',404);
if(on){
const hour=new Date(Date.now()-36e5).toISOString();
const recent=await one('SELECT COUNT(*)AS n FROM follows WHERE follower_id=? AND created_at>?',me.id,hour);
if(recent&&recent.n>=100)return fail('Follow limit reached for this hour. Please try again later.',429);
await run('INSERT OR IGNORE INTO follows(follower_id,followee_id,created_at)VALUES(?,?,?)',me.id,userId,now());
await ensureProfileRow(me);
}else await run('DELETE FROM follows WHERE follower_id=? AND followee_id=?',me.id,userId);
return ok(await followStats(me,userId));
}
async function travelPlace(url){
const city=clean(url.searchParams.get('city'),80),state=clean(url.searchParams.get('state'),2).toUpperCase();
if(!city||!US_STATE_CODES.has(state))return fail('Enter a US city as "City, ST".');
const loc=await geocodeCityState(city,state,`${city}|${state}`).catch(()=>null);
return loc?ok({city,state,lat:loc.lat,lng:loc.lng}):fail('Could not find that city.',404);
}
const TRAVEL_PRICE_RE=/\$\s?\d|\b\d{2,4}\s?(?:dollars|usd)\b/i;
async function travelAsk(me,body){
if(!me.id)return fail('Sign in to ask about travel.',401);
const question=clean(body?.question,300);
if(question.length<3)return fail('Type a question.');
const ev=body?.event||{};
const event={title:clean(ev.title,160),venue:clean(ev.venue,160),city:clean(ev.city,80),state:clean(ev.state,2).toUpperCase(),
date:okDate(ev.date)?ev.date:'',endDate:okDate(ev.endDate)?ev.endDate:''};
if(!event.city||!event.date)return fail('This event has no place or date to plan for.');
const dates={checkIn:okDate(body?.dates?.checkIn)?body.dates.checkIn:'',checkOut:okDate(body?.dates?.checkOut)?body.dates.checkOut:''};
const origin=body?.origin&&typeof body.origin==='object'?{city:clean(body.origin.city,80),state:clean(body.origin.state,2).toUpperCase()}:null;
const airports=list=>(Array.isArray(list)?list:[]).slice(0,3).map(a=>`${clean(a?.code,3)} (${Math.round(Number(a?.miles)||0)} mi)`).join(', ');
if(!(await takeAiQuota(me.id)))return fail(AI_LIMIT_MSG,429);
const facts=[
`Event: ${event.title} at ${[event.venue,event.city,event.state].filter(Boolean).join(', ')}, ${event.date}${event.endDate&&event.endDate!==event.date?` to ${event.endDate}`:''}.`,
`Default stay: check in ${dates.checkIn||'unknown'}, check out ${dates.checkOut||'unknown'}.`,
`Airports near the venue: ${airports(body?.airports?.venue)||'unknown'}.`,
origin?.city?`They are travelling from ${origin.city}, ${origin.state}; airports near them: ${airports(body?.airports?.origin)||'unknown'}.`:'Their home city is unknown.',
body?.drive?.miles?`Driving would be about ${Math.round(Number(body.drive.miles))} road miles.`:'',
].filter(Boolean).join('\n');
let out;
try{
const{content}=await aiChat({json:true,messages:[{role:'system',content:(await serverText()).TRAVEL_SYSTEM||''},{role:'user',content:`${facts}\n\nQuestion: ${question}`}]});
out=parse(String(content||'').replace(/^```(?:json)?|```$/g,'').trim(),null);
}catch(e){return fail('The travel assistant is unavailable right now. The booking links still work.',e.status||502);}
if(!out||typeof out!=='object')return fail('The travel assistant gave an unclear answer. Try rewording the question.',502);
const n=(v,lo,hi)=>{const x=Math.round(Number(v));return Number.isFinite(x)?Math.min(hi,Math.max(lo,x)):null;};
const o=out.origin&&typeof out.origin==='object'?{city:clean(out.origin.city,80),state:clean(out.origin.state,2).toUpperCase()}:null;
let note=clean(out.note,400);
if(TRAVEL_PRICE_RE.test(note))note=note.split(/(?<=[.!?])\s+/).filter(s=>!TRAVEL_PRICE_RE.test(s)).join(' ');
return ok({
search:{
kind:['flights','hotels','both'].includes(out.kind)?out.kind:'both',
origin:o?.city&&US_STATE_CODES.has(o.state)?o:null,
travellers:n(out.travellers,1,9)||1,
nonstop:out.nonstop===true,
maxPrice:out.maxPrice==null?null:n(out.maxPrice,30,2000),
walk:out.walk===true,
arriveNightBefore:out.arriveNightBefore===true,
checkIn:okDate(out.checkIn)?out.checkIn:null,
checkOut:okDate(out.checkOut)?out.checkOut:null,
},
note,
live:false,
});
}
