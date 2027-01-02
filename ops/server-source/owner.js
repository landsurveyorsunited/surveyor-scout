let ownerTablesFor=null;
async function ensureOwnerTables(){
if(ownerTablesFor===ENV.DB)return;
await ensureInquiryColumns();
await ensureScoutTables();
for(const sql of[
`CREATE TABLE IF NOT EXISTS inquiry_notes(id TEXT PRIMARY KEY,inquiry_id TEXT NOT NULL,company_id TEXT NOT NULL,user_id TEXT,username TEXT,text TEXT NOT NULL,created_at TEXT)`,
'CREATE INDEX IF NOT EXISTS inquiry_notes_inq ON inquiry_notes(company_id,inquiry_id,created_at)',
`CREATE TABLE IF NOT EXISTS inquiry_quotes(id TEXT PRIMARY KEY,inquiry_id TEXT NOT NULL,company_id TEXT NOT NULL,user_id TEXT,items TEXT NOT NULL,total_cents INTEGER NOT NULL,note TEXT,valid_until TEXT,status TEXT NOT NULL DEFAULT 'sent',created_at TEXT,responded_at TEXT)`,
'CREATE INDEX IF NOT EXISTS inquiry_quotes_inq ON inquiry_quotes(inquiry_id,created_at)',
'CREATE INDEX IF NOT EXISTS inquiry_quotes_company ON inquiry_quotes(company_id,status)',
`CREATE TABLE IF NOT EXISTS owner_alerts(company_id TEXT NOT NULL,user_id TEXT NOT NULL,email TEXT,scout_email INTEGER NOT NULL DEFAULT 0,quote_email INTEGER NOT NULL DEFAULT 0,digest INTEGER NOT NULL DEFAULT 1,last_digest_at TEXT,updated_at TEXT,PRIMARY KEY(company_id,user_id))`,
`CREATE TABLE IF NOT EXISTS firm_plans(company_id TEXT NOT NULL,plan TEXT NOT NULL,status TEXT NOT NULL,area TEXT,stripe_customer TEXT,stripe_subscription TEXT,current_period_end TEXT,cancel_at_period_end INTEGER NOT NULL DEFAULT 0,started_by TEXT,checked_at TEXT,created_at TEXT,updated_at TEXT,PRIMARY KEY(company_id,plan))`,
'CREATE INDEX IF NOT EXISTS firm_plans_status ON firm_plans(status,current_period_end)',
])await run(sql);
const alertCols=(await all('PRAGMA table_info(owner_alerts)')).map(c=>c.name);
for(const[c,type]of[['phone','TEXT'],['phone_verified_at','TEXT'],['sms_scout','INTEGER NOT NULL DEFAULT 0'],['sms_quote','INTEGER NOT NULL DEFAULT 0'],
['sms_code','TEXT'],['sms_code_expires','TEXT'],['sms_code_tries','INTEGER NOT NULL DEFAULT 0'],['sms_codes_sent','TEXT']])
if(!alertCols.includes(c)){try{await run(`ALTER TABLE owner_alerts ADD COLUMN ${c} ${type}`);}catch{}}
ownerTablesFor=ENV.DB;
}
const OPEN_STAGES=['received','acknowledged','needs_info','quote_sent','site_visit','new','in_review','quoted','scheduled'];
const cents=v=>{const n=Number(v);return Number.isFinite(n)&&n>=0&&n<=1e8?Math.round(n*100):null;};
const dollars=c=>(c==null?null:Math.round(c)/100);
const minutesBetween=(a,b)=>(a&&b?Math.max(0,(Date.parse(b)-Date.parse(a))/6e4):null);
const median=xs=>{const s=xs.filter(x=>Number.isFinite(x)).sort((a,b)=>a-b);if(!s.length)return null;const h=s.length>>1;return Math.round(s.length%2?s[h]:(s[h-1]+s[h])/2);};
const isoDaysAgo=d=>new Date(Date.now()-d*864e5).toISOString();
async function firmCaps(me,companyId){
if(!me.id)return null;
if(me.isAdmin)return ROLE_CAPABILITIES.owner;
const m=await membership(me,companyId);
return m?ROLE_CAPABILITIES[m.role]||[]:null;
}
function quoteOut(r){
const expired=r.status==='sent'&&r.valid_until&&r.valid_until<now();
return{id:r.id,inquiryId:r.inquiry_id,items:parse(r.items,[]),total:dollars(r.total_cents),note:r.note||'',validUntil:r.valid_until,
status:expired?'expired':r.status,createdAt:r.created_at,respondedAt:r.responded_at||null};
}
async function pipelineExtras(companyId,ids){
await ensureOwnerTables();
const notes=new Map(),quotes=new Map();
if(!ids.length)return{notes,quotes};
for(const n of await all('SELECT*FROM inquiry_notes WHERE company_id=? ORDER BY created_at',companyId))
(notes.get(n.inquiry_id)||notes.set(n.inquiry_id,[]).get(n.inquiry_id)).push({id:n.id,username:n.username||'teammate',text:n.text,at:n.created_at});
for(const x of await all('SELECT*FROM inquiry_quotes WHERE company_id=? ORDER BY created_at DESC',companyId))
(quotes.get(x.inquiry_id)||quotes.set(x.inquiry_id,[]).get(x.inquiry_id)).push(quoteOut(x));
return{notes,quotes};
}
function pipelineFields(r,extras){
return{value:dollars(r.value_cents),followUpAt:r.follow_up_at||null,lostReason:r.lost_reason||null,reviewRequestedAt:r.review_requested_at||null,
responseMinutes:r.responded_at?Math.round(minutesBetween(r.created_at,r.responded_at)):null,
notes:extras?.notes.get(r.id)||[],quotes:extras?.quotes.get(r.id)||[]};
}
const outboxStmt=(id,userId,kind,title,body,path,t)=>q(`${OB}?,?,?,NULL,?,?,?,'pending',0,?)`,id,userId,kind,String(title).slice(0,200),body==null?null:String(body).slice(0,2000),path,t);
async function alertEmailStmts(companyId,column,key,title,text,path,t){
try{
await ensureOwnerTables();
const rows=await all(`SELECT user_id,email FROM owner_alerts WHERE company_id=? AND ${column==='scout'?'scout_email':'quote_email'}=1 AND email IS NOT NULL AND email!=''`,companyId);
return[...rows.map(r=>outboxStmt(`owner-email:${key}:${r.user_id}`,r.user_id,'owner_email',title,JSON.stringify({to:r.email,text:`${text}\n\nOpen it: ${PUBLIC_BASE}${path}`}),path,t)),
...await smsAlertStmts(companyId,column,key,title,path,t)];
}catch{return[];}
}
async function firmStates(companyId){
const row=await one('SELECT data FROM companies WHERE id=?',companyId);
const set=new Set([stateCode(parse(row?.data).address?.state)].filter(Boolean));
for(const r of await all('SELECT DISTINCT state FROM org_coverage WHERE company_id=? AND state IS NOT NULL',companyId))if(r.state)set.add(r.state);
for(const r of await all('SELECT DISTINCT state FROM org_offices WHERE company_id=? AND state IS NOT NULL',companyId).catch(()=>[]))if(r.state)set.add(stateCode(r.state));
return[...set].filter(Boolean);
}
async function responseMedian(where,...args){
const rows=await all(`SELECT i.created_at,i.responded_at FROM inquiries i ${where} AND i.responded_at IS NOT NULL AND i.created_at>? LIMIT 2000`,...args,isoDaysAgo(180));
return{median:median(rows.map(r=>minutesBetween(r.created_at,r.responded_at))),n:rows.length};
}
async function firmResponsiveness(companyId){
try{
await ensureInquiryColumns();
const{median:m,n}=await responseMedian('WHERE i.company_id = ?',companyId);
if(m==null||n<3)return null;
const label=m<=60?'Usually replies within an hour':m<=6*60?`Usually replies within ${Math.ceil(m/60)} hours`:m<=1440?'Usually replies within a day':`Usually replies within ${Math.ceil(m/1440)} days`;
return{medianMinutes:m,label};
}catch{return null;}
}
async function ownerInsights(me,companyId){
const caps=await firmCaps(me,companyId);
if(!caps)return fail('You do not manage this firm.',403);
await ensureOwnerTables();
const firm=await one('SELECT id,data,owner_id FROM companies WHERE id=?',companyId);
if(!firm)return fail('Firm not found',404);
const d=parse(firm.data);
const out={};
const t=now();
if(caps.includes('stats')){
const sum=async(from,to)=>(await one(`SELECT COALESCE(SUM(profile_views),0)AS pv,COALESCE(SUM(job_views),0)AS jv,COALESCE(SUM(apply_clicks),0)AS ac,COALESCE(SUM(leads),0)AS l,COALESCE(SUM(quotes),0)AS qu FROM firm_stats WHERE company_id=? AND day>=? AND day<?`,companyId,from,to))||{};
const day=n=>isoDaysAgo(n).slice(0,10);
const tomorrow=new Date(Date.now()+864e5).toISOString().slice(0,10);
const[cur,prev]=await Promise.all([sum(day(29),tomorrow),sum(day(59),day(29))]);
const shape=s=>({profileViews:s.pv||0,jobViews:s.jv||0,applyClicks:s.ac||0,leads:s.l||0,quotes:s.qu||0});
out.numbers={...shape(cur),prev:shape(prev)};
}
if(caps.includes('inquiries')){
const rows=await all('SELECT id,reference,status,project_type,value_cents,follow_up_at,created_at,updated_at,responded_at FROM inquiries WHERE company_id=?',companyId);
const pipeline={received:0,acknowledged:0,needs_info:0,quote_sent:0,site_visit:0,won:0,lost:0,closed:0,withdrawn:0};
for(const r of rows){const s=inqStatus(r.status);if(s in pipeline)pipeline[s]++;}
out.pipeline=pipeline;
const won=rows.filter(r=>r.status==='won');
const yearAgo=isoDaysAgo(365);
const openQuoted=await all(`SELECT q.inquiry_id,q.total_cents FROM inquiry_quotes q JOIN inquiries i ON i.id=q.inquiry_id WHERE q.company_id=? AND q.status='sent' AND(q.valid_until IS NULL OR q.valid_until>?)AND i.status IN('quote_sent','site_visit','needs_info','acknowledged')`,companyId,t);
const latest=new Map();for(const x of openQuoted)latest.set(x.inquiry_id,x.total_cents);
out.roi={wonCount:won.length,wonValue:dollars(won.reduce((s,r)=>s+(r.value_cents||0),0))||0,
wonCount365:won.filter(r=>(r.updated_at||'')>yearAgo).length,wonValue365:dollars(won.filter(r=>(r.updated_at||'')>yearAgo).reduce((s,r)=>s+(r.value_cents||0),0))||0,
openQuotedValue:dollars([...latest.values()].reduce((s,c)=>s+c,0))||0};
const states=await firmStates(companyId);
const mine=await responseMedian('WHERE i.company_id = ?',companyId);
const st=states[0]||null;
const area=st?await responseMedian("JOIN companies c ON c.id = i.company_id WHERE json_extract(c.data, '$.address.state') = ?",st):{median:null};
out.response={medianMinutes:mine.median,sampleSize:mine.n,stateMedianMinutes:area.median,state:st};
const offers=await all(`SELECT o.status,r.status AS request_status,r.claimed_company_id,r.created_at,r.claimed_at FROM scout_offers o JOIN scout_requests r ON r.id=o.request_id WHERE o.company_id=? AND o.created_at>? AND(o.visible_at IS NULL OR o.notified_at IS NOT NULL OR o.status='head_start')`,companyId,isoDaysAgo(30));
const headStartLost=offers.filter(o=>o.status==='head_start').length;
offers.splice(0,offers.length,...offers.filter(o=>o.status!=='head_start'));
const lost=offers.filter(o=>o.claimed_company_id&&o.claimed_company_id!==companyId);
out.scout={offered:offers.length,headStartLost,claimed:offers.filter(o=>o.claimed_company_id===companyId).length,lostToOthers:lost.length,
passed:offers.filter(o=>o.status==='passed').length,expired:offers.filter(o=>o.request_status==='expired').length,
winnerMedianMinutes:median(lost.map(o=>minutesBetween(o.created_at,o.claimed_at)))};
const soon=new Date(Date.now()+7*864e5).toISOString();
out.followUps=rows.filter(r=>r.follow_up_at&&r.follow_up_at<=soon&&OPEN_STAGES.includes(r.status))
.sort((a,b)=>a.follow_up_at.localeCompare(b.follow_up_at)).slice(0,10)
.map(r=>({inquiryId:r.id,reference:r.reference,projectLabel:PROPERTY_PROJECTS[r.project_type]?.label||r.project_type||'Survey',followUpAt:r.follow_up_at,overdue:r.follow_up_at<t}));
}
const rev=await one(`SELECT COUNT(*)AS n,AVG(rating)AS avg,SUM(CASE WHEN created_at>? THEN 1 ELSE 0 END)AS recent FROM reviews WHERE company_id=? AND status='published'`,isoDaysAgo(30),companyId);
out.reviews={count:rev?.n||0,average:rev?.avg?Math.round(rev.avg*10)/10:null,last30:rev?.recent||0};
out.demand=await uncoveredDemand(companyId);
if(Number.isFinite(d.location?.lat)&&Number.isFinite(d.location?.lng))out.home={lat:d.location.lat,lng:d.location.lng};
const[cov,creds,alert]=await Promise.all([
one('SELECT COUNT(*)AS n FROM org_coverage WHERE company_id=?',companyId),
one("SELECT COUNT(*)AS n FROM org_credentials WHERE company_id=? AND status!='rejected'",companyId),
one("SELECT 1 AS x FROM owner_alerts WHERE company_id=? AND user_id=? AND email IS NOT NULL AND email!='' AND(scout_email=1 OR quote_email=1)",companyId,me.id),
]);
const steps=[
{key:'profile',label:'Add a description and phone number',done:!!(clean(d.description)&&clean(d.phone)),tab:'profile'},
{key:'coverage',label:'Set the areas you cover',done:(cov?.n||0)>0,tab:'areas'},
{key:'quotes',label:'Turn on quote requests',done:!!d.quotes?.enabled,tab:'leads'},
{key:'credentials',label:'Add your firm licence',done:(creds?.n||0)>0,tab:'credentials'},
{key:'alerts',label:'Get lead alerts by email',done:!!alert,tab:'home'},
{key:'review',label:'Get your first review',done:out.reviews.count>0,tab:'reviews'},
];
out.gettingStarted={score:Math.round((steps.filter(s=>s.done).length/steps.length)*100),steps};
const interest=await all("SELECT type,created_at FROM partner_applications WHERE kind='pro' AND json_extract(details,'$.companyId')=? ORDER BY created_at DESC",companyId);
const live=(await livePlans([companyId])).get(companyId)||new Set();
out.plan={name:live.has('pro')?'pro':'free',featured:live.has('featured'),interest:interest.map(r=>({plan:r.type,at:r.created_at}))};
return ok(out);
}
async function uncoveredDemand(companyId){
const states=await firmStates(companyId);
if(!states.length)return[];
const cov=await all('SELECT kind,state,county FROM org_coverage WHERE company_id=?',companyId);
const wholeState=new Set(cov.filter(c=>c.kind==='state').map(c=>c.state));
const counties=new Set(cov.filter(c=>c.county).map(c=>`${c.state}|${String(c.county).toLowerCase().replace(/\s+county$/,'')}`));
const since=isoDaysAgo(90);
const marks=states.map(()=>'?').join(',');
const rows=[
...await all(`SELECT site FROM scout_requests WHERE created_at>? AND json_extract(site,'$.state')IN(${marks})`,since,...states),
...await all(`SELECT site FROM inquiries WHERE created_at>? AND company_id!=? AND json_extract(site,'$.state')IN(${marks})`,since,companyId,...states),
];
const tally=new Map();
for(const r of rows){
const s=parse(r.site);const county=clean(s.county,80).replace(/\s+county$/i,'');
if(!county||wholeState.has(s.state)||counties.has(`${s.state}|${county.toLowerCase()}`))continue;
const k=`${s.state}|${county}`;tally.set(k,(tally.get(k)||0)+1);
}
const top=[...tally.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([k,n])=>{const[state,county]=k.split('|');return{state,county,requests:n};});
for(const x of top){
const g=await one("SELECT AVG(lat)AS lat,AVG(lng)AS lng FROM geo_places WHERE state=? AND lower(replace(county,' County',''))=lower(?)AND lat IS NOT NULL",x.state,x.county).catch(()=>null);
if(Number.isFinite(g?.lat)&&Number.isFinite(g?.lng)){x.lat=Math.round(g.lat*1e4)/1e4;x.lng=Math.round(g.lng*1e4)/1e4;}
}
return top;
}
async function ownerAlerts(me,companyId,body=null){
const caps=await firmCaps(me,companyId);
if(!caps||!(caps.includes('inquiries')||caps.includes('stats')||caps.includes('applicants')))return fail('You do not manage this firm.',403);
await ensureOwnerTables();
const canEditAutoReply=caps.includes('leads');
const firm=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!firm)return fail('Firm not found',404);
const d=parse(firm.data);
if(body){
const email=clean(body.email,200);
if(email&&!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email))return fail('Check the email address.');
const prev=await one('SELECT*FROM owner_alerts WHERE company_id=? AND user_id=?',companyId,me.id);
const flag=(k,col,dflt)=>(body[k]===undefined?(prev?prev[col]:dflt):body[k]?1:0);
await run(`INSERT INTO owner_alerts(company_id,user_id,email,scout_email,quote_email,digest,updated_at)VALUES(?,?,?,?,?,?,?)ON CONFLICT(company_id,user_id)DO UPDATE SET email=excluded.email,scout_email=excluded.scout_email,quote_email=excluded.quote_email,digest=excluded.digest,updated_at=excluded.updated_at`,
companyId,me.id,body.email===undefined?prev?.email||null:email||null,flag('scoutEmail','scout_email',0),flag('quoteEmail','quote_email',0),flag('digest','digest',1),now());
if(body.smsScout!==undefined||body.smsQuote!==undefined)
await run('UPDATE owner_alerts SET sms_scout=?,sms_quote=? WHERE company_id=? AND user_id=?',body.smsScout?1:0,body.smsQuote?1:0,companyId,me.id);
if(body.phone==='')await run('UPDATE owner_alerts SET phone=NULL,phone_verified_at=NULL,sms_scout=0,sms_quote=0,sms_code=NULL WHERE company_id=? AND user_id=?',companyId,me.id);
if(body.autoReply!==undefined){
if(!canEditAutoReply)return fail('Only owners and managers can change the automatic reply.',403);
const text=clean(body.autoReply,1000);
if(text!==(d.autoReply||'')){
d.autoReply=text;
await run('UPDATE companies SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),companyId);
await audit(me,'quotes.auto_reply','firm',companyId,text?'set':'cleared');
}
}
}
const row=await one('SELECT*FROM owner_alerts WHERE company_id=? AND user_id=?',companyId,me.id);
const keys=await apiKeys();
return ok({email:row?.email||'',scoutEmail:!!row?.scout_email,quoteEmail:!!row?.quote_email,digest:row?!!row.digest:true,
autoReply:d.autoReply||'',canEditAutoReply,emailAvailable:!!(keys.resendKey&&keys.emailFrom),
phone:row?.phone||'',phoneVerified:!!row?.phone_verified_at,smsScout:!!row?.sms_scout,smsQuote:!!row?.sms_quote,
smsAvailable:smsReady(keys),isPro:(await proFirms([companyId])).has(companyId)});
}
async function inquiryForFirm(me,id){
await ensureOwnerTables();
const r=await one('SELECT*FROM inquiries WHERE id=?',id);
if(!r)return{error:fail('Not found',404)};
if(!(await inquiryAccess(me,r)))return{error:fail('Only people with quote access for this office can work on this request.',403)};
return{r};
}
async function updatePipeline(me,id,body){
const{r,error}=await inquiryForFirm(me,id);
if(error)return error;
const st=[],t=now();
const note=clean(body.note,2000);
if(note)st.push(q('INSERT INTO inquiry_notes(id,inquiry_id,company_id,user_id,username,text,created_at)VALUES(?,?,?,?,?,?,?)',uid('note'),id,r.company_id,me.id,me.username,note,t));
if(body.value!==undefined){
const c=body.value===null||body.value===''?null:cents(body.value);
if(body.value!==null&&body.value!==''&&c==null)return fail('Enter the job value in dollars.');
st.push(q('UPDATE inquiries SET value_cents=? WHERE id=?',c,id));
}
if(body.followUpAt!==undefined){
const f=body.followUpAt?clean(body.followUpAt,40):null;
if(f&&Number.isNaN(Date.parse(f)))return fail('Choose a valid follow-up date.');
st.push(q('UPDATE inquiries SET follow_up_at=? WHERE id=?',f?new Date(f).toISOString():null,id));
}
if(!st.length)return fail('Nothing to update.');
await ENV.DB.batch(st);
const fresh=await one('SELECT*FROM inquiries WHERE id=?',id);
return ok({inquiry:{id,...pipelineFields(fresh,await pipelineExtras(r.company_id,[id]))}});
}
async function sendQuote(me,id,body){
const{r,error}=await inquiryForFirm(me,id);
if(error)return error;
const cur=inqStatus(r.status);
if(cur!=='quote_sent'&&!(INQUIRY_FLOW[cur]||[]).includes('quote_sent'))return fail(`A request that is “${INQUIRY_LABELS[cur]||cur}” cannot get a new quote.`,409);
const items=(Array.isArray(body.items)?body.items:[]).slice(0,20).map(x=>({label:clean(x?.label,120),amount:cents(x?.amount)}));
if(!items.length||items.some(x=>!x.label||x.amount==null))return fail('Each line needs a description and an amount in dollars.');
const total=items.reduce((s,x)=>s+x.amount,0);
if(total<=0)return fail('The quote total must be more than $0.');
const days=[7,14,30,60,90].includes(Number(body.validDays))?Number(body.validDays):30;
const t=now(),qid=uid('quote');
const validUntil=new Date(Date.now()+days*864e5).toISOString();
const firmName=parse((await one('SELECT data FROM companies WHERE id=?',r.company_id))?.data).name||'The firm';
const totalLabel=`$${(total/100).toLocaleString('en-US',{minimumFractionDigits:total%100?2:0})}`;
const st=[
q("UPDATE inquiry_quotes SET status='expired' WHERE inquiry_id=? AND status='sent'",id),
q('INSERT INTO inquiry_quotes(id,inquiry_id,company_id,user_id,items,total_cents,note,valid_until,status,created_at)VALUES(?,?,?,?,?,?,?,?,?,?)',
qid,id,r.company_id,me.id,JSON.stringify(items.map(x=>({label:x.label,amount:x.amount/100}))),total,clean(body.note,2000),validUntil,'sent',t),
q('UPDATE inquiries SET status=?,updated_at=?,responded_at=COALESCE(responded_at,?)WHERE id=?','quote_sent',t,t,id),
q("INSERT INTO inquiry_events(id,inquiry_id,user_id,kind,from_status,to_status,message,created_at)VALUES(?,?,?,'status',?,'quote_sent',?,?)",uid('iev'),id,me.id,cur,`Quote sent: ${totalLabel}`,t),
outboxStmt(`quote:${qid}`,r.user_id,'inquiry_update',`${firmName} sent you a quote: ${totalLabel}`,`For ${r.reference}. Open My requests to accept or decline it.`,'/?mode=requests',t),
];
await ENV.DB.batch(st);
await later(deliverOutbox());
return ok({quote:quoteOut(await one('SELECT*FROM inquiry_quotes WHERE id=?',qid))});
}
async function respondToQuote(me,quoteId,body){
if(!me.id)return fail('Sign in first.',401);
await ensureOwnerTables();
const x=await one('SELECT*FROM inquiry_quotes WHERE id=?',quoteId);
if(!x)return fail('Quote not found',404);
const r=await one('SELECT*FROM inquiries WHERE id=?',x.inquiry_id);
if(!r||r.user_id!==me.id)return fail('Not allowed',403);
if(x.status!=='sent')return fail(`This quote was already ${x.status}.`,409);
if(x.valid_until&&x.valid_until<now()){await run("UPDATE inquiry_quotes SET status='expired' WHERE id=?",quoteId);return fail('This quote has expired. Ask the firm for a new one.',409);}
const accept=body.accept===true;
const cur=inqStatus(r.status);
if(accept&&['won','closed','withdrawn'].includes(cur))return fail('This request is already closed.',409);
const t=now();
const totalLabel=`$${(x.total_cents/100).toLocaleString('en-US',{minimumFractionDigits:x.total_cents%100?2:0})}`;
const st=[q("UPDATE inquiry_quotes SET status=?,responded_at=? WHERE id=? AND status='sent'",accept?'accepted':'declined',t,quoteId)];
if(accept){
st.push(q("UPDATE inquiries SET status='won',value_cents=?,firm_unread=1,updated_at=? WHERE id=?",x.total_cents,t,r.id));
st.push(q("INSERT INTO inquiry_events(id,inquiry_id,user_id,kind,from_status,to_status,message,created_at)VALUES(?,?,?,'status',?,'won',?,?)",uid('iev'),r.id,me.id,cur,`Quote accepted: ${totalLabel}`,t));
}else{
st.push(q("UPDATE inquiries SET firm_unread=1,updated_at=? WHERE id=?",t,r.id));
st.push(q("INSERT INTO inquiry_events(id,inquiry_id,user_id,kind,message,created_at)VALUES(?,?,?,'requester_message',?,?)",uid('iev'),r.id,me.id,`Declined the ${totalLabel} quote`,t));
}
for(const p of await inquiryRecipients(r.company_id))
st.push(outboxStmt(`quote-${accept?'accepted':'declined'}:${quoteId}:${p.user_id}`,p.user_id,'inquiry',`${accept?'Quote accepted':'Quote declined'}: ${r.reference} (${totalLabel})`,
accept?'The customer accepted your quote. It is marked Won in Leads.':'The customer declined your quote.',`/?mode=org&firm=${encodeURIComponent(r.company_id)}&tab=leads`,t));
await ENV.DB.batch(st);
await later(deliverOutbox());
return ok({quote:quoteOut(await one('SELECT*FROM inquiry_quotes WHERE id=?',quoteId))});
}
async function requestReview(me,id){
const{r,error}=await inquiryForFirm(me,id);
if(error)return error;
if(inqStatus(r.status)!=='won')return fail('Ask for a review once the job is marked Won.',409);
if(r.review_requested_at)return fail('You already asked this customer for a review.',409);
if(await one('SELECT 1 AS x FROM reviews WHERE company_id=? AND user_id=?',r.company_id,r.user_id))return fail('This customer already reviewed your firm.',409);
const firm=await companyOwner(r.company_id);
const t=now();
await ENV.DB.batch([
q('UPDATE inquiries SET review_requested_at=? WHERE id=?',t,id),
outboxStmt(`review-request:${id}`,r.user_id,'review_request',`How did ${firm.name} do?`,`They'd value a short review of your survey (${r.reference}).`,
`/?company=${encodeURIComponent(firm.slug||r.company_id)}&review=1`,t),
]);
await later(deliverOutbox());
return ok({requestedAt:t});
}
async function firmClients(me,companyId,url){
if(!(await inquiryMember(me,companyId)))return fail('Only people with quote access at this firm can see its clients.',403);
await ensureOwnerTables();
const scope=await officeScope(me,companyId);
const rows=(await all('SELECT*FROM inquiries WHERE company_id=? ORDER BY created_at DESC LIMIT 2000',companyId))
.filter(r=>!scope||(r.office_id&&scope.has(r.office_id))||r.assigned_to===me.id);
const map=new Map();
for(const r of rows){
const c=parse(r.contact);
const key=(c.email||'').toLowerCase()||(c.phone||'').replace(/\D/g,'')||`user:${r.user_id}`;
const e=map.get(key)||{key,name:c.name||'',email:c.email||'',phone:c.phone||'',requests:0,won:0,wonValue:0,lastAt:r.created_at,lastStatus:inqStatus(r.status),lastReference:r.reference};
e.requests++;
if(r.status==='won'){e.won++;e.wonValue+=(r.value_cents||0)/100;}
if(!e.name&&c.name)e.name=c.name;
map.set(key,e);
}
const clients=[...map.values()];
if(url.searchParams.get('format')==='csv'){
const cell=v=>{const s=String(v??'');return/[",\n]|^[=+\-@]/.test(s)?`"${s.replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')}"`:s;};
const csv=[['Name','Email','Phone','Requests','Won','Won value (USD)','Last request','Last status','Last reference'],
...clients.map(c=>[c.name,c.email,c.phone,c.requests,c.won,c.wonValue,c.lastAt?.slice(0,10),c.lastStatus,c.lastReference])].map(row=>row.map(cell).join(',')).join('\n');
return new Response(csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="surveyor-scout-clients.csv"','Cache-Control':'no-store'}});
}
return ok({clients});
}
async function firmCrewList(me,companyId){
const caps=await firmCaps(me,companyId);
if(!caps)return fail('You do not manage this firm.',403);
const rows=await all(`SELECT f.user_id,f.username,f.title,f.created_at,EXISTS(SELECT 1 FROM company_members m WHERE m.company_id=f.company_id AND m.user_id=f.user_id AND m.removed_at IS NULL)AS seat FROM firm_crew f WHERE f.company_id=? ORDER BY f.created_at DESC LIMIT 500`,companyId);
return ok({crew:rows.map(r=>({userId:r.user_id,username:r.username||'',title:r.title||null,since:r.created_at,hasSeat:!!r.seat}))});
}
async function removeFirmCrew(me,companyId,userId){
if(!(await canManage(me,companyId,'team')))return fail('Only the owner can remove crew listings.',403);
const row=await one('SELECT username FROM firm_crew WHERE company_id=? AND user_id=?',companyId,userId);
if(!row)return NF();
await run('DELETE FROM firm_crew WHERE company_id=? AND user_id=?',companyId,userId);
await audit(me,'crew.remove','firm',companyId,`@${row.username||userId}`);
return ok({success:true});
}
async function planInterest(me,companyId,body){
if(!(await canManage(me,companyId,'stats')))return fail('Only owners and managers can join a plan waiting list.',403);
const plan=body.plan==='featured'?'featured':body.plan==='pro'?'pro':null;
if(!plan)return fail('Choose a plan.');
const email=clean(body.email,200).toLowerCase();
if(!PARTNER_EMAIL.test(email))return fail('Please enter a valid email address.');
const firm=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!firm)return fail('Firm not found',404);
const d=parse(firm.data);
const t=now();
const details={companyId,companyName:d.name||'',plan,area:clean(body.area,120),note:clean(body.note,1000)};
await run(`INSERT INTO partner_applications(id,kind,type,user_id,username,name,email,company,website,phone,state,details,status,created_at,updated_at)VALUES(?,'pro',?,?,?,?,?,?,?,?,?,?,'new',?,?)ON CONFLICT(kind,type,email)DO UPDATE SET details=excluded.details,company=excluded.company,name=COALESCE(NULLIF(excluded.name,''),name),updated_at=excluded.updated_at`,
uid('pro'),plan,me.id,me.username,clean(body.name,120),email,d.name||'',d.website||'',d.phone||'',stateCode(d.address?.state)||'',JSON.stringify(details),t,t);
const position=(await one("SELECT COUNT(*)AS n FROM partner_applications WHERE kind='pro' AND type=?",plan)).n;
return ok({success:true,position});
}
async function firmBadge(file){
const key=decodeURIComponent(String(file||'')).replace(/\.svg$/i,'');
const row=await resolveCompanyRow(key);
if(!row)return new Response('Not found',{status:404});
const d=parse(row.data);
const rev=await one("SELECT COUNT(*)AS n,AVG(rating)AS avg FROM reviews WHERE company_id=? AND status='published'",row.id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const top=row.owner_id||row.is_verified?'Verified on Surveyor Scout':'Listed on Surveyor Scout';
const sub=rev?.n?`★ ${(Math.round(rev.avg*10)/10).toFixed(1)} · ${rev.n} review${rev.n===1?'':'s'}`:esc(String(d.name||'').slice(0,34));
const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="220" height="48" viewBox="0 0 220 48" role="img" aria-label="${esc(top)}">
<rect width="220" height="48" rx="10" fill="#111827" stroke="#ff9900" stroke-width="2"/>
<circle cx="24" cy="24" r="13" fill="#ff9900"/><path d="M17.5 24.5l4.5 4.5 8.5-9" fill="none" stroke="#111827" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<text x="46" y="21" font-family="Segoe UI,Helvetica,Arial,sans-serif" font-size="12.5" font-weight="700" fill="#ffffff">${esc(top)}</text>
<text x="46" y="37" font-family="Segoe UI,Helvetica,Arial,sans-serif" font-size="11.5" fill="#fbbf24">${sub}</text></svg>`;
return new Response(svg,{headers:{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'public, max-age=3600','Access-Control-Allow-Origin':'*'}});
}
async function ownerDigests(limit=25){
await ensureOwnerTables();
const weekAgo=isoDaysAgo(7),t=now();
const owners=await all(`SELECT c.id AS company_id,c.owner_id AS user_id FROM companies c WHERE c.owner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM owner_alerts a WHERE a.company_id=c.id AND a.user_id=c.owner_id AND(a.digest=0 OR a.last_digest_at>?))LIMIT ?`,weekAgo,limit);
const members=await all(`SELECT company_id,user_id FROM owner_alerts WHERE digest=1 AND(last_digest_at IS NULL OR last_digest_at<?)LIMIT ?`,weekAgo,limit);
const seen=new Set();let sent=0;
for(const x of[...owners,...members]){
const k=`${x.company_id}|${x.user_id}`;if(seen.has(k))continue;seen.add(k);
const[inq,open,scout,views,revs,alert,firm]=await Promise.all([
one('SELECT COUNT(*)AS n FROM inquiries WHERE company_id=? AND created_at>?',x.company_id,weekAgo),
one("SELECT COUNT(*)AS n FROM inquiries WHERE company_id=? AND status IN('received','new')",x.company_id),
one(`SELECT COUNT(*)AS n,SUM(CASE WHEN r.claimed_company_id=o.company_id THEN 1 ELSE 0 END)AS won FROM scout_offers o JOIN scout_requests r ON r.id=o.request_id WHERE o.company_id=? AND o.created_at>? AND(o.visible_at IS NULL OR o.notified_at IS NOT NULL)`,x.company_id,weekAgo),
one('SELECT COALESCE(SUM(profile_views),0)AS n FROM firm_stats WHERE company_id=? AND day>=?',x.company_id,weekAgo.slice(0,10)),
one("SELECT COUNT(*)AS n FROM reviews WHERE company_id=? AND status='published' AND created_at>?",x.company_id,weekAgo),
one('SELECT email,digest FROM owner_alerts WHERE company_id=? AND user_id=?',x.company_id,x.user_id),
one('SELECT data FROM companies WHERE id=?',x.company_id),
]);
await run(`INSERT INTO owner_alerts(company_id,user_id,digest,last_digest_at,updated_at)VALUES(?,?,1,?,?)ON CONFLICT(company_id,user_id)DO UPDATE SET last_digest_at=excluded.last_digest_at`,x.company_id,x.user_id,t,t);
const parts=[];
if(inq?.n)parts.push(`${inq.n} new quote request${inq.n===1?'':'s'}`);
if(scout?.n)parts.push(`${scout.n} Scout job${scout.n===1?'':'s'} near you (you claimed ${scout.won||0})`);
if(views?.n)parts.push(`${views.n} profile view${views.n===1?'':'s'}`);
if(revs?.n)parts.push(`${revs.n} new review${revs.n===1?'':'s'}`);
if(open?.n)parts.push(`${open.n} request${open.n===1?'':'s'} still waiting for a reply`);
if(!parts.length)continue;
const name=parse(firm?.data).name||'your firm';
const title=`Your week at ${name}`;
const body=`${parts.join(' · ')}.`;
const path=`/?mode=org&firm=${encodeURIComponent(x.company_id)}&tab=home`;
const stmts=[outboxStmt(`digest-owner:${x.company_id}:${x.user_id}:${t.slice(0,10)}`,x.user_id,'owner_digest',title,body,path,t)];
if(alert?.email)stmts.push(outboxStmt(`digest-owner-email:${x.company_id}:${x.user_id}:${t.slice(0,10)}`,x.user_id,'owner_email',title,JSON.stringify({to:alert.email,text:`${body}\n\nOpen your company hub: ${PUBLIC_BASE}${path}`}),path,t));
await ENV.DB.batch(stmts);
sent++;
}
if(sent)await deliverOutbox(40);
return sent;
}
async function adminOwnerHealth(me){
if(!me.isAdmin)return NA();
await ensureOwnerTables();
const firms=await all('SELECT id,data,owner_username FROM companies WHERE owner_id IS NOT NULL LIMIT 500');
const day=isoDaysAgo(1);
const inq=await all('SELECT company_id,status,created_at,responded_at,value_cents FROM inquiries');
const acts=await all('SELECT i.company_id,MAX(e.created_at)AS at FROM inquiry_events e JOIN inquiries i ON i.id=e.inquiry_id WHERE e.user_id!=i.user_id GROUP BY i.company_id');
const alerts=await all("SELECT DISTINCT company_id FROM owner_alerts WHERE email IS NOT NULL AND email!='' AND(scout_email=1 OR quote_email=1)");
const actMap=new Map(acts.map(a=>[a.company_id,a.at])),alertSet=new Set(alerts.map(a=>a.company_id));
const by=new Map();for(const r of inq)(by.get(r.company_id)||by.set(r.company_id,[]).get(r.company_id)).push(r);
const out=firms.map(f=>{
const d=parse(f.data),rows=by.get(f.id)||[];
const won=rows.filter(r=>r.status==='won');
return{id:f.id,name:d.name||'Firm',slug:d.slug||f.id,state:stateCode(d.address?.state)||'',ownerUsername:f.owner_username||'',lastActiveAt:actMap.get(f.id)||null,
openLeads:rows.filter(r=>OPEN_STAGES.includes(r.status)).length,overdueLeads:rows.filter(r=>['received','new'].includes(r.status)&&r.created_at<day).length,
medianResponseMinutes:median(rows.map(r=>minutesBetween(r.created_at,r.responded_at))),wonCount:won.length,wonValue:dollars(won.reduce((s,r)=>s+(r.value_cents||0),0))||0,
alertsOn:alertSet.has(f.id)};
}).sort((a,b)=>b.overdueLeads-a.overdueLeads||b.openLeads-a.openLeads);
const states=(await all(`SELECT json_extract(site,'$.state')AS state,COUNT(*)AS n,SUM(CASE WHEN status='expired' THEN 1 ELSE 0 END)AS unclaimed FROM scout_requests WHERE created_at>? GROUP BY 1 ORDER BY 2 DESC`,isoDaysAgo(90))).map(s=>({state:s.state||'?',scoutRequests:s.n,unclaimed:s.unclaimed||0,unclaimedShare:s.n?Math.round(((s.unclaimed||0)/s.n)*100)/100:0}));
const pi=await all("SELECT type,COUNT(*)AS n FROM partner_applications WHERE kind='pro' GROUP BY type");
return ok({firms:out,states,planInterest:{pro:pi.find(x=>x.type==='pro')?.n||0,featured:pi.find(x=>x.type==='featured')?.n||0}});
}
const PLAN_NAMES={pro:'Surveyor Scout Pro',featured:'Surveyor Scout Featured'};
const PLAN_DEFAULT_CENTS={pro:4900,featured:9900};
const PLAN_LIVE=['active','trialing','past_due'];
const HEAD_START_MIN=10;
const planCents=k=>({pro:Number(k.proPriceCents)||PLAN_DEFAULT_CENTS.pro,featured:Number(k.featuredPriceCents)||PLAN_DEFAULT_CENTS.featured});
const smsReady=k=>!!(k.twilioSid&&k.twilioToken&&k.twilioFrom);
const planGrace=()=>isoDaysAgo(2);
async function livePlans(companyIds){
const ids=[...new Set(companyIds.filter(Boolean))];
const out=new Map();
if(!ids.length)return out;
await ensureOwnerTables();
const rows=await all(`SELECT company_id,plan FROM firm_plans WHERE company_id IN(SELECT value FROM json_each(?))AND status IN('active','trialing','past_due')AND(current_period_end IS NULL OR current_period_end>?)`,JSON.stringify(ids),planGrace());
for(const r of rows)(out.get(r.company_id)||out.set(r.company_id,new Set()).get(r.company_id)).add(r.plan);
return out;
}
async function proFirms(companyIds){
const live=await livePlans(companyIds);
return new Set([...live.entries()].filter(([,s])=>s.has('pro')).map(([id])=>id));
}
function stripeForm(obj,prefix='',out=[]){
for(const[k,v]of Object.entries(obj)){
if(v==null||v==='')continue;
const key=prefix?`${prefix}[${k}]`:k;
if(typeof v==='object')stripeForm(v,key,out);else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
}
return out.join('&');
}
async function stripeApi(method,path,params=null,acct=null){
const k=await apiKeys();
if(!k.stripeKey)throw Object.assign(new Error('Payments are not set up yet.'),{status:503});
const form=params?stripeForm(params):'';
const res=await fetch(`https://api.stripe.com/v1/${path}${method==='GET'&&form?`?${form}`:''}`,{
method,headers:{Authorization:`Bearer ${k.stripeKey}`,...(acct?{'Stripe-Account':acct}:{}),...(method==='GET'?{}:{'Content-Type':'application/x-www-form-urlencoded'})},
body:method==='GET'?undefined:form});
const data=await res.json().catch(()=>({}));
if(!res.ok)throw Object.assign(new Error(data?.error?.message||`Stripe error ${res.status}`),{status:502});
return data;
}
const planBackUrl=companyId=>`${PUBLIC_BASE}/?mode=org&firm=${encodeURIComponent(companyId)}&tab=plan`;
function planOut(r){
if(!r)return null;
const live=PLAN_LIVE.includes(r.status)&&(!r.current_period_end||r.current_period_end>planGrace());
return{plan:r.plan,status:r.status,active:live,area:r.area||'',renewsAt:r.current_period_end||null,cancelAtPeriodEnd:!!r.cancel_at_period_end,
pastDue:r.status==='past_due',manageable:!!r.stripe_customer};
}
async function applySubscription(sub,fallback={}){
const md={...(fallback||{}),...(sub?.metadata||{})};
const companyId=md.companyId,plan=md.plan;
if(!sub?.id||!companyId||!PLAN_NAMES[plan])return null;
await ensureOwnerTables();
const firm=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!firm)return null;
const endSec=sub.current_period_end??sub.items?.data?.[0]?.current_period_end;
const end=endSec?new Date(endSec*1000).toISOString():null;
const t=now();
const customer=typeof sub.customer==='object'?sub.customer?.id:sub.customer;
const prev=await one('SELECT*FROM firm_plans WHERE company_id=? AND plan=?',companyId,plan);
if(prev?.stripe_subscription&&prev.stripe_subscription!==sub.id&&PLAN_LIVE.includes(prev.status)&&!PLAN_LIVE.includes(sub.status))return planOut(prev);
await run(`INSERT INTO firm_plans(company_id,plan,status,area,stripe_customer,stripe_subscription,current_period_end,cancel_at_period_end,started_by,checked_at,created_at,updated_at)VALUES(?,?,?,?,?,?,?,?,?,?,?,?)ON CONFLICT(company_id,plan)DO UPDATE SET status=excluded.status,area=COALESCE(NULLIF(excluded.area,''),area),stripe_customer=COALESCE(excluded.stripe_customer,stripe_customer),stripe_subscription=excluded.stripe_subscription,current_period_end=excluded.current_period_end,cancel_at_period_end=excluded.cancel_at_period_end,started_by=COALESCE(started_by,excluded.started_by),checked_at=excluded.checked_at,updated_at=excluded.updated_at`,
companyId,plan,String(sub.status||'incomplete'),clean(md.area,120),customer||null,sub.id,end,sub.cancel_at_period_end?1:0,md.userId||null,t,t,t);
const live=PLAN_LIVE.includes(sub.status);
if(plan==='featured'){
if(live&&end){
const until=new Date(Date.parse(end)+2*864e5).toISOString();
await run(`INSERT INTO company_flags(company_id,featured,featured_until,updated_at)VALUES(?,1,?,?)ON CONFLICT(company_id)DO UPDATE SET featured=1,featured_until=CASE WHEN company_flags.featured=1 AND company_flags.featured_until IS NULL THEN NULL WHEN company_flags.featured_until>excluded.featured_until THEN company_flags.featured_until ELSE excluded.featured_until END,updated_at=excluded.updated_at`,companyId,until,t);
}else if(!live){
await run('UPDATE company_flags SET featured_until=?,updated_at=? WHERE company_id=? AND featured=1 AND featured_until IS NOT NULL AND featured_until>?',end&&end>t?end:t,t,companyId,t);
}
await invalidateDirectory().catch(()=>{});
}
if(!prev||prev.status!==sub.status){
const name=parse(firm.data).name||'Your firm';
const msg=live&&!PLAN_LIVE.includes(prev?.status)?[`${name} is now on ${plan==='pro'?'Pro':'Featured'}`,plan==='pro'?`You get new Scout jobs ${HEAD_START_MIN} minutes before other firms.`:'Your listing is marked Featured.']
:sub.status==='past_due'?[`Payment failed for ${name}'s ${plan==='pro'?'Pro':'Featured'} plan`,'Update your card in the Plan tab to keep it.']
:!live&&PLAN_LIVE.includes(prev?.status)?[`${name}'s ${plan==='pro'?'Pro':'Featured'} plan has ended`,'You can restart it from the Plan tab.']:null;
const owner=await companyOwner(companyId);
if(msg&&owner.ownerId){
await run(`${OB}?,?,'owner_plan',NULL,?,?,?,'pending',0,?)`,
`plan:${sub.id}:${sub.status}`,owner.ownerId,msg[0],msg[1],`/?mode=org&firm=${encodeURIComponent(companyId)}&tab=plan`,t);
await later(deliverOutbox(10));
}
}
return planOut(await one('SELECT*FROM firm_plans WHERE company_id=? AND plan=?',companyId,plan));
}
async function firmPlanStatus(me,companyId,url){
const caps=await firmCaps(me,companyId);
if(!caps)return fail('You do not manage this firm.',403);
await ensureOwnerTables();
const k=await apiKeys();
let rows=await all('SELECT*FROM firm_plans WHERE company_id=?',companyId);
if(url?.searchParams.get('sync')==='1'&&k.stripeKey){
const stale=rows.filter(r=>r.stripe_subscription&&(!r.checked_at||r.checked_at<new Date(Date.now()-6e5).toISOString()));
for(const r of stale){try{await applySubscription(await stripeApi('GET',`subscriptions/${encodeURIComponent(r.stripe_subscription)}`),{companyId,plan:r.plan});}catch{}}
if(stale.length)rows=await all('SELECT*FROM firm_plans WHERE company_id=?',companyId);
}
const by=Object.fromEntries(rows.map(r=>[r.plan,planOut(r)]));
const cents=planCents(k);
const interest=await all("SELECT type FROM partner_applications WHERE kind='pro' AND json_extract(details,'$.companyId')=?",companyId);
return ok({pro:by.pro||null,featured:by.featured||null,prices:{pro:dollars(cents.pro),featured:dollars(cents.featured)},
checkoutAvailable:!!k.stripeKey,smsAvailable:smsReady(k),canChange:caps.includes('stats'),headStartMinutes:HEAD_START_MIN,
waitlist:[...new Set(interest.map(r=>r.type))]});
}
async function planCheckout(me,companyId,body){
if(!(await canManage(me,companyId,'stats')))return fail('Only owners and managers can change the plan.',403);
const plan=PLAN_NAMES[body.plan]?body.plan:null;
if(!plan)return fail('Choose a plan.');
await ensureOwnerTables();
const k=await apiKeys();
if(!k.stripeKey)return fail('Payments are not set up yet. Join the waiting list and we will email you.',503);
const firm=await one('SELECT data FROM companies WHERE id=?',companyId);
if(!firm)return fail('Firm not found',404);
const d=parse(firm.data);
const cur=planOut(await one('SELECT*FROM firm_plans WHERE company_id=? AND plan=?',companyId,plan));
const prevCustomer=(await one('SELECT stripe_customer FROM firm_plans WHERE company_id=? AND stripe_customer IS NOT NULL LIMIT 1',companyId))?.stripe_customer;
if(cur?.active)return fail(`${d.name||'This firm'} already has ${plan==='pro'?'Pro':'Featured'}. Manage it from the Plan tab.`,409);
if(cur?.status==='incomplete'||await one("SELECT 1 y FROM admin_log WHERE action='plan.checkout' AND target_id=? AND target_label=? AND created_at>?",companyId,plan,new Date(Date.now()-12e4).toISOString()))return fail('A checkout for this plan was just started. Finish it in the other tab, or try again in 2 minutes.',409);
if(plan==='featured'&&(await one("SELECT COUNT(*)n FROM firm_plans WHERE plan='featured' AND status IN('active','trialing','past_due')")).n>=9)return fail('All Featured spots are taken right now. Try again next month.',409);
const area=plan==='featured'?clean(body.area,120):'';
const email=clean(body.email,200);
const back=planBackUrl(companyId);
try{
const s=await stripeApi('POST','checkout/sessions',{
mode:'subscription',client_reference_id:companyId,success_url:`${back}&checkout={CHECKOUT_SESSION_ID}`,cancel_url:back,
line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:planCents(k)[plan],recurring:{interval:'month'},product_data:{name:`${PLAN_NAMES[plan]}: ${clean(d.name,80)||'firm'}`}}}],
metadata:{companyId,plan,area,userId:me.id},subscription_data:{metadata:{companyId,plan,area,userId:me.id}},allow_promotion_codes:'true',
...(prevCustomer?{customer:prevCustomer}:PARTNER_EMAIL.test(email)?{customer_email:email}:{}),
});
await audit(me,'plan.checkout','firm',companyId,plan,{area});
return ok({url:s.url,sessionId:s.id});
}catch(e){return fail(e.message||'Could not start checkout.',e.status===503?503:502);}
}
async function confirmCheckout(me,companyId,body){
if(!(await canManage(me,companyId,'stats')))return fail('You do not manage this firm.',403);
const id=clean(body.sessionId,200);
if(!/^cs_[A-Za-z0-9_]+$/.test(id))return fail('Unknown checkout.');
try{
const s=await stripeApi('GET',`checkout/sessions/${encodeURIComponent(id)}`,{expand:['subscription']});
if(s.client_reference_id!==companyId)return fail('This payment belongs to another company.',403);
if(s.status!=='complete'||!s.subscription)return fail('The payment has not finished yet.',409);
const sub=typeof s.subscription==='object'?s.subscription:await stripeApi('GET',`subscriptions/${encodeURIComponent(s.subscription)}`);
const plan=await applySubscription(sub,s.metadata);
return plan?ok({plan}):fail('Could not read this payment.',502);
}catch(e){return fail(e.message||'Could not check the payment.',502);}
}
async function billingPortal(me,companyId){
if(!(await canManage(me,companyId,'stats')))return fail('Only owners and managers can manage billing.',403);
await ensureOwnerTables();
const row=await one('SELECT stripe_customer FROM firm_plans WHERE company_id=? AND stripe_customer IS NOT NULL ORDER BY updated_at DESC LIMIT 1',companyId);
if(!row)return fail('No billing account yet.',404);
try{return ok({url:(await stripeApi('POST','billing_portal/sessions',{customer:row.stripe_customer,return_url:planBackUrl(companyId)})).url});}
catch(e){return fail(e.message||'Could not open billing.',502);}
}
const hex=buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function hmacHex(secret,text){
const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
return hex(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(text)));
}
function sameText(a,b){if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;}
async function stripeWebhook(request){
const k=await apiKeys();
if(!k.stripeWebhookSecret)return fail('Webhook not configured',503);
const raw=await request.text();
const sig=String(request.headers.get('stripe-signature')||'').split(',').map(p=>p.split('='));
const ts=sig.find(([name])=>name==='t')?.[1];
const v1=sig.filter(([name])=>name==='v1').map(([,v])=>v||'');
if(!ts||!v1.length||Math.abs(Date.now()/1000-Number(ts))>300)return fail('Bad signature',400);
const want=await hmacHex(k.stripeWebhookSecret,`${ts}.${raw}`);
if(!v1.some(v=>sameText(v,want)))return fail('Bad signature',400);
const evt=parse(raw,{});
const obj=evt?.data?.object||{};
if(evt.type==='checkout.session.completed'&&obj.mode==='subscription'&&obj.subscription)
await routeSubscription(await stripeApi('GET',`subscriptions/${encodeURIComponent(obj.subscription)}`),obj.metadata);
else{const sid=evt.type.startsWith('customer.subscription.')?obj.id:evt.type==='invoice.payment_failed'&&(obj.subscription||obj.parent?.subscription_details?.subscription);if(sid)await routeSubscription(await stripeApi('GET',`subscriptions/${encodeURIComponent(sid)}`));}
return ok({received:true});
}
async function syncDuePlans(limit=3){
const k=await apiKeys();
if(!k.stripeKey)return 0;
await ensureOwnerTables();
const rows=await all(`SELECT*FROM firm_plans WHERE stripe_subscription IS NOT NULL AND status IN('active','trialing','past_due')AND current_period_end<? AND(checked_at IS NULL OR checked_at<?)ORDER BY current_period_end LIMIT ?`,new Date(Date.now()+36e5).toISOString(),new Date(Date.now()-36e5).toISOString(),limit);
let n=0;
for(const r of rows){
try{await applySubscription(await stripeApi('GET',`subscriptions/${encodeURIComponent(r.stripe_subscription)}`),{companyId:r.company_id,plan:r.plan});n++;}
catch{await run('UPDATE firm_plans SET checked_at=? WHERE company_id=? AND plan=?',now(),r.company_id,r.plan);}
}
return n;
}
async function adminPlans(me){
if(!me.isAdmin)return NA();
await ensureOwnerTables();
const rows=await all('SELECT p.*,c.data FROM firm_plans p LEFT JOIN companies c ON c.id=p.company_id ORDER BY p.updated_at DESC LIMIT 200');
const k=await apiKeys();
return ok({plans:rows.map(r=>({companyId:r.company_id,name:parse(r.data).name||r.company_id,slug:parse(r.data).slug||r.company_id,...planOut(r)})),
prices:{pro:dollars(planCents(k).pro),featured:dollars(planCents(k).featured)}});
}
async function scoutOfferAlerts(r,companyId,t){
const site=parse(r.site);
const label=PROPERTY_PROJECTS[r.project_type]?.label||'Survey',area=[site.city||(site.county&&`${site.county} County`),site.state].filter(Boolean).join(', ');
const n=(await one('SELECT COUNT(*)AS n FROM scout_offers WHERE request_id=?',r.id))?.n||1;
const stmts=[];
for(const p of await inquiryRecipients(companyId))
stmts.push(scoutOutbox(`scout:${r.id}:${companyId}:${p.user_id}`,p.user_id,'scout_offer',`New job near you: ${label} in ${area}`,
`Sent to ${n} nearby firm${n>1?'s':''}. The first to claim it gets the customer's contact details.`,leadsPath(companyId),t));
stmts.push(...await alertEmailStmts(companyId,'scout',`scout:${r.id}:${companyId}`,`New job near you: ${label} in ${area}`,
`A customer needs a ${label.toLowerCase()} in ${area}. It went to ${n} nearby firm${n>1?'s':''}; the first to claim it gets the customer's contact details.`,
`${leadsPath(companyId)}&offer=${encodeURIComponent(r.id)}`,t));
return stmts;
}
async function releaseScoutHeadStarts(limit=6){
await ensureScoutTables();
const t=now();
const due=await all(`SELECT o.request_id,o.company_id FROM scout_offers o JOIN scout_requests r ON r.id=o.request_id WHERE o.notified_at IS NULL AND o.visible_at IS NOT NULL AND o.visible_at<=? AND o.status='sent' AND r.status='open' ORDER BY o.visible_at LIMIT ?`,t,limit);
let n=0;
for(const o of due){
const claimed=await run('UPDATE scout_offers SET notified_at=? WHERE request_id=? AND company_id=? AND notified_at IS NULL',t,o.request_id,o.company_id);
if(!claimed.meta?.changes)continue;
const r=await one('SELECT*FROM scout_requests WHERE id=?',o.request_id);
const stmts=await scoutOfferAlerts(r,o.company_id,t);
if(stmts.length)await ENV.DB.batch(stmts);
n++;
}
if(n)await later(deliverOutbox(20));
return n;
}
async function endHeadStartIfNoPro(requestId){
const proOpen=await one("SELECT COUNT(*)AS n FROM scout_offers WHERE request_id=? AND status='sent' AND visible_at IS NULL",requestId);
if(proOpen?.n)return;
const r=await run('UPDATE scout_offers SET visible_at=? WHERE request_id=? AND notified_at IS NULL AND visible_at IS NOT NULL AND visible_at>?',now(),requestId,now());
if(r.meta?.changes)await later(releaseScoutHeadStarts(10));
}
const PHONE_RE=/^\+[1-9]\d{7,14}$/;
const normPhone=s=>{const d=String(s||'').replace(/[^\d+]/g,'');if(!d)return'';if(d.startsWith('+'))return d;const n=d.replace(/\D/g,'');return n.length===10?`+1${n}`:n.length===11&&n[0]==='1'?`+${n}`:`+${n}`;};
async function sendSms(to,text){
const k=await apiKeys();
if(!smsReady(k))throw new Error('Text messages are not set up');
const res=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(k.twilioSid)}/Messages.json`,{
method:'POST',headers:{Authorization:`Basic ${btoa(`${k.twilioSid}:${k.twilioToken}`)}`,'Content-Type':'application/x-www-form-urlencoded'},
body:stripeForm({To:to,...(k.twilioFrom.startsWith('MG')?{MessagingServiceSid:k.twilioFrom}:{From:k.twilioFrom}),Body:String(text).slice(0,320)})});
if(!res.ok){const e=await res.json().catch(()=>({}));throw new Error(e?.message||`SMS HTTP ${res.status}`);}
return true;
}
async function smsAlertStmts(companyId,column,key,title,path,t){
try{
const k=await apiKeys();
if(!smsReady(k))return[];
const rows=await all(`SELECT user_id,phone FROM owner_alerts WHERE company_id=? AND ${column==='scout'?'sms_scout':'sms_quote'}=1 AND phone IS NOT NULL AND phone_verified_at IS NOT NULL`,companyId);
if(!rows.length||!(await proFirms([companyId])).has(companyId))return[];
return rows.map(r=>outboxStmt(`owner-sms:${key}:${r.user_id}`,r.user_id,'owner_sms',title,JSON.stringify({to:r.phone,text:`Surveyor Scout: ${title}. ${PUBLIC_BASE}${path}`}),path,t));
}catch{return[];}
}
async function phoneCode(me,companyId,body){
const caps=await firmCaps(me,companyId);
if(!caps||!(caps.includes('inquiries')||caps.includes('stats')))return fail('You do not manage this firm.',403);
await ensureOwnerTables();
const k=await apiKeys();
if(!smsReady(k))return fail('Text alerts are not set up on this site yet.',503);
if(!(await proFirms([companyId])).has(companyId))return fail('Text alerts come with Pro.',402);
const phone=normPhone(body.phone);
if(!PHONE_RE.test(phone))return fail('Enter a mobile number with its country code, like +1 512 555 0100.');
const prev=await one('SELECT*FROM owner_alerts WHERE company_id=? AND user_id=?',companyId,me.id);
const sentLog=parse(prev?.sms_codes_sent,[]).filter(x=>x>Date.now()-864e5);
if(sentLog.length>=5)return fail('Too many codes today. Try again tomorrow.',429);
if(sentLog.length&&Date.now()-sentLog[sentLog.length-1]<60000)return fail('Wait a minute before asking for another code.',429);
const code=String(100000+(crypto.getRandomValues(new Uint32Array(1))[0]%900000));
const t=now();
await run(`INSERT INTO owner_alerts(company_id,user_id,phone,phone_verified_at,sms_code,sms_code_expires,sms_code_tries,sms_codes_sent,updated_at)VALUES(?,?,?,NULL,?,?,0,?,?)ON CONFLICT(company_id,user_id)DO UPDATE SET phone=excluded.phone,phone_verified_at=CASE WHEN owner_alerts.phone=excluded.phone THEN owner_alerts.phone_verified_at ELSE NULL END,sms_code=excluded.sms_code,sms_code_expires=excluded.sms_code_expires,sms_code_tries=0,sms_codes_sent=excluded.sms_codes_sent,updated_at=excluded.updated_at`,
companyId,me.id,phone,await hmacHex(k.twilioToken,`${companyId}:${me.id}:${code}`),new Date(Date.now()+10*6e4).toISOString(),JSON.stringify([...sentLog,Date.now()]),t);
try{await sendSms(phone,`Your Surveyor Scout code is ${code}. It expires in 10 minutes.`);}
catch(e){return fail(`Could not send the text: ${e.message}`,502);}
return ok({sent:true,phone});
}
async function phoneVerify(me,companyId,body){
if(!(await firmCaps(me,companyId)))return fail('You do not manage this firm.',403);
await ensureOwnerTables();
const k=await apiKeys();
const row=await one('SELECT*FROM owner_alerts WHERE company_id=? AND user_id=?',companyId,me.id);
if(!row?.sms_code||!row.sms_code_expires||row.sms_code_expires<now())return fail('That code has expired. Send a new one.',410);
if((row.sms_code_tries||0)>=5)return fail('Too many tries. Send a new code.',429);
const code=String(body.code||'').replace(/\D/g,'');
if(!k.twilioToken||!sameText(await hmacHex(k.twilioToken,`${companyId}:${me.id}:${code}`),row.sms_code)){
await run('UPDATE owner_alerts SET sms_code_tries=sms_code_tries+1 WHERE company_id=? AND user_id=?',companyId,me.id);
return fail('That code is not right.');
}
await run(`UPDATE owner_alerts SET phone_verified_at=?,sms_code=NULL,sms_code_expires=NULL,sms_scout=CASE WHEN sms_scout=0 AND sms_quote=0 THEN 1 ELSE sms_scout END,sms_quote=CASE WHEN sms_scout=0 AND sms_quote=0 THEN 1 ELSE sms_quote END WHERE company_id=? AND user_id=?`,now(),companyId,me.id);
return ownerAlerts(me,companyId);
}
async function adminTestDelivery(me,kind,body){
if(!me.isAdmin)return NA();
const k=await apiKeys();
if(kind==='email'){
const to=clean(body.to,200);
if(!PARTNER_EMAIL.test(to))return fail('Enter an email address to send the test to.');
if(!k.resendKey||!k.emailFrom)return fail('Save the Resend key and sender email first.',409);
const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${k.resendKey}`,'Content-Type':'application/json'},
body:JSON.stringify({from:k.emailFrom,to:[to],subject:'Surveyor Scout test email',text:'Email delivery works. Owner alerts and weekly summaries will arrive like this.'})});
if(!res.ok){const e=await res.json().catch(()=>({}));return fail(`Resend said: ${e?.message||`HTTP ${res.status}`}`,502);}
return ok({sent:true});
}
const to=normPhone(body.to);
if(!PHONE_RE.test(to))return fail('Enter a mobile number with its country code.');
try{await sendSms(to,'Surveyor Scout test text: text alerts work.');return ok({sent:true});}
catch(e){return fail(`Twilio said: ${e.message}`,502);}
}
let ownerTickAt=0;
async function ownerTick(){
if(Date.now()-ownerTickAt<60000)return;
ownerTickAt=Date.now();
await releaseScoutHeadStarts(4);
const row=await one("SELECT value FROM kv_cache WHERE key='owner_tick'");
if(row&&Date.now()-Number(row.value)<6e5)return;
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('owner_tick',?,?)${KVU}`,String(Date.now()),now());
await syncDuePlans(2);
await ownerDigests(2);
}
const API_ORIGIN='https://h7eggk0pal4mop14xi4q.c.websim.com',JOB_SRC=['board','search','alert','email','share','www','google','feed','other'];
const $c=c=>`$${(c/100).toLocaleString('en-US',{minimumFractionDigits:c%100?2:0})}`;
let bizReady=null;
async function ensureBiz(){
if(bizReady===ENV.DB)return;
await ENV.DB.batch(['firm_pay(company_id TEXT PRIMARY KEY,user_id TEXT,acct TEXT,ready INTEGER DEFAULT 0,updated_at TEXT)',
'invoices(id TEXT PRIMARY KEY,company_id TEXT NOT NULL,inquiry_id TEXT NOT NULL,user_id TEXT,number TEXT,items TEXT,total_cents INTEGER NOT NULL,deposit_cents INTEGER DEFAULT 0,paid_cents INTEGER DEFAULT 0,status TEXT DEFAULT \'sent\',note TEXT,due_at TEXT,checkout TEXT,created_at TEXT,updated_at TEXT)',
'invoice_payments(id TEXT PRIMARY KEY,invoice_id TEXT NOT NULL,user_id TEXT,cents INTEGER NOT NULL,method TEXT,created_at TEXT)',
'cal_tokens(user_id TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,created_at TEXT)'].map(t=>q(`CREATE TABLE IF NOT EXISTS ${t}`)).concat(
q('CREATE INDEX IF NOT EXISTS invoices_co ON invoices(company_id,created_at)'),q('CREATE INDEX IF NOT EXISTS invoices_inq ON invoices(inquiry_id)')));
bizReady=ENV.DB;
}
const invDue=v=>v.status==='void'||v.status==='paid'?0:v.deposit_cents&&v.paid_cents<v.deposit_cents?v.deposit_cents-v.paid_cents:v.total_cents-v.paid_cents;
const invOut=v=>({id:v.id,number:v.number,inquiryId:v.inquiry_id,reference:v.reference,items:parse(v.items,[]),total:v.total_cents/100,deposit:v.deposit_cents/100,paid:v.paid_cents/100,
due:invDue(v)/100,dueAt:v.due_at,status:v.status,note:v.note||'',createdAt:v.created_at});
async function invPaid(v,cents,method,ref,by){
if(!(await run('INSERT OR IGNORE INTO invoice_payments VALUES(?,?,?,?,?,?)',ref,v.id,by,cents,method,now())).meta?.changes)return;
await run("UPDATE invoices SET paid_cents=paid_cents+?1,status=CASE WHEN paid_cents+?1>=total_cents THEN 'paid' ELSE 'partial' END,updated_at=?2 WHERE id=?3",cents,now(),v.id);
await notifyOwner(v.company_id,`Payment received: ${v.number}`,`${$c(cents)} ${method==='card'?'paid by card':'recorded'}.`,`invpay:${ref}`,by);
}
async function invCheck(v){
if(!v.checkout||!invDue(v))return;
const fp=await one('SELECT acct FROM firm_pay WHERE company_id=?',v.company_id);
const s=fp&&await stripeApi('GET',`checkout/sessions/${encodeURIComponent(v.checkout)}`,null,fp.acct).catch(()=>null);
if(s?.payment_status==='paid')await invPaid(v,s.amount_total,'card',s.id,null);
}
async function payouts(me,cid,start){
if(!(await canManage(me,cid,'ownership')))return fail('Only the owner can set up card payments.',403);
await ensureBiz();
let r=await one('SELECT*FROM firm_pay WHERE company_id=?',cid);
try{
if(r?.acct&&!r.ready&&(await stripeApi('GET',`accounts/${encodeURIComponent(r.acct)}`)).charges_enabled){await run('UPDATE firm_pay SET ready=1,updated_at=? WHERE company_id=?',now(),cid);r.ready=1;}
if(!start)return ok({connected:!!r?.acct,ready:!!r?.ready,feePct:+(await apiKeys()).platformFeePct||0});
if(!r?.acct){const a=await stripeApi('POST','accounts',{type:'standard',country:'US',metadata:{companyId:cid}});await run('INSERT OR REPLACE INTO firm_pay VALUES(?,?,?,0,?)',cid,me.id,a.id,now());r={acct:a.id};}
const back=`${PUBLIC_BASE}/?mode=org&firm=${encodeURIComponent(cid)}&tab=payments`;
return ok({url:(await stripeApi('POST','account_links',{account:r.acct,type:'account_onboarding',refresh_url:back,return_url:back})).url});
}catch(e){return fail(e.message,e.status===503?503:502);}
}
async function newInvoice(me,cid,b){
if(!(await inquiryMember(me,cid)))return fail('Only people with quote access can send invoices.',403);
await ensureBiz();await ensureOwnerTables();
const r=await one('SELECT*FROM inquiries WHERE id=? AND company_id=?',clean(b.inquiryId,80),cid);if(!r)return NF();
const qt=await one("SELECT*FROM inquiry_quotes WHERE inquiry_id=? AND status='accepted' ORDER BY created_at DESC LIMIT 1",r.id);
if(!qt)return fail('You can invoice once the client accepts a quote.',409);
if(await one("SELECT 1 y FROM invoices WHERE inquiry_id=? AND status!='void'",r.id))return fail('This job already has an invoice.',409);
const pct=Math.min(99,Math.max(0,Math.round(+b.depositPercent||0))),dep=Math.round(qt.total_cents*pct/100),id=uid('inv'),t=now();
const no=`INV-${t.slice(2,10).replace(/-/g,'')}-${id.slice(4,8).toUpperCase()}`,due=new Date(Date.now()+Math.min(90,Math.max(0,+b.dueDays||14))*864e5).toISOString();
await run('INSERT INTO invoices VALUES(?,?,?,?,?,?,?,?,0,?,?,?,NULL,?,?)',id,cid,r.id,me.id,no,qt.items,qt.total_cents,dep,'sent',clean(b.note,1000),due,t,t);
const firm=parse((await one('SELECT data FROM companies WHERE id=?',cid))?.data).name||'Your surveyor',em=parse(r.contact).email;
const line=`Total ${$c(qt.total_cents)}${dep?`, ${$c(dep)} deposit due now`:''}, due ${due.slice(0,10)}.`;
await notify([r.user_id],`Invoice ${no} from ${firm}`,`${line} Review and pay it under My requests.`,'/my-requests',`inv:${id}`);
if(em)await later(sendPartnerEmail(em,`Invoice ${no} from ${firm}`,`${firm} sent you an invoice for ${r.reference}. ${line}\n\nReview and pay: ${PUBLIC_BASE}/?mode=requests`,`inv-${id}`));
return ok({invoice:invOut(await one('SELECT*FROM invoices WHERE id=?',id))});
}
async function firmInvoices(me,cid){
if(!(await inquiryMember(me,cid)))return fail('Not allowed',403);
await ensureBiz();
const sql='SELECT v.*,i.reference FROM invoices v JOIN inquiries i ON i.id=v.inquiry_id WHERE v.company_id=? ORDER BY v.created_at DESC LIMIT 200',rows=await all(sql,cid);
const open=rows.filter(v=>v.checkout&&invDue(v)).slice(0,5);
for(const v of open)await invCheck(v);
return ok({invoices:(open.length?await all(sql,cid):rows).map(invOut)});
}
async function invoiceAction(me,id,b){
await ensureBiz();
const v=await one('SELECT v.*,i.user_id AS client FROM invoices v JOIN inquiries i ON i.id=v.inquiry_id WHERE v.id=?',id);if(!v)return NF();
const fresh=async()=>ok({invoice:invOut(await one('SELECT*FROM invoices WHERE id=?',id))});
if(b.action==='pay'||b.action==='check'){
if(!me.id||v.client!==me.id)return fail('Not allowed',403);
await invCheck(v);
const cur=await one('SELECT*FROM invoices WHERE id=?',id),due=invDue(cur);
if(b.action==='check'||!due)return fresh();
const fp=await one('SELECT acct FROM firm_pay WHERE company_id=? AND ready=1',v.company_id);
if(!fp)return fail("This firm doesn't take card payments here yet. Pay them directly; they'll mark the invoice paid.",409);
const fee=Math.round(due*(+(await apiKeys()).platformFeePct||0)/100);
try{
const s=await stripeApi('POST','checkout/sessions',{mode:'payment',success_url:`${PUBLIC_BASE}/?mode=requests&paid=${id}`,cancel_url:`${PUBLIC_BASE}/?mode=requests`,
line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:due,product_data:{name:`${cur.deposit_cents&&cur.paid_cents<cur.deposit_cents?'Deposit':'Payment'} · ${cur.number}`}}}],
payment_intent_data:{...(fee?{application_fee_amount:fee}:{}),metadata:{invoiceId:id}},metadata:{invoiceId:id}},fp.acct);
await run('UPDATE invoices SET checkout=? WHERE id=?',s.id,id);
return ok({url:s.url});
}catch(e){return fail(e.message,502);}
}
if(!(await inquiryMember(me,v.company_id)))return fail('Not allowed',403);
if(b.action==='void'){if(v.paid_cents)return fail('Refund the payments in Stripe before voiding.',409);await run("UPDATE invoices SET status='void',updated_at=? WHERE id=?",now(),id);}
else if(b.action==='mark_paid'){const c=Math.round(+b.amount*100)||invDue(v);if(!(c>0&&c<=v.total_cents-v.paid_cents))return fail('Enter an amount up to what is still owed.');await invPaid(v,c,'manual',uid('man'),me.id);}
else return fail('Unknown action.');
return fresh();
}
async function calFeed(token){
await ensureBiz();await ensureInquiryColumns();
const u=await one('SELECT user_id FROM cal_tokens WHERE token=?',String(token).replace(/\.ics$/,''));if(!u)return NF();
const me={id:u.user_id},ev=[],soon=isoDaysAgo(30);
for(const a of await all('SELECT id,data,interview_date FROM applications WHERE user_id=? AND interview_date>?',me.id,soon))
ev.push([`a${a.id}`,a.interview_date,60,`Interview: ${parse(a.data).jobTitle||'Surveying role'}`,parse(a.data).companyName]);
for(const{id:cid}of(await all('SELECT company_id AS id FROM company_members WHERE user_id=?1 AND removed_at IS NULL UNION SELECT id FROM companies WHERE owner_id=?1',me.id)).slice(0,10)){
const caps=ROLE_CAPABILITIES[(await membership(me,cid))?.role]||[],sc=await officeScope(me,cid);
if(caps.includes('inquiries')){
for(const r of await all('SELECT id,reference,project_type,follow_up_at,office_id,assigned_to FROM inquiries WHERE company_id=? AND follow_up_at>?',cid,soon))
if(!sc||sc.has(r.office_id)||r.assigned_to===me.id)ev.push([`f${r.id}`,r.follow_up_at,0,`Follow up: ${r.reference}`,PROPERTY_PROJECTS[r.project_type]?.label]);
for(const v of await all("SELECT id,number,due_at FROM invoices WHERE company_id=? AND status IN('sent','partial') AND due_at>?",cid,soon))ev.push([`i${v.id}`,v.due_at,0,`Invoice due: ${v.number}`]);
}
if(caps.includes('applicants'))for(const a of await all('SELECT id,data,interview_date FROM applications WHERE company_id=? AND interview_date>?',cid,soon))
ev.push([`c${a.id}`,a.interview_date,60,`Interview: ${parse(a.data).applicantName||'Candidate'} · ${parse(a.data).jobTitle||''}`]);
}
return new Response(ics('Surveyor Scout',ev,Date.now(),true),{headers:{'Content-Type':'text/calendar; charset=utf-8','Cache-Control':'private, max-age=900'}});
}
async function jobStats(me,cid,url){
if(!(await canManage(me,cid,'jobs')))return fail('Not allowed',403);
const days=Math.min(90,Math.max(7,+url.searchParams.get('days')||30)),since=isoDaysAgo(days);
const[jobs,clicks,apps]=await Promise.all([all('SELECT id,data FROM jobs WHERE company_id=?',cid),
all('SELECT d.job_id,d.kind,SUM(d.n)n FROM job_click_daily d JOIN jobs j ON j.id=d.job_id WHERE j.company_id=? AND d.day>=? GROUP BY d.job_id,d.kind',cid,since.slice(0,10)),
all("SELECT job_id,COUNT(*)n,SUM(status IN('Interviewing','Offer','Hired'))adv FROM applications WHERE company_id=? AND created_at>=? GROUP BY job_id",cid,since)]);
return ok({days,jobs:jobs.map(j=>{
const c=k=>clicks.filter(x=>x.job_id===j.id&&x.kind===k).reduce((a,x)=>a+x.n,0),a=apps.find(x=>x.job_id===j.id)||{},sources={};
for(const x of clicks)if(x.job_id===j.id&&x.kind.startsWith('v:'))sources[x.kind.slice(2)]=x.n;
return{id:j.id,title:parse(j.data).title,status:parse(j.data).status,views:c('view'),applyOpened:c('native_apply_opened')+c('external_apply_click'),applications:a.n||0,advanced:a.adv||0,sources};
}).sort((x,y)=>y.views-x.views||y.applications-x.applications)});
}
async function toolsResync(force,limit){
const out=[],rows=(await all("SELECT*FROM lnd WHERE kind='tool'")).filter(r=>force||!(parse(r.data).info?.checkedAt>isoDaysAgo(.25))).slice(0,limit);
for(const r of rows){
const d=parse(r.data),i={...d.info},t=now(),W=`https://api.websim.com/api/v1/projects/${encodeURIComponent(d.projectId)}`;
const get=async u=>{const x=await fetch(u,{headers:{accept:'application/json'},signal:AbortSignal.timeout(8e3)});if(x.status>=500)throw 0;return x.ok?x.json():null;};
let p;try{p=await get(W);p=p?.project||p;}catch{out.push({slug:r.slug,error:'Websim did not answer'});continue;}
const gone=!p?.id||!!p.deleted_at,latest=gone?i.latestVersion||d.version:+p.current_version||d.version,seen=i.latestVersion||d.version;
Object.assign(i,{checkedAt:t,unavailable:gone,latestVersion:latest});
let version=d.version;
if(!gone&&d.autoUpdate&&latest>version){
const f=(a=>(Array.isArray(a)?a:a?.assets||[]).map(x=>x.path))(await get(`${W}/revisions/${latest}/assets`).catch(()=>null));
if(f.includes(i.entry||'index.html')){version=latest;Object.assign(i,{fileCount:f.length,hasServer:f.includes('server.js')});}
}
const nd=JSON.stringify({...d,version,info:i});
await(version!==d.version?run('UPDATE lnd SET data=?,vers=?,at=? WHERE id=?',nd,JSON.stringify([{note:`Auto-updated to v${version}`,at:t,data:d},...parse(r.vers,[])].slice(0,30)),t,r.id):run('UPDATE lnd SET data=? WHERE id=?',nd,r.id));
if(gone&&!d.info?.unavailable||!gone&&latest>seen)await notify([...ADMIN_IDS],gone?`Tool source unavailable: ${d.title}`:`${d.title}: v${latest} is out`,
gone?`The Websim project behind /tool/${r.slug} is private or deleted.`:version===latest?`Auto-updated from v${d.version}. Roll back in Admin → Tools if needed.`:`Pinned to v${version}. Update it in Admin → Tools.`,'/admin/tools',`tool:${r.id}:${gone?'gone':latest}`);
out.push({slug:r.slug,version,latestVersion:latest,unavailable:gone,updated:version!==d.version});
}
return out;
}
async function bizRoute(me,m,url,body,at,getP){
if(at('/api/admin/tools/resync')&&m==='POST')return me.isAdmin?ok({tools:await toolsResync(true,15)}):NA();
if(at('/api/org/:id/payouts'))return m==='GET'?payouts(me,getP().id):m==='POST'?payouts(me,getP().id,1):undefined;
if(at('/api/org/:id/invoices'))return m==='GET'?firmInvoices(me,getP().id):m==='POST'?newInvoice(me,getP().id,body):undefined;
if(at('/api/invoices/:id')&&m==='POST')return invoiceAction(me,getP().id,body);
if(at('/api/org/:id/job-stats')&&m==='GET')return jobStats(me,getP().id,url);
if(at('/api/cal/:t')&&m==='GET')return calFeed(getP().t);
if(at('/api/admin/server-text'))return m==='GET'||m==='PUT'?adminServerText(me,m==='PUT'?body:null):undefined;
if(at('/api/me/calendar')&&(m==='GET'||m==='POST')){
if(!me.id)return NS();
await ensureBiz();
let r=await one('SELECT token FROM cal_tokens WHERE user_id=?',me.id);
if(!r||m==='POST'){r={token:crypto.randomUUID().replace(/-/g,'')+crypto.randomUUID().replace(/-/g,'')};await run('INSERT OR REPLACE INTO cal_tokens VALUES(?,?,?)',me.id,r.token,now());}
return ok({url:`${API_ORIGIN}/api/cal/${r.token}.ics`});
}
}
async function ownerHubRoute(me,m,url,body,at,getP){
if(at('/api/org/:id/insights')&&m==='GET')return ownerInsights(me,getP().id);
if(at('/api/org/:id/alerts'))return m==='GET'?ownerAlerts(me,getP().id):m==='PUT'?ownerAlerts(me,getP().id,body):undefined;
if(at('/api/org/:id/clients')&&m==='GET')return firmClients(me,getP().id,url);
if(at('/api/org/:id/crew')&&m==='GET')return firmCrewList(me,getP().id);
if(at('/api/org/:id/crew/:userId')&&m==='DELETE')return removeFirmCrew(me,getP().id,getP().userId);
if(at('/api/org/:id/plan-interest')&&m==='POST')return planInterest(me,getP().id,body);
if(at('/api/inquiries/:id/pipeline')&&m==='POST')return updatePipeline(me,getP().id,body);
if(at('/api/inquiries/:id/quote')&&m==='POST')return sendQuote(me,getP().id,body);
if(at('/api/inquiries/:id/review-request')&&m==='POST')return requestReview(me,getP().id);
if(at('/api/quotes/:id/respond')&&m==='POST')return respondToQuote(me,getP().id,body);
if(at('/api/badge/:file')&&m==='GET')return firmBadge(getP().file);
if(at('/api/admin/owner-health')&&m==='GET')return adminOwnerHealth(me);
if(at('/api/org/:id/plan')&&m==='GET')return firmPlanStatus(me,getP().id,url);
if(at('/api/org/:id/checkout')&&m==='POST')return planCheckout(me,getP().id,body);
if(at('/api/org/:id/checkout/confirm')&&m==='POST')return confirmCheckout(me,getP().id,body);
if(at('/api/org/:id/billing')&&m==='POST')return billingPortal(me,getP().id);
if(at('/api/org/:id/alerts/phone-code')&&m==='POST')return phoneCode(me,getP().id,body);
if(at('/api/org/:id/alerts/phone-verify')&&m==='POST')return phoneVerify(me,getP().id,body);
if(at('/api/admin/plans')&&m==='GET')return adminPlans(me);
if(at('/api/admin/keys/test-email')&&m==='POST')return adminTestDelivery(me,'email',body);
if(at('/api/admin/keys/test-sms')&&m==='POST')return adminTestDelivery(me,'sms',body);
return undefined;
}
