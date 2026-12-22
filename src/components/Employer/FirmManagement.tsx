import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { loadCompany } from '../../services/database.ts';

const input='bg-gray-900 border border-gray-700 rounded-lg p-2 text-sm text-white';
const button='rounded-lg border border-gray-700 px-3 py-2 text-sm text-white disabled:opacity-40';
export function TeamInvitations() {
  const [invites,setInvites]=useState<any[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{api('/api/team/invites').then(r=>setInvites(r.invites)).catch(()=>{});},[]);
  async function respond(id:string,accept:boolean) {
    try {
      await api(`/api/team/invites/${encodeURIComponent(id)}`,{body:{accept}});
      if(accept)window.location.assign('/org');
      else setInvites(list=>list.filter(i=>i.id!==id));
    }catch(e:any){setError(e.message);}
  }
  return <div className="space-y-2">{invites.map(i=><div key={i.id} className="p-4 border border-gray-700 rounded-xl text-white">
    <p>{i.companyName} invited you as {i.role}</p>
    <button className={button} onClick={()=>respond(i.id,true)}>Accept invitation</button>{' '}
    <button className={button} onClick={()=>respond(i.id,false)}>Decline</button>
  </div>)}{error&&<p role="alert" className="text-red-400">{error}</p>}</div>;
}

