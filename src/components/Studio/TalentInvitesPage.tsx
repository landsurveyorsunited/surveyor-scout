/** /talent-invites: recruiter invitations for the signed-in surveyor, answered with Interested or Not interested. */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { btnPrimary, btnSecondary, Notice, LoadingBlock, fmtDate } from '../Org/ui.tsx';

interface Invite {
  id: string; orgId: string; orgName: string; orgSlug: string; logoUrl: string; message: string; invitedAt: string; response: string | null; stage: string; interviewAt: string | null; blocked: boolean;
  job: { id: string; title: string; slug: string; location: string; employer: string; salaryRange: string; open: boolean; relocation: boolean };
}

export const TalentInvitesPage: React.FC<{ user: User | null; isLoading: boolean; onSignIn: () => void }> = ({ user, isLoading, onSignIn }) => {
  const navigate = useNavigate();
  const [data, setData] = useState<{ invites: Invite[]; recruiterContact: boolean } | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => api<{ invites: Invite[]; recruiterContact: boolean }>('/api/me/talent-invites').then(setData).catch((e) => setErr(e.message)), []);
  useEffect(() => { if (user) load(); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = async (inv: Invite, response: 'interested' | 'declined', block = false) => {
    if (block && !window.confirm(`Block ${inv.orgName}? Nobody from this agency can message or invite you.`)) return;
    setBusy(inv.id); setErr('');
    try {
      const r = await api<{ conversationId: string | null }>(`/api/me/talent-invites/${encodeURIComponent(inv.id)}`, { body: { response, block } });
      if (r.conversationId) navigate('/inbox'); else await load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  };
  const block = async (inv: Invite) => {
    if (!inv.response) return answer(inv, 'declined', true);
    if (!window.confirm(`Block ${inv.orgName}? Nobody from this agency can message or invite you.`)) return;
    try { await api('/api/me/partner-blocks', { body: { orgId: inv.orgId } }); await load(); } catch (e: any) { setErr(e.message); }
  };
  const report = async (inv: Invite) => {
    const reason = window.prompt(`What happened with ${inv.orgName}?`);
    if (!reason) return;
    try { await api('/api/me/partner-reports', { body: { orgId: inv.orgId, reason } }); setErr(''); window.alert('Thanks. Our team will review it.'); } catch (e: any) { setErr(e.message); }
  };
  const wrap = (b: React.ReactNode) => <div className="w-full h-full overflow-y-auto pb-24 md:pb-10"><div className="max-w-2xl mx-auto px-4 py-6">{b}</div></div>;
  if (isLoading) return wrap(<LoadingBlock />);
  if (!user) return wrap(<div className="text-center py-10"><h1 className="text-2xl font-black text-white mb-2">Recruiter invitations</h1><button className={btnPrimary} onClick={onSignIn}>Sign in</button></div>);
  return wrap(<>
    <h1 className="text-2xl font-black text-white mb-1">Recruiter invitations</h1>
    {data && <p className="text-sm text-gray-400 mb-4">{data.recruiterContact ? 'Recruiters can invite you because of your résumé setting.' : "Recruiters can't contact you right now."} <Link to="/resume" className="underline text-brand-accent">Change on your résumé</Link></p>}
    {err && <div className="mb-3"><Notice tone="error">{err}</Notice></div>}
    {!data ? <LoadingBlock /> : !data.invites.length ? <p className="text-sm text-gray-400">No invitations yet.</p> : (
      <ul className="space-y-3">
        {data.invites.map((inv) => (
          <li key={inv.id} className="rounded-xl border border-gray-700 bg-gray-900/50 p-4">
            <div className="flex items-start gap-3">
              {inv.logoUrl ? <img src={inv.logoUrl} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <div className="w-10 h-10 rounded-lg bg-gray-800 grid place-items-center font-black text-brand-accent">{inv.orgName[0]}</div>}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">{inv.job.title}</p>
                <p className="text-xs text-gray-400">{[inv.job.employer, inv.job.location, inv.job.salaryRange, inv.job.relocation ? 'Relocation offered' : ''].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-gray-400 mt-0.5">From <Link className="underline" to={`/recruiters/${inv.orgSlug}`}>{inv.orgName}</Link> · {fmtDate(inv.invitedAt)}</p>
              </div>
            </div>
            {inv.message && <p className="mt-2 text-sm text-gray-200 bg-white/5 rounded-lg p-2">“{inv.message}”</p>}
            {inv.interviewAt && <p className="mt-2 text-sm text-emerald-300">Interview {new Date(inv.interviewAt).toLocaleString()} · <a className="underline" href={`/api/me/talent-invites/${encodeURIComponent(inv.id)}/calendar`}>Add to calendar</a></p>}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {inv.response ? <span className="text-sm text-gray-300">{inv.response === 'interested' ? 'You said Interested.' : 'You passed.'}{inv.stage === 'placed' ? ' Placed. Congratulations!' : ''}</span> : !inv.job.open ? <span className="text-sm text-gray-400">This job has closed.</span> : <>
                <button className={btnPrimary} disabled={busy === inv.id} onClick={() => answer(inv, 'interested')}>Interested</button>
                <button className={btnSecondary} disabled={busy === inv.id} onClick={() => answer(inv, 'declined')}>Not interested</button>
              </>}
              {inv.job.open && inv.job.slug && <Link className="text-sm underline text-gray-300" to={`/jobs?job=${encodeURIComponent(inv.job.slug)}`}>View job</Link>}
              <span className="ml-auto flex gap-3 text-xs">
                {inv.blocked ? <span className="text-gray-400">Agency blocked</span> : <button className="underline text-gray-400 hover:text-white" onClick={() => block(inv)}>Block agency</button>}
                <button className="underline text-gray-400 hover:text-white" onClick={() => report(inv)}>Report</button>
              </span>
            </div>
          </li>
        ))}
      </ul>
    )}
  </>);
};
