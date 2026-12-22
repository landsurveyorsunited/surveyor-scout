import React,{useEffect,useState} from 'react';
import {api} from '../../services/api.ts';
const stages=['Applied','Screening','Interviewing','Offer','Hired'];
export const pipelineOptions=(status:string)=>[status,...(stages.includes(status)?[...(stages.indexOf(status)<stages.length-1?[stages[stages.indexOf(status)+1]]:[]),'Rejected']:[])];
const style='bg-gray-900 border border-gray-700 rounded-lg p-2 text-sm text-white disabled:opacity-40';
export function ApplicationTimeline({id}:{id:string}){
  const [events,setEvents]=useState<any[]>([]);
  useEffect(()=>{api(`/api/applications/${encodeURIComponent(id)}/events`).then(r=>setEvents(r.events)).catch(()=>{});},[id]);
  return <div className="text-xs text-gray-400 space-y-2">{events.map(e=><p key={e.id}>{new Date(e.created_at).toLocaleString()} · {e.message||(e.from_status===e.to_status?e.kind:`${e.from_status} → ${e.to_status}`)}</p>)}</div>;
}
export function CandidateActions({application,onWithdraw}:{application:any;onWithdraw?:()=>void}){
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  return <div className="space-y-2">
    {application.interviewDate&&<a className="text-xs text-brand-accent underline" href={`/api/applications/${encodeURIComponent(application.id)}/calendar`}>Download interview calendar (.ics)</a>}
    {stages.slice(0,-1).includes(application.status)&&<button type="button" className={style} disabled={busy} onClick={async()=>{
      setBusy(true);try{await api(`/api/applications/${encodeURIComponent(application.id)}/withdraw`,{body:{}});onWithdraw?.();}
      catch(e:any){setError(e.message);}finally{setBusy(false);}
    }}>Withdraw application</button>}
    <ApplicationTimeline id={application.id}/>
    {error&&<p role="alert" className="text-red-400 text-xs">{error}</p>}
  </div>;
}
export function PipelineTools({companyId,applications,onChange}:{companyId:string;applications:any[];onChange:()=>void}){
  const [selected,setSelected]=useState<string[]>([]);
  const [stage,setStage]=useState('Screening');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const base=`/api/companies/${encodeURIComponent(companyId)}/applications`;
  async function perform(action:string){
    setBusy(true);setError('');
    try{
      if(action==='move')await api(base+'/bulk',{body:{ids:selected,status:stage}});
      else for(const id of selected)await api(`/api/applications/${encodeURIComponent(id)}/message`,{body:{message}});
      setSelected([]);onChange();
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  }
  return <details className="mb-4 border border-gray-700 rounded-xl p-3 text-gray-300">
    <summary className="cursor-pointer text-sm font-bold">Bulk actions, messages & export</summary>
    <div className="space-y-3 mt-3">
      <a href={base+'/export'} className="text-sm text-brand-accent underline">Export authorized applicants to CSV</a>
      <div className="max-h-40 overflow-auto space-y-1">{applications.map(a=><label key={a.id} className="flex gap-2 text-sm">
        <input type="checkbox" checked={selected.includes(a.id)} onChange={e=>setSelected(list=>e.target.checked?[...list,a.id]:list.filter(id=>id!==a.id))}/>
        {a.applicantName} · {a.status}
      </label>)}</div>
      <div className="flex gap-2 flex-wrap"><select aria-label="Bulk stage" className={style} value={stage} onChange={e=>setStage(e.target.value)}>{[...stages.slice(1),'Rejected'].map(s=><option key={s}>{s}</option>)}</select>
        <button type="button" className={style} disabled={busy||!selected.length} onClick={()=>perform('move')}>Move {selected.length} selected</button></div>
      <select aria-label="Message template" className={style} defaultValue="" onChange={e=>setMessage(e.target.value)}><option value="" disabled>Choose a message template</option>
        {['Thank you for applying. We are reviewing your application and will be in touch.','We would like to arrange an interview. Please reply with your availability.','Thank you for your interest. We have decided to move forward with another candidate. We wish you the best in your search.'].map(s=><option key={s} value={s}>{s.slice(0,65)}…</option>)}
      </select>
      <textarea aria-label="Message to candidates" className={style+' w-full'} maxLength={3000} rows={3} value={message} onChange={e=>setMessage(e.target.value)}/>
      <button type="button" className={style} disabled={busy||!selected.length||!message.trim()} onClick={()=>perform('message')}>Send to {selected.length} selected</button>
      {error&&<p role="alert" className="text-red-400 text-sm">{error}</p>}
    </div>
  </details>;
}
