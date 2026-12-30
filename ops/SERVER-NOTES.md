# server.js notes

These explanations used to be comments inside `server.js`. They were moved here because the websim backend file has a 1,000,000-byte limit (see ops/SETUP.md). Each note is listed under the start of the code line it sat above; search `server.js` for that text.

**`function ics(name,events,stampAt=Date.now(),feed=false){`**

events: [uid, start, minutes (0 = all-day), summary, description]

**`const TEXT_KEYS=['AI_SYSTEM','MARVIN_ACTIONS','MARVIN_PUBLIC','MARVIN_OWNER','TRAVEL_SYSTE`**

Long, fixed AI instructions live in the database (kv 'server_text'), not in this file, to save space. Their source is data/server-text.json; Admin → Marvin → "Update AI instructions" reloads it.

**`async function publicFirm(key){`**

Public firm profiles are rendered as HTML by the Vercel site (ops/lp-site.mjs); these are their data.

**`const serviceStates=[...new Set((Array.isArray(body.serviceStates)?body.serviceStates:[]).`**

Other states the firm says it works in statewide. Only what was picked: the office's own state is declared later, county by county, so a firm isn't shown as covering a whole state it never claimed.

**`const partners=await affBackfill(query,{directCount:hits.length,origin,offset:url.searchPa`**

Partner backfill: a separate, labelled group after direct jobs; empty unless an admin published a provider.

**`const partner=await affSavedJobs(rows.filter(r=>String(r.job_id).startsWith('aff:')).map(r`**

Partner jobs are saved under source-aware ids (aff:<provider>:<hash>) and resolved from aff_jobs.

**`if(s.alerts&&r.score>=ALERT_MIN_SCORE&&!mxN&&s.prefs.alertFrequency!=='in_app')((s.prefs.a`**

Job Matches sends its own notices when on; in-app-only seekers get no push.

**`const API_ORIGIN='https://h7eggk0pal4mop14xi4q.c.websim.com',JOB_SRC=['board','search','al`**

==================== INVOICES, PAYOUTS, CALENDAR FEEDS, JOB STATS ==================== Card payments go to the firm's own Stripe account (direct charges): the firm is the merchant and pays Stripe's fees; Surveyor Scout can keep an optional platform fee (Admin → API keys). Payments are confirmed by asking Stripe (when the client returns, or when the firm opens its invoices), so no Connect webhook is needed.

**`const invDue=v=>v.status==='void'||v.status==='paid'?0:v.deposit_cents&&v.paid_cents<v.dep`**

What the client owes now: the deposit first (if any), then the rest.

**`async function invCheck(v){`**

Ask Stripe whether the last checkout for this invoice was paid.

**`async function toolsResync(force,limit){`**

Tools embed other Websim projects at a pinned version. Resync asks Websim's public API (no credential) for each project's latest version. With auto-update on, the pin moves only after the new version's files are read and still have the entry page; the old version stays in history for one-click rollback. Runs from Admin → Tools and from scheduled maintenance (each tool at most every 6 hours).

**`const STUDIO_KINDS=['recruiter','vendor'];`**

==================== PARTNER STUDIOS: shared foundation ====================

**`const TM_VERSION='tm2';`**

==================== END PARTNER STUDIOS: shared foundation ==================== ==================== RECRUITER STUDIO ====================

**`const V_COND=['New','Used','Refurbished','Rental'],V_STAT=['active','draft','sold','paused`**

==================== END RECRUITER STUDIO ==================== ==================== VENDOR STUDIO ====================

**`const AFF_P={jooble:'Jooble',talent:'Talent.com',talroo:'Talroo',jobg8:'Jobg8',careerjet:'`**

==================== END VENDOR STUDIO ==================== ==================== AFFILIATE BACKFILL (server core) ==================== Partner jobs live only in aff_* tables, never in jobs/companies/claims. server.js has a 1 MB cap, so feed parsing, field mapping, relevance and dedupe run in the admin's browser (src/services/affiliateSync.ts). This core keeps credentials, guarded fetching, storage, admin checks and the public visibility rules.

**`function affNeed(p,cred,level){const c=p.config||{},a=c.auth?.placement||'none';const t=![`**

First unmet requirement for a level ('' when ready). The admin UI shows the full checklist.

**`async function affFetch(p,cred,v){const c=p.config,hosts=(c.hosts||[]).map(h=>h.toLowerCas`**

One guarded request: verified HTTPS hosts only, manual redirects re-checked, 8 s timeout, 3 MB cap. The credential never leaves the server.

**`async function affBackfill(q,{directCount=0,origin=null,offset=0}={}){const none={jobs:[],`**

Partner listings for a thin search. Never throws: any failure leaves direct results alone.

**`async function affMaintenance(){await affTables();const t=now();let n=(await run("UPDATE a`**

Expiry: known expiry dates and each provider's retention limit.

