const FEED_USER='system:feed';
const IMPORT_DEFAULTS={usOnly:false,includeGis:true,includeCivil:false,includeGovernment:true,maxAgeDays:90,autoRefresh:false};
const STATE_BY_NAME=Object.fromEntries(Object.entries(US_STATES_SRV).map(([c,[n]])=>[n.toLowerCase(),c]));
const AGGREGATOR_HOSTS=/(^|\.)(landsurveyorsunited\.com|aspls\.org|lsaw\.org|fsms\.org|jobicy\.com|careerjet\.com|indeed\.com|feedburner\.com|fetchrss\.com|governmentjobs\.com|linkedin\.com|ziprecruiter\.com|glassdoor\.com|google\.com|gmail\.com|yahoo\.com|hotmail\.com|outlook\.com|aol\.com|icloud\.com|usajobs\.gov|typefully\.com|scspls\.com)$/i;
const JUNK_TITLE=/how to post|interested in posting|post (a|your) job|job (post )?template|^test\b|^statistics/i;
const SURVEY_RE=/\b(survey(or|ors|ing)?|pls|psm|lsit|sit\b|rpls|party chief|crew chief|rod ?man|chainman|instrument (man|operator|person)|total station|gnss|gps survey|alta|boundary|cadastral|geodetic|geomatic|hydrographic|construction (layout|staking)|plat|subdivision|right[- ]of[- ]way|cad (tech|technician|drafter)|survey (tech|technician|drafter|cad))\b/i;
const GIS_RE=/\b(gis|geospatial|lidar|photogrammetr|remote sensing|mapping|3d (laser )?scann|reality capture|uas|drone)/i;
const CIVIL_RE=/\b(civil engineer|quantity surveyor|cost estimator)\b/i;
const GOV_RE=/\b(city of|county of|state of|town of|village of|department of|dept\.? of|county|parish|municipal|university|dot\b|authority|commission|district)\b/i;
let lastGeocodeAt=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function sha(s){
const buf=await crypto.subtle.digest('SHA-1',new TextEncoder().encode(s));
return[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
async function importSettings(){
const row=await one("SELECT value FROM kv_cache WHERE key='import_settings'").catch(()=>null);
return{...IMPORT_DEFAULTS,...parse(row?.value,{})};
}
function decodeXml(s){
if(!s)return'';
let t=String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1');
const ent=x=>x.replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
.replace(/&(amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|rdquo|ldquo|ndash|mdash|hellip);/g,(m,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',ndash:'–',mdash:'—',hellip:'…'}[k]));
t=ent(t);
t=t.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>/gi,'\n').replace(/<[^>]+>/g,' ');
t=ent(t);
return t.replace(/[ \t\r\f\v]+/g,' ').replace(/\n\s*\n+/g,'\n').trim();
}
function xmlTag(block,names){
for(const name of names){
const m=block.match(new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`,'i'));
if(m&&m[1].trim())return m[1];
}
return'';
}
function parseFeed(xml){
const blocks=xml.match(/<item[\s>][\s\S]*?<\/item>/gi)||xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi)||[];
return blocks.slice(0,60).map(b=>{
const atomLink=b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i)||b.match(/<link[^>]*href=["']([^"']+)["']/i);
const link=decodeXml(xmlTag(b,['link']))||(atomLink?decodeXml(atomLink[1]):'');
const body=xmlTag(b,['encoded','description','summary','content']);
return{
title:decodeXml(xmlTag(b,['title'])).replace(/^LSAW Job Board\s*•\s*/i,'').slice(0,300),
link:link.trim(),
guid:decodeXml(xmlTag(b,['guid','id'])),
published:decodeXml(xmlTag(b,['pubDate','published','date'])),
text:decodeXml(body).slice(0,6000),
company:decodeXml(xmlTag(b,['company','hiringOrganization'])),
location:decodeXml(xmlTag(b,['location','job_location'])),
jobType:decodeXml(xmlTag(b,['job_type','jobType'])),
};
}).filter(it=>it.title||it.link);
}
function findState(text){
if(!text)return null;
const m=text.match(/([A-Z][A-Za-z.'\- ]{1,40}),\s*([A-Z]{2})\b/);
if(m&&US_STATES_SRV[m[2]])return{city:m[1].trim().split(/\s+-\s+|\s+–\s+/).pop().trim(),state:m[2]};
const lower=` ${text.toLowerCase()} `;
let best=null;
for(const[name,code]of Object.entries(STATE_BY_NAME)){
if(lower.includes(` ${name} `)||lower.includes(` ${name},`)||lower.includes(` ${name}.`)){
if(!best||name.length>best.name.length)best={name,code};
}
}
return best?{city:'',state:best.code}:null;
}
function normalizeFirmName(name){
return String(name||'').toLowerCase().replace(/&/g,' and ').replace(/[.,'’"()]/g,' ')
.replace(/\b(inc|llc|l l c|pllc|pc|p c|co|corp|corporation|company|ltd|lp|llp|and|the|associates|assoc|group)\b/g,' ')
.replace(/\s+/g,' ').trim();
}
function nameScore(a,b){
const A=new Set(normalizeFirmName(a).split(' ').filter(Boolean));
const B=new Set(normalizeFirmName(b).split(' ').filter(Boolean));
if(!A.size||!B.size)return 0;
let inter=0;
for(const w of A)if(B.has(w))inter++;
return inter/(A.size+B.size-inter);
}
function hostOf(u){
try{return new URL(u).hostname.replace(/^www\./,'').toLowerCase();}catch{return'';}
}
function employerDomain(ex){
const fromEmail=(ex.contactEmail||'').split('@')[1]||'';
for(const d of[fromEmail.toLowerCase(),hostOf(ex.applyUrl),hostOf(ex.website)]){
if(d&&!AGGREGATOR_HOSTS.test(d))return d;
}
return'';
}
function structuredExtract(item,source){
const text=`${item.title}\n${item.text}`;
const ex={title:item.title,company:item.company||'',city:'',state:'',country:'',employmentType:'',salary:'',contactEmail:'',applyUrl:item.link,license:'',remote:false};
const org=item.text.match(/Organization:\s*(.+?)\s+(?:Date Posted|Education|Position Type|Experience|Location|Salary):/i);
if(org)ex.company=org[1].trim();
const loc=item.text.match(/Location:\s*(.+?)\s+(?:Organization|Date Posted|Education|Position Type|Experience|Salary):/i);
const where=findState(loc?loc[1]:item.location)||findState(item.title)||findState(item.text.slice(0,600));
if(where){ex.city=where.city;ex.state=where.state;ex.country='US';}
if(item.location&&/\b(usa|united states|us only|u\.s\.)\b/i.test(item.location))ex.country='US';
if(item.location&&!ex.country&&/\b(europe|emea|uk|united kingdom|canada|australia|india|africa|asia|latam|mexico|brazil|germany|spain|france|netherlands|poland|anywhere)\b/i.test(item.location))ex.country=item.location;
const pos=item.text.match(/Position Type:\s*([A-Za-z -]+?)\s+(?:Experience|Education|Date Posted|Salary|$)/i)||(item.jobType?[0,item.jobType]:null);
if(pos)ex.employmentType=/part/i.test(pos[1])?'Part-time':/contract/i.test(pos[1])?'Contract':/intern/i.test(pos[1])?'Internship':/temp/i.test(pos[1])?'Temporary':'Full-time';
const email=text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
if(email)ex.contactEmail=email[0].replace(/[.,;]+$/,'');
const pay=text.match(/\$\s?\d[\d,]*(?:\.\d+)?\s*(?:k|K)?(?:\s*(?:-|–|to)\s*\$?\s?\d[\d,]*(?:\.\d+)?\s*(?:k|K)?)?(?:\s*(?:\/|per)\s*(?:hr|hour|year|yr))?/);
if(pay)ex.salary=pay[0].trim();
if(/\b(PLS|PSM|RPLS|licensed (professional )?(land )?surveyor)\b/.test(text))ex.license='PLS/PSM';
else if(/\b(LSIT|SIT|surveyor[- ]in[- ]training)\b/.test(text))ex.license='LSIT/SIT';
ex.remote=/\bremote\b/i.test(`${item.title} ${item.location}`);
if(!ex.company){
const about=item.text.match(/About\s+([A-Z][\w&.,' -]{2,60}?)(?:\s*[:\n]|\s+is\s)/);
if(about)ex.company=about[1].trim();
}
const intro=item.text.slice(0,400).replace(/https?:\/\/\S+/g,' ');
if(/\b(our client|confidential (employer|client|search)|recruiter|recruiting (firm|agency)|staffing (firm|agency))\b/i.test(intro)&&!org&&!item.company)ex.employerType='recruiter';
return ex;
}
async function aiExtract(item,ex){
const prompt=`Job post from "${item.sourceName}".\nTITLE: ${item.title}\nTEXT: ${item.text.slice(0,2500)}\n\nKnown so far: ${JSON.stringify({company:ex.company,city:ex.city,state:ex.state})}`;
const{content}=await aiChat({
json:true,
messages:[
{role:'system',content:'You extract facts from job posts for a land-surveying jobs board. Only use facts stated in the post; use "" when unknown. Respond ONLY with JSON: {"isJob":bool,"surveyingRelated":bool,"field":"land surveying|gis|civil|other","title":string,"company":string,"employerType":"firm|government|recruiter|unknown","city":string,"state":"two-letter US code or \\"\\"","country":"US or the country/region named","employmentType":"Full-time|Part-time|Contract|Temporary|Internship|","salary":string,"contactEmail":string,"website":string,"license":string,"remote":bool}. "company" is the hiring employer, never the job board or association that published the post; if a recruiter hides the employer, use "".'},
{role:'user',content:prompt},
],
});
const j=parse(String(content||'').replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,''),{});
const pick=k=>(typeof j[k]==='string'?j[k].trim():'');
return{
isJob:j.isJob!==false,related:j.surveyingRelated!==false,field:pick('field'),
title:pick('title')||ex.title,company:ex.company||pick('company'),employerType:ex.employerType||pick('employerType'),
city:ex.city||pick('city'),state:ex.state||(US_STATES_SRV[pick('state').toUpperCase()]?pick('state').toUpperCase():''),
country:ex.country||pick('country'),employmentType:ex.employmentType||pick('employmentType'),salary:ex.salary||pick('salary'),
contactEmail:ex.contactEmail||pick('contactEmail'),website:pick('website'),license:ex.license||pick('license'),
remote:ex.remote||j.remote===true,applyUrl:ex.applyUrl,
};
}
const PRIVATE_HOST=/^(localhost|0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[|::|f[cd][0-9a-f]{2}:)|\.(local|internal|localhost|lan)$/i;
const LICENSE_CHOICES=['None','SIT/LSIT','PLS/RPLS/PSM','CST','FAA Part 107'];
function pageText(html){
const body=String(html||'').replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe|template)\b[\s\S]*?<\/\1>/gi,' ').replace(/<!--[\s\S]*?-->/g,' ');
return decodeXml(body.replace(/<li\b[^>]*>/gi,'\n• ').replace(/<\/(h[1-6]|tr|section|article|ul|ol)>/gi,'\n'));
}
function metaTag(html,name){
const m=html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`,'i'))
||html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,'i'));
return m?decodeXml(m[1]):'';
}
function findJobPosting(html){
for(const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){
let j;
try{j=JSON.parse(m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g,''));}catch{continue;}
const stack=[j];
while(stack.length){
const n=stack.pop();
if(!n||typeof n!=='object')continue;
if(Array.isArray(n)){stack.push(...n);continue;}
if([].concat(n['@type']||[]).includes('JobPosting'))return n;
if(n['@graph'])stack.push(n['@graph']);
}
}
return null;
}
function normalizePosting(p,url){
const org=typeof p.hiringOrganization==='string'?{name:p.hiringOrganization}:(p.hiringOrganization||{});
const addr=[].concat(p.jobLocation||[])[0]?.address||{};
const region=String(addr.addressRegion||'').trim();
const state=US_STATES_SRV[region.toUpperCase()]?region.toUpperCase():STATE_BY_NAME[region.toLowerCase()]||'';
const et=[].concat(p.employmentType||[]).join(' ');
const bs=p.baseSalary||p.estimatedSalary||{};
const v=(Array.isArray(bs)?bs[0]:bs)?.value??bs;
const lo=Number(v?.minValue??v?.value??(typeof v==='number'?v:NaN)),hi=Number(v?.maxValue);
const money=n=>`${(bs.currency||'USD')==='USD'?'$':`${bs.currency} `}${n.toLocaleString('en-US',{maximumFractionDigits:n<1000?2:0})}`;
const unit=String(v?.unitText||bs.unitText||'').toLowerCase();
const salary=Number.isFinite(lo)&&lo>0?`${money(lo)}${Number.isFinite(hi)&&hi>lo?` - ${money(hi)}`:''}${unit?` / ${unit.replace('year','yr').replace('hour','hr')}`:''}`:'';
const logo=typeof org.logo==='string'?org.logo:org.logo?.url||'';
return{
title:decodeXml(p.title||''),text:pageText(decodeXml(p.description||'')).slice(0,12000),
company:decodeXml(org.name||''),website:[].concat(org.sameAs||org.url||[])[0]||'',logoUrl:/^https:\/\//.test(logo)?logo:'',
city:decodeXml(addr.addressLocality||''),state,country:String(addr.addressCountry?.name||addr.addressCountry||''),
remote:/TELECOMMUTE/i.test(String(p.jobLocationType||'')),
employmentType:/PART/i.test(et)?'Part-time':/CONTRACT/i.test(et)?'Contract':/TEMP/i.test(et)?'Temporary':/INTERN/i.test(et)?'Internship':/FULL/i.test(et)?'Full-time':'',
salary,datePosted:String(p.datePosted||''),validThrough:String(p.validThrough||''),applyUrl:url,
};
}
async function fetchJobPage(raw){
let u;
try{u=new URL(String(raw||'').trim());}catch{throw new Error('That does not look like a web address.');}
if(!['http:','https:'].includes(u.protocol)||PRIVATE_HOST.test(u.hostname)||/^[\d.]+$/.test(u.hostname)||!u.hostname.includes('.'))throw new Error('Use a public job link that starts with https://');
const ctl=new AbortController();
const timer=setTimeout(()=>ctl.abort(),12000);
let r;
try{
r=await fetch(u.href,{signal:ctl.signal,redirect:'follow',headers:{'User-Agent':'Mozilla/5.0 (compatible; SurveyorScoutJobImporter/1.0)',Accept:'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'}});
}catch{throw new Error(ctl.signal.aborted?`${u.hostname} took too long to answer.`:`Could not reach ${u.hostname}.`);}
finally{clearTimeout(timer);}
const host=u.hostname.replace(/^www\./,'');
if([401,403,429,999].includes(r.status))throw new Error(`${host} doesn't let other sites read its job pages.`);
if(r.status===404||r.status===410)throw new Error('That job page no longer exists.');
if(!r.ok)throw new Error(`${host} answered with an error (${r.status}).`);
const html=(await r.text()).slice(0,2500000);
const finalUrl=r.url||u.href;
const posting=findJobPosting(html);
const p=posting?normalizePosting(posting,finalUrl):null;
const text=p?.text||pageText(html.match(/<main\b[\s\S]*?<\/main>/i)?.[0]||html.match(/<body\b[\s\S]*<\/body>/i)?.[0]||html).slice(0,12000);
const title=p?.title||metaTag(html,'og:title')||decodeXml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||'');
if(!p&&(text.length<200||/\b(sign in|log in|join now) to (see|view|continue)|enable javascript|are you a robot|captcha/i.test(text.slice(0,1500)))){
throw new Error(`${host} hides this job behind a sign-in or robot check.`);
}
return{url:finalUrl,host:hostOf(finalUrl)||host,siteName:metaTag(html,'og:site_name')||host,title:title.slice(0,300),text,posting:p};
}
const asList=(v,n=12)=>(Array.isArray(v)?v:[]).map(x=>clean(String(x).replace(/^[•\-*\s]+/,''),300)).filter(Boolean).slice(0,n);
async function draftJobFromPage(page,me){
const p=page.posting||{};
let ai={};
if(await takeAiQuota(me.id)){
try{
const{content}=await aiChat({json:true,messages:[
{role:'system',content:`You turn a job post into a listing for a land-surveying jobs board. Use only facts stated in the post; "" or [] when unknown. Respond ONLY with JSON:
{"isJob":bool,"title":string,"summary":"2-4 sentence overview of the role, in the post's own words where possible","responsibilities":[string],"requirements":[string],"benefits":[string],"company":"the hiring employer, never the job board or a staffing agency; \\"\\" if hidden","companyWebsite":string,"employerType":"firm|government|recruiter|unknown","city":string,"state":"two-letter US code or \\"\\"","remote":bool,"employmentType":"Full-time|Part-time|Contract|Temporary|Internship|","salary":string,"experienceLevel":"Entry|Mid|Senior","license":"None|SIT/LSIT|PLS/RPLS/PSM|CST|FAA Part 107","fieldOfficeSplit":"Field-Heavy|Hybrid|Office-Heavy|Remote","equipment":[string],"contactEmail":string}`},
{role:'user',content:`Page: ${page.url}\nSite: ${page.siteName}\nTITLE: ${page.title}\n${p.company?`EMPLOYER (from the page's structured data): ${p.company}\n`:''}TEXT:\n${page.text.slice(0,7000)}`},
]});
ai=parse(String(content||'').replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,''),{});
}catch{ai={};}
}
const ex=structuredExtract({title:page.title,text:page.text,link:page.url,company:p.company,location:[p.city,p.state].filter(Boolean).join(', ')});
const str=k=>(typeof ai[k]==='string'?ai[k].trim():'');
const aiState=str('state').toUpperCase();
const pick=(val,allowed,fallback)=>(allowed.includes(val)?val:fallback);
const employer={
name:clean(p.company||str('company')||ex.company,200),
website:clean(p.website||str('companyWebsite'),300),
city:clean(p.city||str('city')||ex.city,100),
state:p.state||(US_STATES_SRV[aiState]?aiState:'')||ex.state||'',
employerType:['firm','government','recruiter'].includes(str('employerType'))?str('employerType'):ex.employerType||(GOV_RE.test(p.company||str('company'))?'government':'firm'),
contactEmail:clean(str('contactEmail')||ex.contactEmail,200),logoUrl:p.logoUrl||'',
};
const remote=!!(p.remote||ai.remote===true||ex.remote);
const summary=clean(str('summary'),3000);
const responsibilities=asList(ai.responsibilities),requirements=asList(ai.requirements),benefits=asList(ai.benefits);
const license=pick(str('license'),LICENSE_CHOICES,/PLS|PSM|RPLS/.test(ex.license)?'PLS/RPLS/PSM':/SIT/.test(ex.license)?'SIT/LSIT':'None');
const draft={
title:clean(p.title||str('title')||page.title.replace(/\s*[|–-]\s*[^|–-]+$/,''),200),
description:summary||clean(page.text,6000),
responsibilities,requirements,benefits,
location:[employer.city,employer.state].filter(Boolean).join(', ')||(remote?'Remote':''),
isRemote:remote,
salaryRange:clean(p.salary||str('salary')||ex.salary,200),
employmentType:pick(p.employmentType||str('employmentType')||ex.employmentType,['Full-time','Part-time','Contract','Temporary','Internship'],'Full-time'),
experienceLevel:pick(str('experienceLevel'),['Entry','Mid','Senior'],/senior|chief|director|manager|lead|pls|psm/i.test(page.title)?'Senior':/intern|trainee|entry|rod ?man|chainman|helper/i.test(page.title)?'Entry':'Mid'),
licenseRequired:license,
fieldOfficeSplit:remote?'Remote':pick(str('fieldOfficeSplit'),['Field-Heavy','Hybrid','Office-Heavy','Remote'],'Hybrid'),
equipmentStack:asList(ai.equipment,30).map(x=>x.slice(0,100)),
};
return{draft,employer,isJob:ai.isJob!==false,structured:!!page.posting,ai:!!summary};
}
async function directoryPlacement(employer){
if(!employer.name||employer.employerType==='recruiter')return{status:'none'};
const firms=await loadFirmIndex();
const m=matchFirm({company:employer.name,state:employer.state,website:employer.website,contactEmail:employer.contactEmail},firms);
const describe=async(id)=>{
const row=await one('SELECT id,data,owner_id FROM companies WHERE id=?',id);
const d=parse(row?.data);
return row?{id:row.id,name:d.name,slug:d.slug,city:d.address?.city||'',state:d.address?.state||'',claimed:!!row.owner_id}:null;
};
if(m.action==='attach')return{status:'existing',firm:await describe(m.companyId)};
if(m.action==='review')return{status:'possible',firm:await describe(m.companyId),score:Math.round(m.score*100)};
return{status:employer.state?'new':'needs_state'};
}
async function importJobPreview(me,body){
if(!me.id)return NS();
const companyId=clean(body.companyId,200);
if(!(await canManage(me,companyId,'jobs')))return fail('You cannot list jobs for this company.',403);
const recent=await one('SELECT COUNT(*)AS n FROM job_import_log WHERE user_id=? AND created_at>?',me.id,new Date(Date.now()-36e5).toISOString());
if(recent?.n>=30)return fail('Import limit reached (30 an hour). Try again later.',429);
await run('INSERT INTO job_import_log(user_id,created_at)VALUES(?,?)',me.id,now());
const url=clean(body.url,2000),text=clean(body.text,20000);
let page;
if(text.length>=80){
const lines=text.split('\n').map(l=>l.trim()).filter(Boolean);
page={url:url||'',host:hostOf(url),siteName:hostOf(url)||'pasted text',title:lines[0].slice(0,200),text,posting:null};
}else if(url){
try{page=await fetchJobPage(url);}
catch(e){return ok({error:`${e.message} Paste the job description instead.`,needText:true},422);}
}else return fail('Paste a link to the job post, or the full job text.');
const result=await draftJobFromPage(page,me);
if(!result.isJob&&!result.structured)return fail('That page doesn\'t look like a job post.',422);
const firmRow=await one('SELECT data FROM companies WHERE id=?',companyId);
const firm=parse(firmRow?.data);
const isAgency=firm.employerType==='recruiter';
const mismatch=!isAgency&&result.employer.name&&nameScore(result.employer.name,firm.name||'')<0.5
&&normalizeFirmName(result.employer.name)!==normalizeFirmName(firm.name)&&!(hostOf(result.employer.website)&&hostOf(result.employer.website)===hostOf(firm.website||''));
return ok({
...result,mismatch:mismatch?result.employer.name:null,forAgency:isAgency,
directory:isAgency?await directoryPlacement(result.employer):{status:'self'},
source:{url:page.url,host:page.host,siteName:page.siteName},
});
}
async function importLinks(me,body){
if(!me.isAdmin)return NA();
const batch=await one('SELECT*FROM import_batches WHERE id=?',body.batchId);
if(!batch)return NF();
const urls=[...new Set((Array.isArray(body.urls)?body.urls:[]).map(u=>clean(u,2000)).filter(Boolean))].slice(0,10);
if(!urls.length)return fail('Paste at least one job link.');
const t=now();
await run("INSERT OR IGNORE INTO feed_sources(id,name,grp,kind,enabled,status,note,created_at)VALUES('links','Pasted job links','Manual','manual',0,'Manual','Single job pages an admin pasted',?)",t);
const results=[];
for(const url of urls){
try{
const page=await fetchJobPage(url);
const p=page.posting||{};
const id=`fi-${(await sha(`links|${page.url}`)).slice(0,20)}`;
const item={title:page.title,link:page.url,guid:page.url,published:p.datePosted||'',text:page.text.slice(0,6000),company:p.company||'',
location:[p.city,p.state].filter(Boolean).join(', ')||(p.remote?'Remote':''),jobType:p.employmentType||'',website:p.website||''};
const pub=Date.parse(item.published)?new Date(Date.parse(item.published)).toISOString():'';
const r=await run(`INSERT OR IGNORE INTO feed_items(id,source_id,source_name,batch_id,link,title,published_at,excerpt,raw,decision,first_seen_at,last_seen_at)VALUES(?,'links',?,?,?,?,?,?,?,'pending',?,?)`,id,page.siteName.slice(0,80),batch.id,page.url.slice(0,1000),item.title,pub,item.text.slice(0,300),JSON.stringify(item),t,t);
results.push({url,title:item.title,company:item.company,status:r?.meta?.changes?'queued':'duplicate'});
}catch(e){results.push({url,status:'error',error:e.message});}
}
return ok({results});
}
async function loadFirmIndex(){
const rows=await all('SELECT id,data,owner_id FROM companies');
return rows.map(r=>{const d=parse(r.data);return{id:r.id,name:d.name||'',state:(d.address?.state||'').toUpperCase(),domain:hostOf(d.website||''),hidden:!!d.hiddenFromDirectory};});
}
function matchFirm(ex,firms){
const candidates=firms.filter(f=>!f.hidden);
const norm=normalizeFirmName(ex.company);
const domain=employerDomain(ex);
if(domain){
const byDomain=candidates.find(f=>f.domain&&f.domain===domain);
if(byDomain)return{action:'attach',companyId:byDomain.id,score:1,why:'same website'};
}
if(!norm)return{action:'unlisted',score:0};
const exact=candidates.find(f=>normalizeFirmName(f.name)===norm&&(!ex.state||!f.state||f.state===ex.state));
if(exact)return{action:'attach',companyId:exact.id,score:1,why:'same name'};
let best=null;
for(const f of candidates){
const s=nameScore(ex.company,f.name);
if(!best||s>best.s)best={f,s};
}
if(best&&best.s>=0.8&&(!ex.state||!best.f.state||best.f.state===ex.state))return{action:'attach',companyId:best.f.id,score:best.s,why:'similar name'};
if(best&&best.s>=0.5)return{action:'review',companyId:best.f.id,score:best.s};
return{action:'create',score:best?best.s:0};
}
async function nomWait(){const w=1100-(Date.now()-lastGeocodeAt);if(w>0)await sleep(w);lastGeocodeAt=Date.now();}
async function geocodeCityState(city,state,seed){
const key=`${city}|${state}`.toLowerCase();
const cached=await one('SELECT lat,lng FROM geocode_cache WHERE key=?',key);
if(cached)return{lat:cached.lat,lng:cached.lng};
let loc=null;
if(city){
await nomWait();
try{
const r=await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&city=${encodeURIComponent(city)}&state=${encodeURIComponent(US_STATES_SRV[state]?.[0]||state)}`,
{headers:{'User-Agent':'SurveyorScout/1.0 (websim project directory)',Accept:'application/json'}});
if(r.ok){const[hit]=await r.json();if(hit)loc={lat:Number(hit.lat),lng:Number(hit.lon)};}
}catch{}
}
if(!loc&&US_STATES_SRV[state]){
const h=parseInt((await sha(seed||key)).slice(0,6),16);
loc={lat:US_STATES_SRV[state][1]+((h%100)-50)/250,lng:US_STATES_SRV[state][2]+(((h>>8)%100)-50)/200};
}
if(loc)await run('INSERT OR REPLACE INTO geocode_cache(key,lat,lng)VALUES(?,?,?)',key,loc.lat,loc.lng);
return loc;
}
function defaultSourceState(s){
const host=hostOf(s.url);
if(s.type==='link'||!s.url)return[0,'link','Needs RSS setup (page link only)'];
if(/articles|tips|general updates/i.test(s.grp))return[0,'articles','Not job posts'];
if(/(indeed\.com|feedburner\.com|fetchrss\.com)$/.test(host))return[0,'jobs','Unavailable when checked (blocked or empty)'];
if(/All Forums/i.test(s.name))return[0,'jobs','Overlaps the Jobs Forum feed'];
if(/\b(Nigeria|Africa|Europe|Asia|India|Australia|Mexico|Antarctica|South America|Canada|UK)\b/i.test(s.name))return[0,'jobs','Outside the US (off by default)'];
if(CIVIL_RE.test(s.name))return[0,'jobs','Adjacent field (off by default)'];
return[1,'jobs','Ready'];
}
function jobSourceKey(value){
try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';u.hash='';u.searchParams.sort();return u.href;}catch{return '';}
}
async function importLoadSources(me,body){
if(!me.isAdmin)return NA();
const list=Array.isArray(body.sources)?body.sources.slice(0,500):[];
const before=(await one('SELECT COUNT(*)AS n FROM feed_sources')).n;
const stmts=[];
const existingKeys=new Set((await all('SELECT url,html_url FROM feed_sources')).map(r=>jobSourceKey(r.url||r.html_url)).filter(Boolean));
for(const s of list){
const src={name:clean(s.name,200),grp:clean(s.group,200),url:clean(s.url,1000),type:clean(s.type,20).toLowerCase(),htmlUrl:clean(s.htmlUrl,1000),note:clean(s.description,600)};
if(!src.name)continue;
const sourceKey=jobSourceKey(src.url||src.htmlUrl);
if(!sourceKey||existingKeys.has(sourceKey))continue;
existingKeys.add(sourceKey);
const id=`src-${(await sha(`${src.url||src.htmlUrl}|${src.name}`)).slice(0,16)}`;
const[enabled,kind,status]=defaultSourceState(src);
stmts.push(q(`INSERT OR IGNORE INTO feed_sources(id,name,grp,url,type,html_url,note,kind,enabled,status,fail_count,item_count,created_at)VALUES(?,?,?,?,?,?,?,?,?,?,0,0,?)`,id,src.name,src.grp,src.url,src.type,src.htmlUrl,src.note,kind,enabled,status,now()));
}
for(let i=0;i<stmts.length;i+=50)await ENV.DB.batch(stmts.slice(i,i+50));
const added=(await one('SELECT COUNT(*)AS n FROM feed_sources')).n-before;
return importListSources(me,added);
}
async function importListSources(me,added){
if(!me.isAdmin)return NA();
const rows=await all('SELECT*FROM feed_sources ORDER BY kind,grp,name');
return ok({added:added||0,sources:rows.map(r=>({id:r.id,name:r.name,group:r.grp,url:r.url,htmlUrl:r.html_url,note:r.note,type:r.type,kind:r.kind,
enabled:!!r.enabled,status:r.status,lastFetchedAt:r.last_fetched_at,lastError:r.last_error,failCount:r.fail_count,itemCount:r.item_count}))});
}
async function importToggleSource(me,id,body){
if(!me.isAdmin)return NA();
const r=await one('SELECT kind FROM feed_sources WHERE id=?',id);
if(!r)return NF();
if(r.kind==='link')return fail('This entry is a web page, not a feed. Create its RSS feed first.');
await run('UPDATE feed_sources SET enabled=?,fail_count=0,status=? WHERE id=?',body.enabled?1:0,body.enabled?'Ready':'Switched off',id);
return ok({success:true});
}
async function importCreateBatch(me,body,auto=false){
if(!auto&&!me.isAdmin)return fail('Admins only',403);
const id=uid('batch');
await run('INSERT INTO import_batches(id,user_id,username,dry_run,status,created_at,counts)VALUES(?,?,?,?,?,?,?)',
id,me.id||FEED_USER,me.username||'auto-refresh',body.dryRun===false?0:1,auto?'auto':'preview',now(),'{}');
return auto?id:ok({batchId:id});
}
async function importFetchSource(me,body,auto=false){
if(!auto&&!me.isAdmin)return fail('Admins only',403);
const src=await one('SELECT*FROM feed_sources WHERE id=?',body.sourceId);
const batch=await one('SELECT*FROM import_batches WHERE id=?',body.batchId);
if(!src||!batch)return auto?null:fail('Not found',404);
const t=now();
let xml='';
try{
const ctl=new AbortController();
const timer=setTimeout(()=>ctl.abort(),10000);
const r=await fetch(src.url,{signal:ctl.signal,headers:{'User-Agent':'Mozilla/5.0 (compatible; SurveyorScoutFeedReader/1.0)',Accept:'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'}});
clearTimeout(timer);
if(!r.ok)throw new Error(`HTTP ${r.status}`);
xml=(await r.text()).slice(0,1500000);
if(!/<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(xml))throw new Error('Not a supported RSS/Atom document');
}catch(e){
const fails=(src.fail_count||0)+1;
await run('UPDATE feed_sources SET last_fetched_at=?,last_error=?,fail_count=?,enabled=?,status=? WHERE id=?',
t,String(e?.message||e).slice(0,200),fails,!batch.dry_run&&fails>=3?0:src.enabled,!batch.dry_run&&fails>=3?'Paused after 3 failed fetches':'Fetch failed',src.id);
return auto?null:ok({sourceId:src.id,error:String(e?.message||e),newItems:0});
}
const items=parseFeed(xml);
const ids=[];
const inserts=[];
for(const it of items){
const id=`fi-${(await sha(`${src.id}|${it.guid||it.link||it.title}`)).slice(0,20)}`;
if(ids.includes(id))continue;
ids.push(id);
const pub=Date.parse(it.published)?new Date(Date.parse(it.published)).toISOString():'';
inserts.push(q(`INSERT INTO feed_items(id,source_id,source_name,batch_id,link,title,published_at,excerpt,raw,decision,first_seen_at,last_seen_at)VALUES(?,?,?,?,?,?,?,?,?,'pending',?,?)ON CONFLICT(id)DO UPDATE SET last_seen_at=excluded.last_seen_at`,
id,src.id,src.name,batch.id,it.link.slice(0,1000),it.title,pub,it.text.slice(0,300),JSON.stringify({...it,text:it.text.slice(0,4000)}),t,t));
}
const before=ids.length?(await one(`SELECT COUNT(*)AS n FROM feed_items WHERE id IN(${ids.map(()=>'?').join(',')})`,...ids)).n:0;
inserts.push(q("UPDATE feed_sources SET last_fetched_at=?,last_error=NULL,fail_count=0,status='Ready',item_count=? WHERE id=?",t,items.length,src.id));
await ENV.DB.batch(inserts);
const added=ids.length-before;
if(!batch.dry_run)await closeStaleImportedJobs(src.id);
return auto?added:ok({sourceId:src.id,newItems:added,itemsInFeed:items.length});
}
async function closeStaleImportedJobs(sourceId){
const cutoffSeen=new Date(Date.now()-14*864e5).toISOString();
const cutoffPub=new Date(Date.now()-60*864e5).toISOString();
const rows=await all(`SELECT j.id,j.data FROM feed_items fi JOIN jobs j ON j.id=fi.job_id AND j.user_id=? WHERE fi.source_id=? AND fi.decision='imported' AND json_extract(j.data,'$.status')='active' AND(fi.last_seen_at<? OR(fi.published_at!='' AND fi.published_at<?))LIMIT 40`,FEED_USER,sourceId,cutoffSeen,cutoffPub);
if(!rows.length)return;
const t=now();
await ENV.DB.batch(rows.map(r=>q('UPDATE jobs SET data=? WHERE id=?',JSON.stringify({...parse(r.data),status:'closed',closedBy:'import-expiry',closedAt:t}),r.id)));
}
async function importProcess(me,body,auto=false){
if(!auto&&!me.isAdmin)return fail('Admins only',403);
const settings=await importSettings();
const limit=Math.min(Math.max(Number(body.limit)||5,1),10);
const pending=await all("SELECT*FROM feed_items WHERE batch_id=? AND decision='pending' LIMIT ?",body.batchId,limit);
const firms=await loadFirmIndex();
const maxAge=Date.now()-settings.maxAgeDays*864e5;
for(const row of pending){
const raw=parse(row.raw,{});
raw.sourceName=row.source_name;
const setDecision=(decision,reason,ex)=>run('UPDATE feed_items SET decision=?,reason=?,extracted=? WHERE id=?',decision,reason||null,ex?JSON.stringify(ex):null,row.id);
const text=`${raw.title}\n${raw.text}`;
if(JUNK_TITLE.test(raw.title)||!raw.link){await setDecision('skipped','Not a job post');continue;}
if(row.published_at&&Date.parse(row.published_at)<maxAge){await setDecision('skipped',`Older than ${settings.maxAgeDays} days`);continue;}
if(!settings.includeCivil&&CIVIL_RE.test(raw.title)&&!SURVEY_RE.test(raw.title.replace(/quantity surveyor/i,''))){await setDecision('skipped','Adjacent field (civil / quantity surveying)');continue;}
let ex=structuredExtract(raw);
const keywordHit=SURVEY_RE.test(raw.title.replace(/quantity surveyor/gi,''))||TEXT_SURVEY.test(raw.text||'')||(settings.includeGis&&GIS_RE.test(raw.title));
const needAi=!keywordHit||!ex.company||!ex.state;
if(needAi){
try{
const ai=await aiExtract(raw,ex);
if(!ai.isJob){await setDecision('skipped','Not a job post',ai);continue;}
const fieldOk=ai.field==='land surveying'||(settings.includeGis&&ai.field==='gis')||(settings.includeCivil&&ai.field==='civil');
if(!keywordHit&&(!ai.related||!fieldOk)){await setDecision('skipped','Not surveying-related',ai);continue;}
ex={...ex,...ai};
}catch(e){
if(!keywordHit){await setDecision('skipped','Could not classify (AI unavailable)',ex);continue;}
}
}
const isUS=!!ex.state||/^(us|usa|united states)/i.test(ex.country||'');
if(settings.usOnly&&!isUS){await setDecision('skipped','Outside the US',ex);continue;}
if(!ex.employerType)ex.employerType=GOV_RE.test(ex.company||'')?'government':ex.company?'firm':'unknown';
if(ex.employerType==='government'&&!settings.includeGovernment){await setDecision('skipped','Government employer (off in settings)',ex);continue;}
if(!TITLE_SURVEY.test(ex.title||raw.title)&&!TITLE_SURVEY.test(raw.title)&&!TEXT_SURVEY.test(text)){await setDecision('skipped','Not surveying-related',ex);continue;}
if(ex.employerType==='recruiter')ex.company='';
if(!ex.company&&ex.employerType!=='recruiter'){
const lead=raw.title.match(/^(.{3,60}?)\s+[-–—]\s+/);
if(lead&&!SURVEY_RE.test(lead[1])&&!/\b(job|opportunity|position|hiring|wanted)\b/i.test(lead[1])){
ex.company=lead[1].trim();
if(GOV_RE.test(ex.company))ex.employerType='government';
}
}
if(ex.city)ex.city=ex.city.split(/\s+or\s+|\s*\/\s*|\s*&\s*/i)[0].trim();
const m=matchFirm(ex,firms);
ex.action=m.action;ex.matchCompanyId=m.companyId||null;ex.matchScore=Math.round((m.score||0)*100)/100;ex.matchWhy=m.why||'';
if(ex.action==='create'&&!isUS)ex.action='unlisted';
if(m.action==='review'){
await setDecision('review',`Possible match (${Math.round(m.score*100)}%)`,ex);
await run('INSERT OR IGNORE INTO firm_match_queue(id,item_id,batch_id,extracted_name,state,candidate_company_id,score,status,created_at)VALUES(?,?,?,?,?,?,?,?,?)',
`fmq-${row.id}`,row.id,row.batch_id,ex.company,ex.state||'',m.companyId,m.score,'pending',now());
}else{
await setDecision('ready',null,ex);
}
}
const left=await one("SELECT COUNT(*)AS n FROM feed_items WHERE batch_id=? AND decision='pending'",body.batchId);
return auto?left.n:ok({processed:pending.length,remaining:left.n});
}
function guessServices(title){
const s=[];
if(/boundary|cadastral|plat|alta/i.test(title))s.push('Boundary Surveys');
if(/alta/i.test(title))s.push('ALTA/NSPS Surveys');
if(/construction|layout|staking/i.test(title))s.push('Construction Layout');
if(/topo/i.test(title))s.push('Topographic Surveys');
if(/gis|mapping/i.test(title))s.push('GIS & Mapping');
if(/lidar|scann|photogramm|drone|uas/i.test(title))s.push('LiDAR & Photogrammetry');
if(/hydro/i.test(title))s.push('Hydrographic Surveys');
if(/geodetic|gnss|gps/i.test(title))s.push('Geodetic Surveying');
return s.length?s:['Land Surveying'];
}
const slugify=s=>String(s||'').toLowerCase().replace(/&/g,'and').replace(/[^a-z0-9\s-]/g,'').trim().replace(/\s+/g,'-').slice(0,80);
async function createDirectoryFirm(ex,firms,{note,source,servicesText}){
const t=now();
const loc=await geocodeCityState(ex.city||'',ex.state||'',ex.company);
const companyId=`comp-feed-${(await sha(`${normalizeFirmName(ex.company)}|${ex.state||''}`)).slice(0,16)}`;
const services=guessServices(servicesText||ex.title||'');
const website=ex.website?(/^https?:\/\//i.test(ex.website)?ex.website:`https://${ex.website}`):(employerDomain(ex)?`https://${employerDomain(ex)}`:'');
const data={
name:clean(ex.company,200),slug:`${slugify(ex.company)}-${(ex.state||'us').toLowerCase()}`,
address:{street:'',city:clean(ex.city,100),state:clean(ex.state,5),zip:''},
location:loc||undefined,services:[],specialization:[],leads:{services},
tagline:`${ex.employerType==='government'?'Public agency':'Surveying employer'} · hiring ${clean(ex.title,80)}`,
website,email:ex.contactEmail||'',phone:'',employerType:ex.employerType==='government'?'government':'firm',isHiring:true,
importedNote:note,source,
};
const r=await run('INSERT OR IGNORE INTO companies(id,user_id,data,created_at,updated_at)VALUES(?,?,?,?,?)',companyId,FEED_USER,JSON.stringify(data),t,t);
if(r?.meta?.changes)firms?.push({id:companyId,name:data.name,state:(data.address.state||'').toUpperCase(),domain:hostOf(website),hidden:false});
return{companyId,created:!!r?.meta?.changes,name:data.name};
}
async function commitItem(row,batchId,firms,fresh=null,opts={}){
const ex=parse(row.extracted,{});
const t=now();
const source={type:'feed',sourceId:row.source_id,sourceName:row.source_name,link:row.link,batchId,itemId:row.id};
let action=ex.forcedAction||ex.action;
let companyId=ex.forcedCompanyId||null;
if(!ex.forcedAction&&(action==='create'||action==='attach')){
const m=matchFirm(ex,firms);
if(m.action==='attach'){action='attach';companyId=m.companyId;}
else if(m.action==='create')action='create';
else if(m.action==='review')action=ex.action==='attach'?'attach':'create';
if(action==='attach'&&!companyId)companyId=ex.matchCompanyId;
}
if(action==='attach'&&!companyId)action='create';
if(action==='create'&&!ex.company)action='unlisted';
if(action==='unlisted'){
companyId=`unlisted-${row.source_id}`;
await run('INSERT OR IGNORE INTO companies(id,user_id,data,created_at,updated_at)VALUES(?,?,?,?,?)',companyId,FEED_USER,
JSON.stringify({name:`Unlisted employer · ${row.source_name}`,slug:companyId,hiddenFromDirectory:true,address:{city:'',state:''},services:[],specialization:[],
tagline:'Jobs whose employer is not named in the original post',source}),t,t);
}else if(action==='create'){
companyId=(await createDirectoryFirm(ex,firms,{note:`Added from a ${row.source_name} job listing`,source,servicesText:`${ex.title} ${row.excerpt||''}`})).companyId;
}
const jobId=`job-feed-${row.id.slice(3,23)}`;
const location=[ex.city,ex.state].filter(Boolean).join(', ')||(ex.remote?'Remote':ex.country||'Location not stated');
const posted=row.published_at?row.published_at.slice(0,10):'';
const job={
title:clean(ex.title||row.title,200),description:clean(`${row.excerpt||''}${(row.excerpt||'').length>=300?'…':''}\n\nRead the full posting and apply on ${row.source_name}.`,1200),
employmentType:ex.employmentType||'Unknown',salaryRange:opts.salary!==undefined?opts.salary:reliableSalary(ex.salary).text,experienceLevel:/senior|chief|director|manager|lead|pls|psm/i.test(ex.title||'')?'Senior':/intern|trainee|entry|rod ?man|chainman|helper/i.test(ex.title||'')?'Entry':'Mid',
location,isRemote:!!ex.remote,postedDate:posted,applyUrl:opts.applyUrl||row.link,originalUrl:row.link,
...(opts.lastCheckedAt?{lastCheckedAt:opts.lastCheckedAt}:{}),...(opts.alsoListedOn?.length?{alsoListedOn:opts.alsoListedOn}:{}),contactEmail:ex.contactEmail||undefined,licenseRequired:ex.license||undefined,
status:'active',slug:`${slugify(ex.title||row.title)}-${row.id.slice(3,9)}`,imported:true,source,
expiresAt:new Date((Date.parse(posted)||Date.now())+60*864e5).toISOString().slice(0,10),employerHidden:action==='unlisted',
country:ex.country||undefined,workLocation:ex.city||ex.state||ex.country?{city:ex.city||'',state:ex.state||'',country:ex.country||''}:undefined,
};
const firm=await one('SELECT owner_id,data FROM companies WHERE id=?',companyId);
if(firm?.owner_id){
const preference=parse(firm.data).allowImportedJobs||'ask';
job.status=preference==='yes'?'active':preference==='no'?'closed':'pending_owner';
if(job.status==='pending_owner')job.ownerReviewDeadline=new Date(Date.now()+7*864e5).toISOString();
}
const ins=await run('INSERT OR IGNORE INTO jobs(id,user_id,company_id,data,created_at,updated_at)VALUES(?,?,?,?,?,?)',jobId,FEED_USER,companyId,JSON.stringify(job),t,t);
if(ins?.meta?.changes&&firm?.owner_id)await notifyOwner(companyId,job.status==='pending_owner'?'Imported job awaiting your approval':'Imported job attached to your firm',
`${job.title}${job.status==='pending_owner'?'. Review within 7 days; otherwise it will be closed.':job.status==='closed'?'. Closed under your import preference.':''}`,`import:${jobId}`);
if(ins?.meta?.changes)await enqueueRecoEvent('job',jobId);
if(fresh&&ins?.meta?.changes)fresh.push({id:jobId,job,companyName:action==='unlisted'?'':clean(ex.company,200)});
await run("UPDATE feed_items SET decision='imported',job_id=?,company_id=?,batch_id=?,reason=? WHERE id=?",jobId,companyId,batchId,action,row.id);
return action;
}
async function importCommit(me,body,auto=false){
if(!auto&&!me.isAdmin)return fail('Admins only',403);
const batch=await one('SELECT*FROM import_batches WHERE id=?',body.batchId);
if(!batch)return auto?0:fail('Not found',404);
if(batch.undone_at)return fail('This import was undone.',409);
const limit=Math.min(Math.max(Number(body.limit)||5,1),10);
const rows=await all("SELECT*FROM feed_items WHERE batch_id=? AND decision='ready' LIMIT ?",batch.id,limit);
const outcome=await commitReviewed(rows,auto?{id:null,username:'system',isAdmin:true}:me);
const left=await one("SELECT COUNT(*)AS n FROM feed_items WHERE batch_id=? AND decision='ready'",batch.id);
if(!left.n)await run("UPDATE import_batches SET dry_run=0,status=CASE WHEN status='auto' THEN 'auto' ELSE 'imported' END,committed_at=? WHERE id=?",now(),batch.id);
return auto?rows.length:ok({committed:outcome.published,held:outcome.held,remaining:left.n});
}
async function importBatchReport(me,id){
if(!me.isAdmin)return NA();
const batch=await one('SELECT*FROM import_batches WHERE id=?',id);
if(!batch)return NF();
const rows=await all('SELECT id,source_name,title,link,published_at,decision,reason,extracted,job_id,company_id FROM feed_items WHERE batch_id=? ORDER BY decision,source_name LIMIT 2000',id);
const counts={total:rows.length,pending:0,ready:0,review:0,skipped:0,imported:0,undone:0,attach:0,create:0,unlisted:0,newFirms:0};
const newFirmNames=new Set();
const skippedReasons={};
const items=rows.map(r=>{
const ex=parse(r.extracted,{});
counts[r.decision]=(counts[r.decision]||0)+1;
const action=r.decision==='imported'?r.reason:ex.forcedAction||ex.action;
if(r.decision==='ready'||r.decision==='imported'){
if(action)counts[action]=(counts[action]||0)+1;
if(action==='create')newFirmNames.add(`${normalizeFirmName(ex.company)}|${ex.state||''}`);
}
if(r.decision==='skipped')skippedReasons[r.reason]=(skippedReasons[r.reason]||0)+1;
return{id:r.id,source:r.source_name,title:ex.title||r.title,link:r.link,published:r.published_at,decision:r.decision,reason:r.decision==='imported'?'':r.reason,
action,company:ex.company||'',city:ex.city||'',state:ex.state||'',matchCompanyId:ex.forcedCompanyId||ex.matchCompanyId||r.company_id||null,matchWhy:ex.matchWhy||''};
});
counts.newFirms=newFirmNames.size;
return ok({batch:{id:batch.id,dryRun:!!batch.dry_run,status:batch.status,createdAt:batch.created_at,committedAt:batch.committed_at,undoneAt:batch.undone_at,username:batch.username},counts,skippedReasons,items});
}
async function importListBatches(me){
if(!me.isAdmin)return NA();
const rows=await all(`SELECT b.*,(SELECT COUNT(*)FROM feed_items fi WHERE fi.batch_id=b.id AND fi.decision='imported')AS imported_n,(SELECT COUNT(*)FROM feed_items fi WHERE fi.batch_id=b.id)AS total_n FROM import_batches b ORDER BY b.created_at DESC LIMIT 50`);
return ok({batches:rows.map(b=>({id:b.id,dryRun:!!b.dry_run,status:b.status,createdAt:b.created_at,committedAt:b.committed_at,undoneAt:b.undone_at,username:b.username,imported:b.imported_n,total:b.total_n,undoReport:parse(b.counts,{})}))});
}
async function importDiscard(me,id){
if(!me.isAdmin)return NA();
await ENV.DB.batch([
q("DELETE FROM feed_items WHERE batch_id=? AND decision IN('pending','ready','review','skipped')",id),
q("DELETE FROM firm_match_queue WHERE batch_id=? AND status='pending'",id),
q("UPDATE import_batches SET status='discarded' WHERE id=? AND status='preview'",id),
]);
return ok({success:true});
}
async function importUndo(me,id){
if(!me.isAdmin)return NA();
const batch=await one('SELECT*FROM import_batches WHERE id=?',id);
if(!batch)return NF();
if(batch.undone_at)return fail('Already undone.',409);
const report={jobsRemoved:0,jobsKept:0,firmsRemoved:0,firmsKept:0};
const items=await all(`SELECT fi.id,fi.job_id,j.user_id,j.data,j.created_at,j.updated_at,(SELECT COUNT(*)FROM applications a WHERE a.job_id=fi.job_id)AS apps FROM feed_items fi LEFT JOIN jobs j ON j.id=fi.job_id WHERE fi.batch_id=? AND fi.decision='imported'`,id);
const writes=[];
const removedJobs=new Set();
for(const it of items){
if(!it.user_id)continue;
if(it.user_id===FEED_USER&&it.updated_at===it.created_at&&!it.apps&&parse(it.data).closedBy!=='owner'){
writes.push(q('DELETE FROM jobs WHERE id=?',it.job_id),q("UPDATE feed_items SET decision='undone' WHERE id=?",it.id));
removedJobs.add(it.job_id);report.jobsRemoved++;
}else report.jobsKept++;
}
const firms=await all(`SELECT c.id,c.owner_id,c.created_at,c.updated_at,(SELECT COUNT(*)FROM claims WHERE company_id=c.id)AS claims,(SELECT COUNT(*)FROM reviews WHERE company_id=c.id)AS reviews,(SELECT GROUP_CONCAT(id,char(31))FROM jobs WHERE company_id=c.id)AS job_ids FROM companies c WHERE c.user_id=? AND json_extract(c.data,'$.source.batchId')=?`,FEED_USER,id);
for(const c of firms){
const jobsLeft=(c.job_ids?c.job_ids.split('\u001f'):[]).filter(j=>!removedJobs.has(j)).length;
if(!c.owner_id&&c.updated_at===c.created_at&&!jobsLeft&&!c.claims&&!c.reviews){
writes.push(q('DELETE FROM companies WHERE id=?',c.id),q('DELETE FROM company_flags WHERE company_id=?',c.id));report.firmsRemoved++;
}else report.firmsKept++;
}
for(let i=0;i<writes.length;i+=200)await ENV.DB.batch(writes.slice(i,i+200));
await run("UPDATE import_batches SET undone_at=?,status='undone',counts=? WHERE id=?",now(),JSON.stringify(report),id);
await audit(me,'import.undo','import',id,`Job import from ${String(batch.created_at).slice(0,10)}`,report);
return ok({success:true,...report});
}
async function importReviewList(me){
if(!me.isAdmin)return NA();
const rows=await all(`SELECT q.*,fi.title,fi.link,fi.source_name,fi.extracted,c.data AS cdata FROM firm_match_queue q JOIN feed_items fi ON fi.id=q.item_id LEFT JOIN companies c ON c.id=q.candidate_company_id WHERE q.status='pending' ORDER BY q.created_at DESC LIMIT 200`);
return ok({queue:rows.map(r=>{const ex=parse(r.extracted,{});const c=parse(r.cdata,{});return{
id:r.id,itemId:r.item_id,batchId:r.batch_id,jobTitle:ex.title||r.title,link:r.link,source:r.source_name,extractedName:r.extracted_name,state:r.state,score:r.score,
candidate:r.candidate_company_id?{id:r.candidate_company_id,name:c.name||'(removed)',city:c.address?.city||'',state:c.address?.state||''}:null};})});
}
async function importReviewDecide(me,id,body){
if(!me.isAdmin)return NA();
const qrow=await one('SELECT*FROM firm_match_queue WHERE id=?',id);
if(!qrow||qrow.status!=='pending')return fail('Already decided',409);
const item=await one('SELECT*FROM feed_items WHERE id=?',qrow.item_id);
if(!item)return NF();
const ex=parse(item.extracted,{});
if(body.action==='skip'){
await run("UPDATE feed_items SET decision='skipped',reason='Skipped by admin' WHERE id=?",item.id);
}else{
if(body.action==='merge'){ex.forcedAction='attach';ex.forcedCompanyId=clean(body.companyId,100)||qrow.candidate_company_id;}
else{ex.forcedAction='create';}
await run("UPDATE feed_items SET decision='ready',reason=NULL,extracted=? WHERE id=?",JSON.stringify(ex),item.id);
const batch=await one('SELECT*FROM import_batches WHERE id=?',item.batch_id);
if(batch&&!batch.dry_run&&!batch.undone_at){
const fresh=[];
await commitItem({...item,extracted:JSON.stringify(ex)},batch.id,await loadFirmIndex(),fresh);
await later(notifyJobAlerts(fresh));
}
}
await run('UPDATE firm_match_queue SET status=?,decided_at=? WHERE id=?',body.action==='merge'?'merged':body.action==='skip'?'skipped':'created',now(),id);
return ok({success:true});
}
async function importGetSettings(me){
if(!me.isAdmin)return NA();
return ok({settings:await importSettings()});
}
async function importPutSettings(me,body){
if(!me.isAdmin)return NA();
const cur=await importSettings();
const next={...cur};
for(const k of['usOnly','includeGis','includeCivil','includeGovernment','autoRefresh'])if(k in body)next[k]=!!body[k];
if('maxAgeDays'in body)next.maxAgeDays=Math.min(Math.max(Number(body.maxAgeDays)||90,7),365);
await run(`INSERT INTO kv_cache(key,value,updated_at)VALUES('import_settings',?,?)${KVU}`,JSON.stringify(next),now());
return ok({settings:next});
}
let autoRefreshRunning=false;
async function maybeAutoRefresh(){
if(autoRefreshRunning)return;
autoRefreshRunning=true;
try{
if((await ownerMaintenance()).processed)return;
const settings=await importSettings();
if(!settings.autoRefresh)return;
const approved=await one("SELECT id FROM import_batches WHERE status='imported' AND undone_at IS NULL LIMIT 1");
if(!approved)return;
const me={id:null,username:null,isAdmin:false};
const open=await one(`SELECT fi.batch_id,fi.decision FROM feed_items fi JOIN import_batches b ON b.id=fi.batch_id WHERE b.status='auto' AND b.undone_at IS NULL AND fi.decision IN('pending','ready')ORDER BY fi.decision='pending' DESC LIMIT 1`);
if(open?.decision==='pending'){await importProcess(me,{batchId:open.batch_id,limit:3},true);return;}
// Ready rows stay staged for a separate explicit operator approval.
if(open?.decision==='ready')await run("UPDATE import_batches SET status='preview' WHERE id=? AND status='auto'",open.batch_id);
const due=new Date(Date.now()-6*36e5).toISOString();
const src=await one("SELECT id FROM feed_sources WHERE enabled=1 AND kind='jobs' AND COALESCE(last_fetched_at,'')<? ORDER BY COALESCE(last_fetched_at,'')ASC LIMIT 1",due);
if(!src)return;
const today=await one("SELECT id FROM import_batches WHERE status='auto' AND dry_run=1 AND undone_at IS NULL AND created_at>? ORDER BY created_at DESC LIMIT 1",new Date(Date.now()-864e5).toISOString());
const batchId=today?.id||await importCreateBatch(me,{dryRun:true},true);
await importFetchSource(me,{batchId,sourceId:src.id},true);
}catch(e){
console.warn('auto refresh failed:',e?.message||e);
}finally{
autoRefreshRunning=false;
}
}
