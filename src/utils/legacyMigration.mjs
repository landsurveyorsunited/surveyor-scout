// Local, preview-only legacy URL proposals. Never installs redirect rules.
export const LEGACY_SITES = Object.freeze({
  '1936': { name:'Jobs', host:'jobs.landsurveyorsunited.org', root:'/jobs', detail:'job', feeds:'jobs' },
  '1946': { name:'Directory', host:'directory.landsurveyorsunited.com', root:'/directory', detail:'surveyor', feeds:null },
  '3053': { name:'Smarketplace', host:'rss.smarketplace.org', root:'/marketplace', detail:'item', feeds:'marketplace' },
});
export const SCOUT_ORIGIN='https://www.surveyorscout.com';
const states=new Set(['pending','expired','unmatched','spam','rejected']);
const knownFields=['siteId','oldUrl','targetUrl','classification','evidence'];
const maxRows=2500;
function parseCsv(input) {
  let rows=[],row=[],field='',quoted=false,closed=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(quoted){if(c==='"'){if(input[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(c==='"'&&!closed&&!field){quoted=true;continue;}
    if(c===','||c==='\n'||c==='\r'){
      row.push(field);field='';closed=false;
      if(c!==','){if(c==='\r'&&input[i+1]==='\n')i++;if(row.some(Boolean))rows.push(row);row=[];}
      continue;
    }
    if(closed||c==='"')throw new Error('Invalid quoted CSV field.');
    field+=c;
  }
  if(quoted)throw new Error('Unclosed CSV field.');
  if(field||row.length){row.push(field);if(row.some(Boolean))rows.push(row);}
  if(!rows.length)throw new Error('CSV is empty.');
  const headers=rows.shift();
  if(new Set(headers).size!==headers.length||!headers.includes('oldUrl')||headers.some(h=>!knownFields.includes(h)))throw new Error('CSV headers must use siteId, oldUrl, targetUrl, classification, evidence; oldUrl is required.');
  return rows.map((r,i)=>{if(r.length!==headers.length)throw new Error('Invalid CSV row '+(i+2));return Object.fromEntries(headers.map((f,j)=>[f,r[j]]));});
}
function url(v){
 if(typeof v!=='string'||v.length>1500||/[\u0000-\u0020\u007f\\]/.test(v))throw new Error('Invalid URL.');
 const u=new URL(v);
 if(u.username||u.password||u.hash||u.port||!['http:','https:'].includes(u.protocol))throw new Error('Credentials, fragments and non-web URLs are not allowed.');
 // No secrets/tokens in an exported mapping.
 if([...u.searchParams.keys()].some(k=>/(token|key|secret|password|code|auth|session|email)/i.test(k)))throw new Error('Sensitive query parameters are not allowed.');
 return u;
}
function sourceInfo(v,explicit){
 const u=url(v),siteId=Object.keys(LEGACY_SITES).find(k=>LEGACY_SITES[k].host===u.hostname);
 if(!siteId||explicit&&String(explicit)!==siteId)throw new Error('Unknown or mismatched legacy host.');
 const path=u.pathname.replace(/\/+$/,'')||'/';
 const id=path.match(/^\/(?:item\/)?(\d+)(?:\/[^/]+)?$/)?.[1]||null;
 if(path.startsWith('/admin')||path.startsWith('/account'))throw new Error('Private source paths are not allowed.');
 const siteFeed=path.match(/^\/site\/contents\/feed\/(\d+)(?:\/[^/]+)?$/);
 const siteMap=path.match(/^\/site\/contents\/site-map\/(\d+)$/);
 if((siteFeed&&siteFeed[1]!==siteId)||(siteMap&&siteMap[1]!==siteId))throw new Error('Mismatched HelloBox site ID in feed or sitemap path.');
 const kind=id?'detail':siteMap||path==='/system/feeds/sitemap'||path==='/sitemap'||path==='/sitemap.xml'?'sitemap':siteFeed||/^\/feed(?:\/|$)/.test(path)?'feed':path==='/'?'home':'collection';
 return {siteId,oldUrl:u.href,legacyId:id,kind,identity:id?siteId+':item:'+id:siteId+':'+path+u.search};
}
export function targetInfo(v,source){
 if(!v)return '';
 const u=url(v),site=LEGACY_SITES[source.siteId];
 if(u.origin!==SCOUT_ORIGIN)throw new Error('Target must use the canonical HTTPS Scout origin.');
 const p=u.pathname.replace(/\/+$/,'')||'/';
 if(source.kind==='detail'&&!new RegExp('^/'+site.detail+'/[a-zA-Z0-9_-]+$').test(p))throw new Error('A detail URL needs an exact matching public entity; no homepage fallback.');
 if(source.kind==='feed'){
  const scoped=site.feeds==='jobs'&&/^\/api\/feeds\/jobs\/(?:country|region|role|lane)\/[a-zA-Z0-9_-]+\.xml$/.test(p);
  if(u.pathname!==p||u.search||!site.feeds||(!scoped&&!new RegExp('^/api/feeds/'+site.feeds+'(?:/[a-zA-Z0-9_-]+)?\\.xml$').test(p)))throw new Error('Feed mappings require the matching canonical Scout XML endpoint; Directory feed has no validated equivalent.');
 }
 if(source.kind==='sitemap'&&(u.pathname!=='/sitemap.xml'||u.search))throw new Error('Sitemap mapping requires the exact canonical Scout /sitemap.xml.');
 if(['home','collection'].includes(source.kind)&&p!==site.root&&!new RegExp('^'+site.root+'/[a-zA-Z0-9_-]+$').test(p))throw new Error('Collection mappings require the equivalent public section or collection.');
 return u.href;
}
export function importProposals(text){
 if(typeof text!=='string'||text.length>2*1024*1024)throw new Error('Limit: 2 MB mapping file.');
 text=text.replace(/^\ufeff/,'').trim();
 let input;
 if(text.startsWith('{')||text.startsWith('[')){const parsed=JSON.parse(text);input=Array.isArray(parsed)?parsed:parsed.proposals;}
 else input=parseCsv(text);
 if(!Array.isArray(input)||!input.length||input.length>maxRows)throw new Error('Provide 1–2500 proposals.');
 return input.map((r,i)=>{
   if(!r||typeof r!=='object'||Array.isArray(r))throw new Error('Invalid row '+(i+1));
   try {
     const s=sourceInfo(r.oldUrl,r.siteId),targetUrl=targetInfo(r.targetUrl,s);
     const classification=states.has(r.classification)?r.classification:'pending';
     return {...s,row:i+1,targetUrl,classification,evidence:typeof r.evidence==='string'?r.evidence.slice(0,500):'',verification:null,decision:'pending'};
   }catch(e){throw new Error('Row '+(i+1)+': '+e.message);}
 });
}
export function analyzeProposals(proposals){
 const groups=new Map(), seen=new Map();
 for(const r of proposals){const a=groups.get(r.identity)||[];a.push(r);groups.set(r.identity,a);}
 return proposals.map(r=>{
   const a=groups.get(r.identity);
   const targets=new Set(a.map(x=>x.targetUrl).filter(Boolean));
   const conflict=targets.size>1||new Set(a.map(x=>x.classification)).size>1;
   const normalized=new URL(r.oldUrl);normalized.protocol='https:';
   const key=normalized.href;
   const duplicate=seen.has(key);seen.set(key,true);
   const blocker=conflict?'Conflicting alias targets or classifications':duplicate?'Duplicate source URL':r.classification!=='pending'?r.classification:!r.targetUrl?'Unmatched':null;
   return {...r,blocker,aliasCount:a.length,eligible:!blocker&&(r.verification?.record==='confirmed'||(r.kind!=='detail'&&r.verification?.record==='manual'))&&r.verification?.publicHttp===200&&!!r.evidence.trim()&&r.decision==='approved'};
 });
}
export function exportPreview(proposals){
 const rows=analyzeProposals(proposals);
 const reviewed=rows.filter(r=>r.eligible);
 return {format:'scout-legacy-migration-preview-v1', generatedAt:new Date().toISOString(),proposals:rows,
   approvedPreview:reviewed.map(r=>({source:r.oldUrl,target:r.targetUrl,siteId:r.siteId,legacyId:r.legacyId,action:'PROPOSED_301_ONLY'})),
   rollback:reviewed.map(r=>({source:r.oldUrl,target:r.targetUrl,action:'REMOVE_ONLY_THIS_PROPOSED_RULE_IF_LATER_INSTALLED',previousRule:'UNKNOWN_CONFIRM_BACKUP_BEFORE_CUTOVER'})),
   warning:'Review only. No redirects installed. Preserve previous host and export its exact rules before cutover.'};
}
