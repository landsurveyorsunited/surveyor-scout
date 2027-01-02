import React, { useEffect, useState, useMemo } from 'react';
import { AdminPanel } from '../AdminDashboard.tsx';
import { api } from '../../services/api.ts';
import { LEGACY_SITES, importProposals, analyzeProposals, targetInfo, exportPreview } from '../../utils/legacyMigration.mjs';

const endpoint='/api/admin/legacy-migration/check';
const btn='px-3 py-2 text-sm rounded-lg border border-gray-700 text-white hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed';
const inputCls='w-full rounded bg-gray-950 border border-gray-700 p-2 text-sm text-white';
const sample='siteId,oldUrl,targetUrl,classification,evidence\n';
export const LegacyMigrationPanel: React.FC = () => {
 const [allowed,setAllowed]=useState(false),[error,setError]=useState(''),[proposals,setProposals]=useState<any[]>([]);
 const [busy,setBusy]=useState(false),[page,setPage]=useState(0),[siteFilter,setSiteFilter]=useState('all');
 const derived=useMemo(()=>analyzeProposals(proposals),[proposals]);
 const filtered=derived.filter((r:any)=>siteFilter==='all'||r.siteId===siteFilter);
 const auth=async()=>{const r=await api<{authorized?:boolean}>(endpoint);if(r.authorized!==true)throw new Error('Verified backend admin access required.');};
 useEffect(()=>{let alive=true;auth().then(()=>{if(alive)setAllowed(true);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[]);
 const action=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await auth();await fn();}catch(e:any){setError(e?.message||'Action failed');if(e?.status===403||e?.status===401)setAllowed(false);}finally{setBusy(false);}};
 const edit=(row:number,patch:any)=>setProposals(prev=>prev.map(r=>r.row===row?{...r,...patch,audit:[...(r.audit||[]),{at:new Date().toISOString(),event:patch.decision==='approved'?'approved-preview':patch.verification?.checkedAt?'backend-record-checked':patch.verification?.publicHttp===200?'reviewer-attested-http-200':patch.decision==='pending'?'review-updated':'updated'}].slice(-100)}:r));
 const revise=(r:any,patch:any)=>edit(r.row,{...patch,verification:null,decision:'pending'});
 const download=(data:string,name:string,type='application/json')=>{const blob=new Blob([data],{type});const uri=URL.createObjectURL(blob);const a=document.createElement('a');a.href=uri;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(uri),1000);};
 const load=(file:File)=>action(async()=>{if(file.size>2*1024*1024)throw new Error('Maximum file size is 2 MB.');if(proposals.length&&!window.confirm('Replace the current in-memory proposals? Export a backup first if needed. Nothing is deployed.'))return;setProposals(importProposals(await file.text()));setPage(0);});
 const verify=(r:any)=>action(async()=>{
   const target=targetInfo(r.targetUrl,r);if(!target)throw new Error('Enter an exact public destination.');
   const query=new URLSearchParams({site:r.siteId,target,sourceKind:r.kind});
   const result=await api<any>(endpoint+'?'+query);
   edit(r.row,{verification:{...result,publicHttp:null,reviewerCheckedAt:null},decision:'pending'});
 });
 const markHttp=(r:any,yes:boolean)=>edit(r.row,{verification:{...r.verification,publicHttp:yes?200:null,reviewerCheckedAt:yes?new Date().toISOString():null},decision:'pending'});
 const approve=(r:any)=>action(async()=>{
   if(r.blocker||!r.evidence.trim()||r.verification?.publicHttp!==200)throw new Error('Complete evidence and HTTP review before approval.');
   const query=new URLSearchParams({site:r.siteId,target:targetInfo(r.targetUrl,r),sourceKind:r.kind});
   const result=await api<any>(endpoint+'?'+query);
   if(result.record!=='confirmed'&&!(result.record==='manual'&&r.kind!=='detail'))throw new Error('Exact public record no longer eligible.');
   edit(r.row,{verification:{...r.verification,...result},decision:'approved'});
 });
 const exportAll=()=>action(async()=>{download(JSON.stringify(exportPreview(proposals),null,2),'scout-legacy-migration-review.json');});
 const exportCsv=()=>action(async()=>{const rows=exportPreview(proposals).approvedPreview;const quote=(x:any)=>'\"'+String(x??'').replace(/\"/g,'\"\"')+'\"';download(['siteId,legacyId,source,target,action',...rows.map(x=>[x.siteId,x.legacyId,x.source,x.target,x.action].map(quote).join(','))].join('\n'),'scout-approved-proposals-NOT-DEPLOYED.csv','text/csv');});
 if(!allowed)return <AdminPanel title="Legacy migration"><p className="text-gray-300" role="status">{error||'Checking backend admin authorization…'}</p></AdminPanel>;
 return <AdminPanel title="Legacy migration • review only" actions={<div className="flex gap-2 flex-wrap"><button disabled={busy||!derived.some((r:any)=>r.eligible)} className={btn} onClick={exportCsv}>Export approved preview CSV</button><button disabled={busy||!proposals.length} className={btn} onClick={exportAll}>Export review + rollback proposal</button></div>}>
   <div className="border border-amber-700 bg-amber-950/20 text-amber-100 rounded-lg p-3 mb-4 text-sm">
    Nothing here installs redirects, changes DNS, modifies HelloBox or imports records into Scout. Proposals stay in memory; export before leaving. Keep source hosts and existing redirect backups intact. Server checks confirm public detail records only, not public-domain HTTP status or equivalence. Reviewers must verify the exact old and new page intent and public response independently.
   </div>
   <div className="flex flex-wrap gap-2 mb-4">{Object.entries(LEGACY_SITES).map(([id,s]:any)=><div key={id} className="p-3 rounded-lg border border-gray-800 text-gray-300 text-xs"><h4 className="font-bold text-white">{s.name} · {id}</h4>{s.host}</div>)}</div>
   <div className="flex flex-wrap items-center gap-3 mb-3">
    <button className={btn} disabled={busy} onClick={()=>download(sample,'scout-legacy-template.csv','text/csv')}>Download CSV header</button>
    <label className={btn}>Load local CSV / JSON <input className="ml-2 text-xs max-w-full" type="file" accept=".csv,.json,text/csv,application/json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)load(f);e.target.value='';}} /></label>
   </div>
   <p className="text-xs text-gray-400 mb-4">CSV columns: siteId, oldUrl, targetUrl, classification, evidence. JSON: an array or proposals array. Import never trusts previous approval or verification flags. Maximum 2 MB / 2,500 rows. Include the full exact old URL and canonical https://www.surveyorscout.com destination.</p>
   {error&&<p role="alert" className="text-red-300 text-sm mb-3">{error}</p>}
   <div className="flex flex-wrap gap-4 text-sm text-white mb-4">
    <span>Imported: {derived.length}</span><span>Blocked: {derived.filter((r:any)=>r.blocker).length}</span><span>Approved preview: {derived.filter((r:any)=>r.eligible).length}</span>
    <label>Filter site <select className="bg-gray-900 border border-gray-700 rounded ml-1" value={siteFilter} onChange={e=>{setSiteFilter(e.target.value);setPage(0);}}><option value="all">All</option>{Object.entries(LEGACY_SITES).map(([k,s]:any)=><option key={k} value={k}>{s.name}</option>)}</select></label>
   </div>
   {!derived.length&&<p className="text-gray-400">No proposals loaded. Import a local mapping review, not a live redirect file.</p>}
   {filtered.slice(page*30,page*30+30).map((r:any)=><article key={r.row} className="border border-gray-800 rounded-lg p-3 mb-3 text-white">
    <div className="flex justify-between flex-wrap gap-2"><strong>#{r.row} · {LEGACY_SITES[r.siteId].name} · {r.kind} {r.legacyId||''}</strong><span className="text-xs text-gray-400">{r.eligible?'Approved preview':r.blocker||r.verification?.record||'Needs review'} · {r.aliasCount} alias row(s)</span></div>
    <p className="break-all text-xs text-gray-300 my-1">{r.oldUrl}</p>
    <div className="grid gap-2 md:grid-cols-2">
     <label className="text-xs text-gray-400">Exact Scout destination<input className={inputCls} value={r.targetUrl} onChange={e=>revise(r,{targetUrl:e.target.value})} disabled={busy} /></label>
     <label className="text-xs text-gray-400">Classification<select className={inputCls} value={r.classification} disabled={busy} onChange={e=>revise(r,{classification:e.target.value})}>{['pending','expired','unmatched','spam','rejected'].map(s=><option key={s}>{s}</option>)}</select></label>
    </div>
    <label className="text-xs text-gray-400 block mt-2">Evidence of equivalent public record or collection (no personal information)<textarea rows={2} className={inputCls} maxLength={500} value={r.evidence} onChange={e=>revise(r,{evidence:e.target.value})} disabled={busy} /></label>
    <div className="flex flex-wrap gap-2 items-center mt-2">
     <button className={btn} disabled={busy||!!r.blocker} onClick={()=>verify(r)}>Check Scout record</button>
     {r.verification&&<span className="text-xs text-gray-300">{r.verification.reason}</span>}
     {r.verification&&['confirmed','manual'].includes(r.verification.record)&&<label className="text-xs text-gray-300"><input type="checkbox" className="mr-2" checked={r.verification.publicHttp===200} disabled={busy} onChange={e=>markHttp(r,e.target.checked)} />I independently verified this exact public target returns HTTP 200 and matches the old page's intent. {['feed','sitemap'].includes(r.kind)&&'I also confirmed a valid XML response with matching feed scope or sitemap intent.'}</label>}
     <button className={btn} disabled={busy||!!r.blocker||r.verification?.publicHttp!==200||!r.evidence.trim()||r.decision==='approved'} onClick={()=>approve(r)}>Approve preview proposal</button>
     {r.decision==='approved'&&<button className={btn} disabled={busy} onClick={()=>edit(r.row,{decision:'pending'})}>Withdraw approval</button>}
    </div>
   </article>)}
   {filtered.length>30&&<div className="flex items-center gap-3 text-white"><button className={btn} disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page+1} of {Math.ceil(filtered.length/30)}</span><button className={btn} disabled={(page+1)*30>=filtered.length} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
 </AdminPanel>;
};