export function FirmManagement({company,onChange}:{company:any;onChange?:()=>void}) {
  const [team,setTeam]=useState<any>({members:[],invites:[],seats:null});
  const [revisions,setRevisions]=useState<any[]>([]);
  const [username,setUsername]=useState('');
  const [role,setRole]=useState('manager');
  const [target,setTarget]=useState('');
  const [handover,setHandover]=useState(false);
  const [confirm,setConfirm]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const caps=company.capabilities||[];
  const base=`/api/companies/${encodeURIComponent(company.id)}`;
  async function load(){
    const results=await Promise.allSettled([api(`${base}/team`),...(caps.includes('history')?[api(`${base}/history`)]:[])]);
    if(results[0].status==='fulfilled')setTeam(results[0].value);
    if(results[1]?.status==='fulfilled')setRevisions(results[1].value.revisions);
  }
  useEffect(()=>{load().catch(()=>{});},[company.id,company.myRole]);
  async function act(path:string,body?:any,method?:string){
    setBusy(true);setError('');setMessage('');
    try{
      await api(base+path,{body,method});
      if(path==='/ownership'){window.location.assign('/org');return;}
      await loadCompany(company.id,true);onChange?.();await load();setMessage('Saved.');
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  }
  return <div className="space-y-6 p-4 bg-gray-900/40 border border-gray-800 rounded-xl">
    {company.contactChangedSinceVerification&&<p className="text-amber-300 text-sm">Contact changed since verification. Ask an admin to re-check the contact details.</p>}
    <section className="space-y-3"><div className="flex items-center justify-between gap-3">
      <h3 className="text-white font-bold">Firm team</h3>
      {team.seats&&<span className="flex items-center gap-2 text-xs text-gray-400" aria-label={`${team.seats.used} of ${team.seats.limit} staff seats used`}>
        <span className="flex gap-1" aria-hidden="true">{Array.from({length:team.seats.limit},(_,i)=><span key={i} className={`w-2.5 h-2.5 rounded-full ${i<team.seats.members?'bg-brand-accent':i<team.seats.used?'bg-brand-accent/40':'bg-gray-700'}`}/>)}</span>
        {team.seats.used} of {team.seats.limit} staff seats
      </span>}
    </div>
      {team.members.map((m:any)=><div key={m.user_id} className="flex items-center justify-between gap-3 text-sm text-gray-300">
        <a href={`https://websim.com/@${encodeURIComponent(m.username||m.user_id)}`} target="_blank" rel="noreferrer" className="flex items-center gap-2">
          <img className="w-6 h-6 rounded-full" src={`https://images.websim.com/avatar/${encodeURIComponent(m.username||'')}`} alt=""/>
          @{m.username||m.user_id} · {m.role}
        </a>
        {caps.includes('team')&&m.role!=='owner'&&<button disabled={busy} className={button} onClick={()=>act(`/team/${encodeURIComponent(m.user_id)}`,undefined,'DELETE')}>Remove</button>}
      </div>)}
      {caps.includes('team')&&<>{team.seats&&team.seats.used>=team.seats.limit
        ?<p className="text-xs text-gray-400">All {team.seats.limit} staff seats are taken. Remove someone or cancel a pending invite to add another.</p>
        :<div className="flex flex-wrap gap-2">
        <input aria-label="Invite username" className={input} placeholder="@username" value={username} onChange={e=>setUsername(e.target.value)}/>
        <select aria-label="Member role" className={input} value={role} onChange={e=>setRole(e.target.value)}><option value="manager">Manager</option><option value="recruiter">Recruiter</option></select>
        <button className={button} disabled={busy||!username.trim()} onClick={()=>act('/team',{username,role}).then(()=>setUsername(''))}>Invite</button>
      </div>}
      {!team.seats||team.seats.used<team.seats.limit?<p className="text-xs text-gray-400">Managers can edit the profile, list jobs and handle applicants. Recruiters list jobs and handle applicants.</p>:null}
      {team.invites.map((i:any)=><div key={i.id} className="flex items-center justify-between gap-3 text-xs text-gray-400">
        <span>Invited @{i.username} · {i.role} · waiting for them to accept</span>
        <button disabled={busy} className={button} onClick={()=>act(`/invites/${encodeURIComponent(i.id)}`,undefined,'DELETE')}>Cancel</button>
      </div>)}</>}
    </section>
    {caps.includes('history')&&<section className="space-y-2"><h3 className="text-white font-bold">Profile history</h3>
      {!revisions.length&&<p className="text-sm text-gray-400">Revisions appear after profile changes.</p>}
      {revisions.map(r=><div key={r.id} className="flex justify-between gap-3 items-center text-sm text-gray-300">
        <span>{new Date(r.created_at).toLocaleString()} · {r.reason||'Profile edit'}</span>
        <button disabled={busy} className={button} onClick={()=>act('/history',{revisionId:r.id})}>Restore</button>
      </div>)}
    </section>}
    {caps.includes('ownership')&&<details className="text-sm text-gray-300"><summary className="cursor-pointer">Transfer or give up ownership</summary>
      <div className="space-y-3 mt-3">
        <select aria-label="New owner" className={input} value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose a team member</option>
          {team.members.filter((m:any)=>m.role!=='owner').map((m:any)=><option key={m.user_id} value={m.user_id}>@{m.username}</option>)}</select>
        <label className="flex gap-2"><input type="checkbox" checked={handover} onChange={e=>setHandover(e.target.checked)}/>Hand over the applications I can access to the new owner</label>
        <p>Transfer removes your access. Giving up ownership removes the team and makes the firm unclaimed.</p>
        <input className={input} placeholder="Type the firm name to confirm" aria-label="Confirm firm name" value={confirm} onChange={e=>setConfirm(e.target.value)}/>
        <div className="flex gap-2"><button className={button} disabled={busy||!target||confirm!==company.name} onClick={()=>act('/ownership',{action:'transfer',userId:target,handoverApplications:handover})}>Transfer ownership</button>
        <button className={button} disabled={busy||confirm!==company.name} onClick={()=>act('/ownership',{action:'release'})}>Give up ownership</button></div>
      </div>
    </details>}
    {error&&<p role="alert" className="text-sm text-red-400">{error}</p>}
    {message&&<p role="status" className="text-sm text-emerald-300">{message}</p>}
  </div>;
}

export function FirmAnalytics({companyId}:{companyId:string}) {
  const [days,setDays]=useState<any[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{api(`/api/companies/${encodeURIComponent(companyId)}/stats`).then(r=>setDays(r.days)).catch(e=>setError(e.message));},[companyId]);
  const metrics=[['profile_views','Profile views'],['job_views','Job views'],['apply_clicks','Apply clicks'],['leads','Leads'],['quotes','Quotes']];
  return <section aria-label="Last 30 days" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
    {metrics.map(([key,label])=>{
      const values=days.map(d=>Number(d[key]||0)),max=Math.max(1,...values);
      return <div key={key} className="rounded-xl border border-gray-800 p-3 bg-gray-900/50">
        <p className="text-xs text-gray-400">{label} · 30 days</p><strong className="text-xl text-white">{values.reduce((a,b)=>a+b,0)}</strong>
        <svg viewBox="0 0 145 34" className="w-full h-10 text-brand-accent" role="img" aria-label={`${label} over 30 days`}>
          <polyline fill="none" stroke="currentColor" strokeWidth="2" points={values.map((v,i)=>`${i*5},${32-v/max*30}`).join(' ')}/>
        </svg>
      </div>;
    })}{error&&<p role="alert" className="text-red-400">{error}</p>}
  </section>;
}