**`if(op==='fetch'&&m==='POST'){const need=affNeed(p,cred,'test');if(need)return ok({ok:false`**

Fetch one page for the admin browser to parse. The credential stays here; any echo of it is scrubbed from the body.

**`if(op==='ingest'&&m==='POST'){const need=affNeed(p,cred,'sync');if(need)return fail('Sync `**

Store a chunk of listings the admin browser normalized. One sync run holds a per-provider lock.

**`const MX_PERMS=['matchRecommend','matchRetain','matchExtract','matchExternalAI','matchAler`**

==================== END AFFILIATE BACKFILL ==================== ==================== JOB & TALENT MATCHING (Jobs Desk / Talent Desk) ==================== Workers on the reco_events queue: mx:vac (eligibility→criteria→match→notify), mx:seeker (index→match). Deterministic, versioned rules.

**`async function mxPerm(key,aff){const s=(await mxSrc())[key]||{},o={paused:!!s.paused};for(`**

Per-source permissions: direct postings are Surveyor Scout's own; feeds and partners stay pending until an admin records them.

**`async function mxVac(id){const V={id,why:'not_found'};if(String(id).startsWith('aff:')){aw`**

A vacancy from any source with its live eligibility inputs. Canonical id = the direct posting when an imported copy duplicates it.

**`function mxParse(V,R){const T=String(V.title||''),X=String(V.text||''),S=V.view||{},ss=mxS`**

Criteria worker: approved structured fields first, then versioned keyword rules on the title and permitted text, each with evidence and confidence.

**`async function mxAi(V,C){const{content}=await aiChat({json:true,messages:[{role:'system',c`**

Optional AI proposal, only where the source permits extraction and external AI. Only allowed job fields go out; each field needs an exact quote.

**`function mxSeeker(r){const p=parse(r.data),ver=r.is_verified?stateCode(parse(r.pdata).lice`**

Seeker model: only job-related preferences and credentials. Names, photos, age and education dates are never inputs.

**`function mxScore(C,S,R){const why=[],cf=[],cx=[],d={};let ex=null;const X=k=>{ex=ex||k;};`**

Match worker scoring. Each dimension is a fraction or null (unknown); the score is normalised over known dimensions and coverage is tracked separately.

**`async function mxNotify(list,f){let n=0;for(const x of list){const S=x.S,set=v=>q('UPDATE `**

Notification worker: one "new job" notice per seeker and canonical vacancy, ever. Re-scores, re-syncs and duplicate sources never resend.

**`async function mxDeliverWhy(n){await mxTables();const f=await mxFlags(),s=await seekerRow(`**

Re-checked immediately before any delivery.

**`async function mxLive(ids){const m=new Map(),src=await mxSrc(),ps={};await affTables();con`**

Read-time liveness, so a pause, expiry or closure hides a match before any worker runs.

**`function mxMask(S){const f=new Set(S.fields),z={...S};if(!f.has('roles'))z.roles=[];if(!f.`**

What a company sees: only the sections the seeker shared. Hidden sections are hidden from the filters too.

**`function mxEval(N,S){const L=[],add=(c,s,d='')=>L.push({c,s,d}),R=x=>x?.req==='required',n`**

Company discovery: explicit job-related filters. "Required" excludes only a confirmed contradiction of the seeker's own profile.

**`async function mxAdmin(me,m,url,body,at){const t=now(),f=await mxFlags(),R=await mxRules()`**

Admin → Jobs → Matching

**`async function mxTick(){await mxTables();await affTables();const f=await mxFlags(),R=(awai`**

Reconciliation for missed events, run by the scheduled maintenance.

**`async function coreRoute(request){`**

==================== END JOB & TALENT MATCHING ====================

**`await run('CREATE TABLE IF NOT EXISTS client_errors(id TEXT PRIMARY KEY,user_id TEXT,msg T`**

Browser errors: newest 500 kept, at most 20 an hour per visitor. Admins read them in Admin → Errors.

**`const DIR_AI_T='CREATE TABLE IF NOT EXISTS dir_ai_checks(batch_id TEXT NOT NULL,company_ke`**

AI listing check: advisory only, never edits a firm, plan or claim.

**`const GH_PROJECT='h7eggk0pal4mop14xi4q';`**

GitHub sync (Admin → GitHub). Copied from Survey Academy; the token stays in github_sync and never reaches a browser.

**`const LND_WEEK=20;`**

Tools+landing pages core; the rest runs in the admin's browser. New landing pages published per rolling 7 days: a steady pace reads as a real site, not a page farm.

**`const d=data||parse(r.data),g=d.page||{};`**

The checklist runs in the editor; the server re-checks what it can so a page can't skip it.

**`const w=parse((await one("SELECT value FROM kv_cache WHERE key='lnd_pubs'"))?.value,[]).fi`**

Entries are "time|id"; republishing a page this week doesn't take a second slot.
