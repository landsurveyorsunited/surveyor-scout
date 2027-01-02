const ROLE_REASONS={
SOURCE_PERMISSION_UNKNOWN:{text:'No record that this source allows its listings to be republished here. An operator must record the source terms.',blocking:true,waitingOn:'operator'},
SOURCE_NOT_PERMITTED:{text:'This source does not allow republishing its listings.',blocking:true,waitingOn:'none'},
NOT_SURVEYING_ROLE:{text:'The title does not describe a surveying, mapping or geomatics role.',blocking:true,waitingOn:'operator'},
UNKNOWN_EMPLOYER:{text:'The posting does not name the employer.',blocking:true,waitingOn:'evidence'},
MISSING_WORK_LOCATION:{text:'No work location or remote region is stated.',blocking:true,waitingOn:'evidence'},
STALE_POSTING:{text:'The posting is older than the maximum age for imported roles.',blocking:true,waitingOn:'evidence'},
DEADLINE_PASSED:{text:'The posting states an application deadline that has passed.',blocking:true,waitingOn:'evidence'},
NOT_RECENTLY_CONFIRMED:{text:'Not confirmed live in the last 7 days: no successful feed read or link check.',blocking:true,waitingOn:'evidence'},
LINK_TEMPORARY_FAILURE:{text:'The last link check failed temporarily. This is not treated as a closure.',blocking:true,waitingOn:'evidence'},
LINK_GONE_UNCONFIRMED:{text:'The link returned “not found” once. A second check is needed to confirm a closure.',blocking:true,waitingOn:'evidence'},
CONFIRMED_CLOSED:{text:'The source removed the posting (HTTP 410, or 404 on two checks at least an hour apart).',blocking:true,waitingOn:'none'},
AMBIGUOUS_APPLY_URL:{text:'The posting has a truncated or competing application link. Choose the destination when publishing.',blocking:true,waitingOn:'operator'},
POSSIBLE_DUPLICATE:{text:'Looks like the same role as another record. Merge it or confirm it is distinct.',blocking:true,waitingOn:'operator'},
DUPLICATE_OF_PUBLISHED:{text:'The same role is already published from another record.',blocking:true,waitingOn:'operator'},
OPERATOR_HOLD:{text:'Held by a reviewer.',blocking:true,waitingOn:'operator'},
SALARY_UNREADABLE:{text:'The pay text could not be read reliably, so pay will not be shown.',blocking:false,waitingOn:'none'},
};
const TITLE_SURVEY=/\b(survey(or|ors|ing)?|land surveyor|pls|psm|rpls|lsit|geomatic\w*|geodetic|geodes\w*|gis|lidar|photogrammetr\w*|cadastral|party chief|instrument (man|operator|person)|rod ?(man|person)|chain ?man|boundary|topograph\w*|hydrograph\w*|mapping|right[- ]of[- ]way)\b/i;
const TEXT_SURVEY=/\b(land surveyor|licensed surveyor|professional surveyor|geomatics|party chief|survey crew|survey technician|pls|psm|rpls)\b/i;
const CONFIRM_DAYS=7;
function reliableSalary(text){
const s=String(text||'').trim();
if(!s)return{text:'',reliable:false,present:false};
const hourly=/(\/\s*h(ou)?r|per hour|hourly|an hour)/i.test(s);
const nums=[...s.matchAll(/\$?\s*(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(k)?\b/gi)].map(m=>Number(m[1].replace(/,/g,''))*(m[2]?1000:1)).filter(n=>n>0);
const ok=nums.length>0&&nums.every(n=>(hourly?n>=7&&n<=500:n>=10000&&n<=1000000));
return{text:ok?clean(s.replace(/[,;\s]+$/,''),80):'',reliable:ok,present:true};
}
const normUrl=u=>String(u||'').toLowerCase().replace(/^https?:\/\/(www\.)?/,'').replace(/#.*$/,'').replace(/\/+$/,'');
function applyCandidates(text,sourceLink,company,contactEmail){
const sourceHost=hostOf(sourceLink);
const found=[...String(text||'').matchAll(/https?:\/\/[^\s<>"')]+(\s*\.\.\.\s*\S*)?/gi)].map(m=>({url:m[0].replace(/\s*\.\.\.\s*\S*$/,'').replace(/[.,;]+$/,''),truncated:!!m[1]}));
const external=found.filter(f=>hostOf(f.url)&&hostOf(f.url)!==sourceHost);
const mailDomain=String(contactEmail||'').split('@')[1]?.toLowerCase()||'';
const tokens=normalizeFirmName(company).split(' ').filter(t=>t.length>3);
const employerish=external.filter(f=>{const h=hostOf(f.url);return(mailDomain&&(h===mailDomain||h.endsWith(`.${mailDomain}`)))||tokens.some(t=>h.includes(t));});
return{truncated:external.some(f=>f.truncated),urls:[...new Set(external.filter(f=>!f.truncated).map(f=>f.url))],employer:[...new Set(employerish.filter(f=>!f.truncated).map(f=>f.url))]};
}
function deadlineIn(text){
const m=String(text||'').match(/(?:closes?|deadline|apply by|applications? (?:due|accepted until)|open until)[^\n]{0,80}?\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d\d)/i);
if(!m)return null;
const d=Date.parse(`${m[1].slice(0,3)} ${m[2]} ${m[3]} 23:59:59 UTC`);
return Number.isFinite(d)?new Date(d).toISOString():null;
}
async function sourceTerms(){
const rows=await all('SELECT*FROM feed_source_terms');
const m=new Map(rows.map(r=>[r.source_id,r]));
if(!m.has('links'))m.set('links',{source_id:'links',listing:'permitted',evidence:'Pasted by an operator',decided_by:'operator'});
return m;
}
async function loadReviewContext(){
const[items,reviews,terms,settings]=await Promise.all([
all("SELECT*FROM feed_items WHERE decision IN('ready','review','imported')LIMIT 3000"),
all('SELECT*FROM job_reviews'),
sourceTerms(),importSettings(),
]);
const rev=new Map(reviews.map(r=>[r.item_id,r]));
const jobIds=items.map(i=>i.job_id).filter(Boolean);
const jobs=new Map();
for(let i=0;i<jobIds.length;i+=90)for(const j of await all(`SELECT id,data FROM jobs WHERE id IN(${jobIds.slice(i,i+90).map(()=>'?').join(',')})`,...jobIds.slice(i,i+90)))jobs.set(j.id,parse(j.data));
const groups=new Map();
const keyOf=(it,ex)=>[`u:${normUrl(it.link)}`,ex.company?`t:${normalizeFirmName(ex.company)}|${String(ex.title||it.title).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}|${ex.state||(ex.remote?'remote':'')}`:null].filter(Boolean);
for(const it of items)for(const k of keyOf(it,parse(it.extracted,{}))){if(!groups.has(k))groups.set(k,[]);groups.get(k).push(it.id);}
return{items,rev,terms,settings,jobs,groups,keyOf};
}
function reviewState(it,r,job){
if(r?.state)return r.state;
if(it.decision==='imported')return job&&job.status!=='closed'?'published':'closed';
return'pending';
}
function evaluateItem(it,ctx,applyUrlChoice=null){
const ex=parse(it.extracted,{});
const raw=parse(it.raw,{});
const r=ctx.rev.get(it.id)||{};
const job=it.job_id?ctx.jobs.get(it.job_id):null;
const state=reviewState(it,r,job);
const text=`${raw.text||''}\n${it.excerpt||''}`;
const reasons=[];
const add=(code,detail)=>reasons.push({code,...ROLE_REASONS[code],detail:detail||''});
const term=ctx.terms.get(it.source_id);
if(!term||term.listing==='unknown'||term.listing==='permitted'&&!String(term.evidence||'').trim())add('SOURCE_PERMISSION_UNKNOWN');
else if(term.listing!=='permitted')add('SOURCE_NOT_PERMITTED',term.evidence||'');
const title=ex.title||it.title||'';
if(!TITLE_SURVEY.test(title)&&!TEXT_SURVEY.test(text))add('NOT_SURVEYING_ROLE',title);
if(!clean(ex.company,200))add('UNKNOWN_EMPLOYER');
if(!ex.remote&&!ex.state&&!(clean(ex.city,120)&&jobFeedCountry(ex.country)))add('MISSING_WORK_LOCATION',ex.city?`City “${ex.city}” without a state or recognized country`:'');
const postedAt=it.published_at||null;
const maxAge=(ctx.settings.maxAgeDays||90)*864e5;
if(postedAt&&Date.parse(postedAt)<Date.now()-maxAge)add('STALE_POSTING',`Posted ${postedAt.slice(0,10)}`);
const deadline=deadlineIn(text);
if(deadline&&Date.parse(deadline)<Date.now())add('DEADLINE_PASSED',`Deadline ${deadline.slice(0,10)}`);
const lastOk=[it.last_seen_at,r.link_ok_at].filter(Boolean).sort().at(-1)||null;
if(r.link_status==='gone_confirmed')add('CONFIRMED_CLOSED',`HTTP ${r.link_http}`);
else if(r.link_status==='gone')add('LINK_GONE_UNCONFIRMED',`HTTP ${r.link_http} at ${String(r.link_checked_at).slice(0,16)}`);
else if(r.link_status==='temporary_failure'&&!(r.link_ok_at&&r.link_ok_at>r.link_checked_at))add('LINK_TEMPORARY_FAILURE',r.link_error||`HTTP ${r.link_http||'—'}`);
if(!lastOk||Date.parse(lastOk)<Date.now()-CONFIRM_DAYS*864e5)add('NOT_RECENTLY_CONFIRMED',lastOk?`Last confirmed ${lastOk.slice(0,10)}`:'Never confirmed');
const cand=applyCandidates(text,it.link,ex.company,ex.contactEmail);
const choice=applyUrlChoice||r.apply_url_choice||null;
let canonical=it.link,canonicalKind='source';
if(choice){canonical=choice;canonicalKind=normUrl(choice)===normUrl(it.link)?'source':'employer';}
else if(cand.employer.length===1&&!cand.truncated){canonical=cand.employer[0];canonicalKind='employer';}
else if(cand.truncated||cand.employer.length>1)add('AMBIGUOUS_APPLY_URL',cand.truncated?'A link in the posting is cut off':`${cand.employer.length} employer links`);
if(!/^https?:\/\//i.test(canonical||''))add('AMBIGUOUS_APPLY_URL','No usable link');
const dupIds=[...new Set(ctx.keyOf(it,ex).flatMap(k=>ctx.groups.get(k)||[]))].filter(id=>id!==it.id);
const dups=dupIds.map(id=>ctx.items.find(x=>x.id===id)).filter(Boolean).map(d=>({id:d.id,title:parse(d.extracted,{}).title||d.title,source:d.source_name,
state:reviewState(d,ctx.rev.get(d.id),d.job_id?ctx.jobs.get(d.job_id):null),sameUrl:normUrl(d.link)===normUrl(it.link)}));
const liveDups=dups.filter(d=>!['merged','closed'].includes(d.state));
if(state!=='published'&&state!=='merged'&&state!=='closed'){
if(liveDups.some(d=>d.state==='published'))add('DUPLICATE_OF_PUBLISHED',liveDups.find(d=>d.state==='published').id);
else if(liveDups.length&&!r.distinct_from){
const rank=x=>[ctx.terms.get(x.source_id)?.listing==='permitted'?0:1,x.first_seen_at||'',x.id];
const members=[it,...liveDups.map(d=>ctx.items.find(x=>x.id===d.id))].filter(Boolean)
.sort((a,b)=>{const A=rank(a),B=rank(b);return A[0]-B[0]||String(A[1]).localeCompare(String(B[1]))||String(A[2]).localeCompare(String(B[2]));});
if(members[0].id!==it.id)add('POSSIBLE_DUPLICATE',`Lead record: ${members[0].source_name}`);
}
}
if(state==='held')add('OPERATOR_HOLD',r.hold_reason||'');
const salary=reliableSalary(ex.salary);
if(salary.present&&!salary.reliable)add('SALARY_UNREADABLE',ex.salary);
const location=ex.remote?`Remote${ex.country?` (${ex.country})`:''}${ex.state?` · ${[ex.city,ex.state].filter(Boolean).join(', ')}`:''}`:[ex.city,ex.state].filter(Boolean).join(', ');
const completeness=Math.round(100*[ex.company,location,salary.reliable,ex.employmentType,(raw.text||it.excerpt||'').length>=200,postedAt,cand.employer.length===1||canonicalKind==='employer'].filter(Boolean).length/7);
const ageDays=postedAt?Math.floor((Date.now()-Date.parse(postedAt))/864e5):null;
const checkDays=lastOk?Math.floor((Date.now()-Date.parse(lastOk))/864e5):null;
const bucket=ageDays!==null&&ageDays<=14&&checkDays!==null&&checkDays<=CONFIRM_DAYS?'fresh':ageDays!==null&&ageDays<=45?'aging':'stale';
const blocking=reasons.filter(x=>x.blocking);
return{
id:it.id,sourceId:it.source_id,sourceName:it.source_name,title,employer:clean(ex.company,200)||null,location:location||null,
originalUrl:it.link,canonicalUrl:canonical,canonicalKind,applyChoices:[...new Set([it.link,...cand.urls])],
postedAt,firstSeenAt:it.first_seen_at,lastSuccessfulCheckAt:lastOk,lastCheck:r.link_checked_at?{at:r.link_checked_at,status:r.link_status,http:r.link_http,error:r.link_error}:null,
freshness:{bucket,label:`${ageDays===null?'Posting date unknown':`Posted ${ageDays}d ago`} · ${checkDays===null?'never confirmed live':`confirmed ${checkDays}d ago`}`},
completeness,salary:salary.reliable?salary.text:null,employmentType:ex.employmentType||null,duplicates:dups,
reasons,publishable:!blocking.length&&state!=='published'&&state!=='merged',state,jobId:it.job_id||null,duplicateOf:r.duplicate_of||null,
waitingOn:[...new Set(blocking.map(x=>x.waitingOn))].filter(w=>w!=='none'),updatedAt:r.updated_at||null,feedDecision:it.decision,
};
}
const BUCKET_ORDER={fresh:0,aging:1,stale:2};
async function closeOffTopicRoles(max=6){
try{return await closeOffTopicBatch(max);}catch(e){console.error('Off-topic sweep failed:',e);return 0;}
}
async function closeOffTopicBatch(max){
const ctx=await loadReviewContext();
const overruled=new Set((await all('SELECT DISTINCT item_id FROM job_review_decisions WHERE reversed_at IS NOT NULL')).map(r=>r.item_id));
let closed=0;
for(const it of ctx.items){
if(overruled.has(it.id))continue;
const v=evaluateItem(it,ctx);
if(v.state!=='pending'||!v.reasons.some(r=>r.code==='NOT_SURVEYING_ROLE'))continue;
if(closed>=max)break;
const r=await applyRoleDecision({id:null,username:'system',isAdmin:true},it.id,'close',{reason:'Not a land surveying role'},ctx);
if(r.ok)closed++;
}
return closed;
}
async function roleReviewList(me,url){
if(!me.isAdmin)return NA();
await closeOffTopicRoles();
const ctx=await loadReviewContext();
const want=url.searchParams.get('state')||'open';
let list=ctx.items.map(it=>evaluateItem(it,ctx));
list=list.filter(v=>want==='all'||(want==='open'?['pending','held'].includes(v.state):v.state===want));
list.sort((a,b)=>BUCKET_ORDER[a.freshness.bucket]-BUCKET_ORDER[b.freshness.bucket]||b.completeness-a.completeness||String(b.postedAt||'').localeCompare(String(a.postedAt||'')));
const ids=list.map(v=>v.id);
const hist=new Map();
for(let i=0;i<ids.length;i+=90)for(const h of await all(`SELECT*FROM job_review_decisions WHERE item_id IN(${ids.slice(i,i+90).map(()=>'?').join(',')})ORDER BY created_at DESC`,...ids.slice(i,i+90))){
if(!hist.has(h.item_id))hist.set(h.item_id,[]);
hist.get(h.item_id).push(decisionOut(h));
}
return ok({items:list.map(v=>({...v,history:hist.get(v.id)||[]})),sources:[...ctx.terms.values()].map(t=>({sourceId:t.source_id,listing:t.listing,evidence:t.evidence,decidedBy:t.decided_by,decidedAt:t.decided_at}))});
}
const decisionOut=h=>({id:h.id,itemId:h.item_id,decision:h.decision,reason:h.reason,by:h.username||h.user_id||'system',from:h.from_state,to:h.to_state,at:h.created_at,
reversedAt:h.reversed_at,reversedBy:h.reversed_by,reverses:h.reverses_id});
async function saveReview(itemId,patch,actor){
const t=now();
const cur=(await one('SELECT*FROM job_reviews WHERE item_id=?',itemId))||{};
const next={...cur,...patch};
await run(`INSERT INTO job_reviews(item_id,state,duplicate_of,hold_reason,closed_reason,apply_url_choice,distinct_from,link_status,link_http,link_error,link_final_url,link_checked_at,link_ok_at,gone_count,updated_at,updated_by)VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)ON CONFLICT(item_id)DO UPDATE SET state=excluded.state,duplicate_of=excluded.duplicate_of,hold_reason=excluded.hold_reason,closed_reason=excluded.closed_reason,apply_url_choice=excluded.apply_url_choice,distinct_from=excluded.distinct_from,link_status=excluded.link_status,link_http=excluded.link_http,link_error=excluded.link_error,link_final_url=excluded.link_final_url,link_checked_at=excluded.link_checked_at,link_ok_at=excluded.link_ok_at,gone_count=excluded.gone_count,updated_at=excluded.updated_at,updated_by=excluded.updated_by`,itemId,next.state||null,next.duplicate_of||null,next.hold_reason||null,next.closed_reason||null,
next.apply_url_choice||null,next.distinct_from||null,next.link_status||null,next.link_http??null,next.link_error||null,next.link_final_url||null,next.link_checked_at||null,
next.link_ok_at||null,next.gone_count||0,t,actor);
return next;
}
async function setJobStatus(jobId,status,why){
const j=await one('SELECT data FROM jobs WHERE id=?',jobId);
if(!j)return;
const d=parse(j.data);
if(d.status===status)return;
d.status=status;d.statusChangedAt=now();
if(status==='closed')d.closedBy=why;else delete d.closedBy;
await run('UPDATE jobs SET data=?,updated_at=? WHERE id=?',JSON.stringify(d),now(),jobId);
if(status!=='active')await cancelJobOutbox(jobId,why);
await enqueueRecoEvent('job',jobId);
}
async function applyRoleDecision(me,itemId,decision,opts={},ctx=null){
ctx=ctx||await loadReviewContext();
const it=ctx.items.find(x=>x.id===itemId);
if(!it)return{ok:false,error:'Not in the review queue'};
const v=evaluateItem(it,ctx,decision==='publish'?opts.applyUrl:null);
const before=(await one('SELECT*FROM job_reviews WHERE item_id=?',itemId))||null;
const beforeJob=it.job_id?(await one('SELECT data FROM jobs WHERE id=?',it.job_id))?.data||null:null;
const reason=clean(opts.reason,500);
const from=v.state;
let to=from;
const actor=me.username||me.id||'system';
if(decision==='publish'){
if(from==='published')return{ok:false,error:'Already published'};
if(from==='merged')return{ok:false,error:'Merged into another record; reverse the merge first'};
if(opts.applyUrl&&!v.applyChoices.includes(opts.applyUrl))return{ok:false,error:'Choose one of the links found in the posting'};
const blocking=v.reasons.filter(x=>x.blocking&&!(x.code==='OPERATOR_HOLD'));
if(blocking.length)return{ok:false,error:`Cannot publish: ${blocking.map(b=>b.code).join(', ')}`,reasons:blocking};
const ex=parse(it.extracted,{});
const jobId=it.job_id||`job-feed-${it.id.slice(3,23)}`;
if(await one('SELECT id FROM jobs WHERE id=?',jobId))await setJobStatus(jobId,'active',null);
else{
const fresh=[];
await commitItem(it,it.batch_id,await loadFirmIndex(),fresh,{applyUrl:v.canonicalUrl,lastCheckedAt:v.lastSuccessfulCheckAt,salary:v.salary||'',
alsoListedOn:v.duplicates.filter(d=>d.state==='merged').map(d=>d.source)});
await later(notifyJobAlerts(fresh));
}
await run("UPDATE feed_items SET decision='imported',job_id=? WHERE id=?",jobId,it.id);
await saveReview(itemId,{state:'published',hold_reason:null,closed_reason:null,apply_url_choice:opts.applyUrl||before?.apply_url_choice||null},actor);
await enqueueRecoEvent('job',jobId);
to='published';
}else if(decision==='hold'){
if(!reason)return{ok:false,error:'A hold needs a reason'};
if(from==='published'&&it.job_id)await setJobStatus(it.job_id,'paused',`held: ${reason}`);
await run("UPDATE feed_items SET decision='review' WHERE id=? AND decision='ready'",it.id);
await saveReview(itemId,{state:'held',hold_reason:reason},actor);
to='held';
}else if(decision==='close'){
if(!reason)return{ok:false,error:'A closure needs a reason'};
if(from==='closed')return{ok:false,error:'Already closed'};
if(it.job_id)await setJobStatus(it.job_id,'closed',`review: ${reason}`);
await run("UPDATE feed_items SET decision=CASE WHEN decision='imported' THEN decision ELSE 'review' END WHERE id=?",it.id);
await saveReview(itemId,{state:'closed',closed_reason:reason},actor);
to='closed';
}else if(decision==='merge'){
const target=ctx.items.find(x=>x.id===opts.targetId);
if(!target||target.id===it.id)return{ok:false,error:'Choose the record to keep'};
if(!v.duplicates.some(d=>d.id===target.id))return{ok:false,error:'That record is not a duplicate of this one'};
if(from==='published'&&it.job_id)await setJobStatus(it.job_id,'closed',`merged into ${target.id}`);
await saveReview(itemId,{state:'merged',duplicate_of:target.id},actor);
to='merged';
}else if(decision==='distinct'){
await saveReview(itemId,{distinct_from:v.duplicates.map(d=>d.id).join(',')||'none'},actor);
}else return{ok:false,error:'Unknown decision'};
await run(`INSERT INTO job_review_decisions(id,item_id,user_id,username,decision,reason,from_state,to_state,before_review,before_job,target_id,created_at)VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
uid('jrd'),itemId,me.id||null,me.username||(me.id?null:'system'),decision,reason||null,from,to,before?JSON.stringify(before):null,beforeJob,opts.targetId||null,now());
return{ok:true,from,to};
}
async function roleDecision(me,itemId,body){
if(!me.isAdmin)return NA();
const r=await applyRoleDecision(me,itemId,body.decision,body);
if(!r.ok)return ok({error:r.error,reasons:r.reasons},409);
await later(processRecoEvents());
const ctx=await loadReviewContext();
return ok({item:evaluateItem(ctx.items.find(x=>x.id===itemId),ctx),from:r.from,to:r.to});
}
async function roleBulk(me,body){
if(!me.isAdmin)return NA();
const ids=[...new Set((Array.isArray(body.itemIds)?body.itemIds:[]).map(String))].slice(0,100);
if(!ids.length)return fail('Choose at least one role.');
if(!['publish','hold','close','merge'].includes(body.decision))return fail('Unknown decision');
if(['hold','close'].includes(body.decision)&&!clean(body.reason,500))return fail(`A ${body.decision} needs a reason.`);
const ctx=await loadReviewContext();
const outcomes=ids.map(id=>{
const it=ctx.items.find(x=>x.id===id);
if(!it)return{id,allowed:false,why:'Not in the queue'};
const v=evaluateItem(it,ctx);
const blocking=v.reasons.filter(x=>x.blocking&&x.code!=='OPERATOR_HOLD').map(x=>x.code);
const allowed=body.decision==='publish'?v.publishable||(v.state==='held'&&!blocking.length):body.decision==='close'?v.state!=='closed':body.decision==='merge'?v.duplicates.some(d=>d.id===body.targetId):v.state!=='held';
return{id,title:v.title,source:v.sourceName,from:v.state,to:allowed?{publish:'published',hold:'held',close:'closed',merge:'merged'}[body.decision]:v.state,allowed,
why:allowed?'':body.decision==='publish'?blocking.join(', '):'Not applicable',stamp:ctx.rev.get(id)?.updated_at||it.decision};
});
const token=(await sha(JSON.stringify({d:body.decision,r:clean(body.reason,500),t:body.targetId||null,o:outcomes.map(o=>[o.id,o.allowed,o.stamp])}))).slice(0,24);
if(body.preview!==false)return ok({preview:true,token,outcomes,willChange:outcomes.filter(o=>o.allowed).length});
if(body.token!==token)return ok({error:'The queue changed since the preview. Preview again before applying.',token,outcomes},409);
const results=[];
for(const o of outcomes.filter(x=>x.allowed))results.push({id:o.id,...(await applyRoleDecision(me,o.id,body.decision,body))});
await later(processRecoEvents());
return ok({applied:results.filter(r=>r.ok).length,results,skipped:outcomes.filter(o=>!o.allowed)});
}
async function roleReverse(me,decisionId,body){
if(!me.isAdmin)return NA();
const h=await one('SELECT*FROM job_review_decisions WHERE id=?',decisionId);
if(!h)return NF();
if(h.reversed_at)return fail('Already reversed',409);
const latest=await one('SELECT id FROM job_review_decisions WHERE item_id=? AND reversed_at IS NULL AND decision!=? ORDER BY created_at DESC LIMIT 1',h.item_id,'reverse');
if(latest?.id!==h.id)return fail('Reverse the later decisions on this role first.',409);
const reason=clean(body.reason,500);
if(!reason)return fail('Say why the decision was wrong.');
const it=await one('SELECT*FROM feed_items WHERE id=?',h.item_id);
const prev=parse(h.before_review,null);
const t=now();
if(prev)await saveReview(h.item_id,{...prev},me.username||me.id);
else await run('DELETE FROM job_reviews WHERE item_id=?',h.item_id);
if(it?.job_id){
const prevJob=parse(h.before_job,null);
if(prevJob){
if(prevJob.status==='active'){
const ctx=await loadReviewContext();
const v=evaluateItem(ctx.items.find(x=>x.id===h.item_id),ctx);
const blocking=v.reasons.filter(x=>x.blocking&&!['OPERATOR_HOLD','DUPLICATE_OF_PUBLISHED','POSSIBLE_DUPLICATE'].includes(x.code));
if(blocking.length)return ok({error:`Cannot restore the public listing: ${blocking.map(b=>b.code).join(', ')}`,reasons:blocking},409);
}
await setJobStatus(it.job_id,prevJob.status,`reversal: ${reason}`);
}else{
await setJobStatus(it.job_id,'closed',`reversal: ${reason}`);
await run("UPDATE feed_items SET decision='review' WHERE id=?",h.item_id);
}
}
await ENV.DB.batch([
q('UPDATE job_review_decisions SET reversed_at=?,reversed_by=? WHERE id=?',t,me.username||me.id,decisionId),
q(`INSERT INTO job_review_decisions(id,item_id,user_id,username,decision,reason,from_state,to_state,reverses_id,created_at)VALUES(?,?,?,?,'reverse',?,?,?,?,?)`,
uid('jrd'),h.item_id,me.id,me.username,reason,h.to_state,prev?.state||'pending',decisionId,t),
]);
await later(processRecoEvents());
return ok({success:true});
}
async function roleSourceTerms(me,sourceId,body){
if(!me.isAdmin)return NA();
if(!['permitted','not_permitted','unknown'].includes(body.listing))return fail('Choose permitted, not permitted or unknown.');
const evidence=clean(body.evidence,500);
if(body.listing!=='unknown'&&!evidence)return fail('Record the evidence: a link to the source terms or the permission you received.');
const src=sourceId==='links'?{id:'links'}:await one('SELECT id,name FROM feed_sources WHERE id=?',sourceId);
if(!src)return fail('Unknown source',404);
await run(`INSERT INTO feed_source_terms(source_id,listing,evidence,decided_by,decided_at)VALUES(?,?,?,?,?)ON CONFLICT(source_id)DO UPDATE SET listing=excluded.listing,evidence=excluded.evidence,decided_by=excluded.decided_by,decided_at=excluded.decided_at`,sourceId,body.listing,evidence,me.username||me.id,now());
await audit(me,'source.terms','source',sourceId,`${src.name||sourceId}: ${body.listing}`,{evidence});
return ok({success:true});
}
async function checkOneLink(url){
const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),9000);
try{
const r=await fetch(url,{redirect:'follow',signal:ctl.signal,headers:{'User-Agent':'Mozilla/5.0 (compatible; SurveyorScoutLinkCheck/1.0)',Accept:'text/html,*/*'}});
try{await r.body?.cancel();}catch{}
return{http:r.status,finalUrl:r.url||url,kind:r.status>=200&&r.status<400?'ok':r.status===404||r.status===410?'gone':'temporary_failure'};
}catch(e){return{http:null,finalUrl:url,kind:'temporary_failure',error:e?.name==='AbortError'?'Timed out':String(e?.message||e).slice(0,120)};}
finally{clearTimeout(timer);}
}
async function roleCheckLinks(me,body,system=false){
if(!system&&!me.isAdmin)return fail('Admins only',403);
const ctx=await loadReviewContext();
const wanted=Array.isArray(body?.itemIds)&&body.itemIds.length?new Set(body.itemIds):null;
const pool=ctx.items.map(it=>({it,v:evaluateItem(it,ctx),r:ctx.rev.get(it.id)||{}}))
.filter(({it,v})=>(wanted?wanted.has(it.id):['pending','held','published'].includes(v.state)))
.sort((a,b)=>String(a.r.link_checked_at||'').localeCompare(String(b.r.link_checked_at||'')))
.slice(0,Math.min(Number(body?.limit)||8,12));
const out=[];
for(let i=0;i<pool.length;i+=4){
const chunk=await Promise.all(pool.slice(i,i+4).map(async({it,v,r})=>({it,v,r,res:await checkOneLink(v.canonicalUrl||it.link)})));
for(const{it,r,res}of chunk){
const t=now();
const prevGoneAt=r.link_status==='gone'?Date.parse(r.link_checked_at):null;
const confirmed=res.kind==='gone'&&(res.http===410||(prevGoneAt&&Date.now()-prevGoneAt>=36e5));
const status=res.kind==='ok'?'ok':confirmed?'gone_confirmed':res.kind==='gone'?(r.link_status==='gone'?'gone':'gone'):'temporary_failure';
await saveReview(it.id,{link_status:status,link_http:res.http,link_error:res.error||null,link_final_url:res.finalUrl,link_checked_at:t,
link_ok_at:res.kind==='ok'?t:r.link_ok_at||null,gone_count:res.kind==='gone'?(r.gone_count||0)+1:0,state:r.state||reviewState(it,r,it.job_id?ctx.jobs.get(it.job_id):null)},system?'system':me.username||me.id);
if(it.job_id&&res.kind==='ok'){
const j=await one('SELECT data FROM jobs WHERE id=?',it.job_id);
if(j){const d=parse(j.data);d.lastCheckedAt=t;await run('UPDATE jobs SET data=? WHERE id=?',JSON.stringify(d),it.job_id);}
}
if(confirmed&&(r.state||reviewState(it,r,null))!=='closed')await applyRoleDecision({id:null,username:'system',isAdmin:true},it.id,'close',{reason:`Source removed the posting (HTTP ${res.http})`});
out.push({id:it.id,url:res.finalUrl,http:res.http,result:status,error:res.error||null});
}
}
return system?out:ok({checked:out});
}
async function roleCounts(me){
if(!me.isAdmin)return NA();
const ctx=await loadReviewContext();
const bySource={};
for(const it of ctx.items){
const v=evaluateItem(it,ctx);
const s=(bySource[it.source_name]||={pending:0,held:0,published:0,merged:0,closed:0,publishable:0,waitingOnOperator:0,waitingOnEvidence:0});
s[v.state]++;if(v.publishable)s.publishable++;
if(['pending','held'].includes(v.state)){if(v.waitingOn.includes('operator'))s.waitingOnOperator++;if(v.waitingOn.includes('evidence'))s.waitingOnEvidence++;}
}
const feed=await all('SELECT source_name,decision,COUNT(*)AS n FROM feed_items GROUP BY source_name,decision');
const jobs=await all("SELECT COALESCE(json_extract(data,'$.imported'),0)AS imported,json_extract(data,'$.status')AS status,COUNT(*)AS n FROM jobs GROUP BY 1,2");
const decisions=await all('SELECT decision,COUNT(*)AS n,SUM(reversed_at IS NOT NULL)AS reversed FROM job_review_decisions GROUP BY decision');
return ok({bySource,feedItems:feed,jobs,decisions,publicJobs:(await one("SELECT COUNT(*)AS n FROM jobs WHERE json_extract(data,'$.status')='active' AND(json_extract(data,'$.expiresAt')IS NULL OR json_extract(data,'$.expiresAt')='' OR json_extract(data,'$.expiresAt')>?)",now())).n,
lsuJobsBoard:{configured:false,note:'No authorized Land Surveyors United Jobs Board feed or credential is on file. Its public RSS feeds are ordinary sources whose listing terms are unrecorded.'}});
}
async function commitReviewed(rows,actor){
const ctx=await loadReviewContext();
let published=0,held=0;
for(const row of rows){
if(!ctx.items.some(x=>x.id===row.id))ctx.items.push(row);
const v=evaluateItem(row,ctx);
if(v.publishable){
const r=await applyRoleDecision(actor,row.id,'publish',{},ctx);
if(r.ok){published++;continue;}
}
await run("UPDATE feed_items SET decision='review',reason=? WHERE id=? AND decision='ready'",`Waiting for review: ${v.reasons.filter(x=>x.blocking).map(x=>x.code).join(', ')}`,row.id);
held++;
}
return{published,held};
}
async function roleReviewRoute(me,m,url,body,at,getP){
if(at('/api/role-review')&&m==='GET')return roleReviewList(me,url);
if(at('/api/role-review/counts')&&m==='GET')return roleCounts(me);
if(at('/api/role-review/check')&&m==='POST')return roleCheckLinks(me,body);
if(at('/api/role-review/bulk')&&m==='POST')return roleBulk(me,body);
if(at('/api/role-review/sources/:id')&&m==='PUT')return roleSourceTerms(me,getP().id,body);
if(at('/api/role-review/decisions/:id/reverse')&&m==='POST')return roleReverse(me,getP().id,body);
if(at('/api/role-review/:id')&&m==='POST')return roleDecision(me,getP().id,body);
return undefined;
}
