import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { PartnerStudiosAdmin } from './PartnerStudiosAdmin.tsx';

type Kind = 'recruiter' | 'vendor' | 'pro';
interface PartnerApp {
  id: string; kind: Kind; type: 'waitlist' | 'application'; username: string | null; name: string | null; email: string;
  company: string | null; website: string | null; phone: string | null; state: string | null; details: Record<string, string | string[]>;
  status: 'new' | 'contacted' | 'approved' | 'declined'; admin_note: string | null; created_at: string; reviewed_by: string | null;
}

const STATUSES = ['new', 'contacted', 'approved', 'declined'] as const;
const STATUS_CLS: Record<string, string> = {
  new: 'bg-amber-500/15 text-amber-300', contacted: 'bg-blue-500/15 text-blue-300', approved: 'bg-emerald-500/15 text-emerald-300', declined: 'bg-gray-800 text-gray-400',
};
const tabCls = (on: boolean) => `h-8 px-3 rounded-lg text-xs font-bold ${on ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-300 hover:text-white'}`;
const label = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/** Recruiter and vendor program sign-ups: waiting list and full applications. */
export const PartnerAppsPanel: React.FC = () => {
  const { showToast } = useToast();
  const [kind, setKind] = useState<Kind>('recruiter');
  const [type, setType] = useState<'application' | 'waitlist'>('application');
  const [rows, setRows] = useState<PartnerApp[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [studioKey, setStudioKey] = useState(0);

  const load = useCallback(() => {
    setRows(null);
    api<{ applications: PartnerApp[] }>(`/api/admin/partners?kind=${kind}`)
      .then((r) => setRows(r.applications)).catch((e) => { setRows([]); showToast(e.message, 'error'); });
  }, [kind, showToast]);
  useEffect(load, [load]);

  const review = async (row: PartnerApp, status: PartnerApp['status']) => {
    try {
      const note = notes[row.id] ?? row.admin_note ?? '';
      const res = await api<{ studio?: { orgId?: string; created?: boolean; error?: string } | null }>(`/api/admin/partners/${row.id}`, { body: { status, note } });
      setRows((rs) => rs && rs.map((r) => (r.id === row.id ? { ...r, status, admin_note: note } : r)));
      if (res.studio?.error) showToast(res.studio.error, 'error');
      else if (res.studio?.orgId) { showToast(res.studio.created ? 'Approved. Their studio was created.' : 'Approved. They already had a studio.', 'success'); setStudioKey((k) => k + 1); }
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const shown = (rows || []).filter((r) => r.type === type);
  const count = (t: string) => (rows || []).filter((r) => r.type === t).length;

  return (
    <AdminPanel title="Recruiter & vendor programs">
      <div className="flex flex-wrap gap-2 mb-4">
        <button className={tabCls(kind === 'recruiter')} onClick={() => setKind('recruiter')}>Recruiters</button>
        <button className={tabCls(kind === 'vendor')} onClick={() => setKind('vendor')}>Vendors</button>
        <button className={tabCls(kind === 'pro')} onClick={() => setKind('pro')}>Pro & Featured</button>
        <span className="w-px bg-gray-800 mx-1" />
        <button className={tabCls(type === 'application')} onClick={() => setType('application')}>Applications {rows && <span className="opacity-70">{count('application')}</span>}</button>
        <button className={tabCls(type === 'waitlist')} onClick={() => setType('waitlist')}>Waiting list {rows && <span className="opacity-70">{count('waitlist')}</span>}</button>
      </div>
      {kind !== 'pro' && <PartnerStudiosAdmin key={`${kind}:${studioKey}`} kind={kind} notify={(m, t) => showToast(m, t || 'info')} />}
      {!rows ? <p className="text-sm text-gray-400" role="status">Loading…</p> : !shown.length ? (
        <p className="text-sm text-gray-400">Nothing yet.</p>
      ) : type === 'waitlist' ? (
        <ul className="divide-y divide-gray-800 text-sm">
          {shown.map((r) => (
            <li key={r.id} className="py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <a href={`mailto:${r.email}`} className="text-white font-semibold hover:text-brand-accent">{r.email}</a>
              {r.username && <span className="text-gray-400">@{r.username}</span>}
              {r.kind === 'pro' && <span className="text-gray-300"><span className="text-brand-accent font-bold capitalize">{String(r.details.plan || '')}</span>{r.details.companyName && ` · ${r.details.companyName}`}</span>}
              <span className="ml-auto text-xs text-gray-400">{new Date(r.created_at).toLocaleDateString()}</span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="space-y-3">
          {shown.map((r) => (
            <li key={r.id} className="rounded-lg border border-gray-800 bg-gray-900/50 p-4">
              <div className="flex flex-wrap items-start gap-2 mb-2">
                <div className="min-w-0">
                  <p className="text-white font-bold">{r.name}{r.company && <span className="text-gray-400 font-normal"> · {r.company}</span>}
                    {r.kind === 'pro' && <span className="text-gray-300 font-normal"> · <span className="text-brand-accent font-bold capitalize">{String(r.details.plan || '')}</span>{r.details.companyName && ` · ${r.details.companyName}`}</span>}</p>
                  <p className="text-xs text-gray-400">
                    <a href={`mailto:${r.email}`} className="hover:text-brand-accent">{r.email}</a>
                    {r.phone && ` · ${r.phone}`}{r.state && ` · ${r.state}`}{r.username && ` · @${r.username}`}
                    {r.website && <> · <a href={/^https?:/i.test(r.website) ? r.website : `https://${r.website}`} target="_blank" rel="noopener noreferrer" className="hover:text-brand-accent">{r.website}</a></>}
                  </p>
                </div>
                <span className={`ml-auto text-xs font-black uppercase px-2 py-0.5 rounded-full ${STATUS_CLS[r.status]}`}>{r.status}</span>
              </div>
              <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-1 text-xs mb-3">
                {Object.entries(r.details).filter(([, v]) => (Array.isArray(v) ? v.length : v)).map(([k, v]) => (
                  <div key={k} className={String(v).length > 60 ? 'sm:col-span-2' : ''}>
                    <dt className="text-gray-400 inline">{label(k)}: </dt>
                    <dd className="text-gray-200 inline whitespace-pre-wrap">{Array.isArray(v) ? v.join(', ') : v}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-wrap items-center gap-2">
                <input className="flex-1 min-w-[12rem] h-8 px-2 rounded bg-gray-950 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-brand-accent outline-none"
                  placeholder="Private note" value={notes[r.id] ?? r.admin_note ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))} />
                {STATUSES.filter((s) => s !== 'new').map((s) => (
                  <button key={s} onClick={() => review(r, s)} disabled={r.status === s}
                    className="h-8 px-3 rounded text-xs font-bold bg-gray-800 text-gray-200 hover:bg-gray-700 disabled:opacity-40 capitalize">{s === 'contacted' ? 'Mark contacted' : s === 'approved' ? 'Approve' : 'Decline'}</button>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-2">Applied {new Date(r.created_at).toLocaleString()}{r.reviewed_by && ` · last reviewed by ${r.reviewed_by}`}</p>
            </li>
          ))}
        </ul>
      )}
    </AdminPanel>
  );
};
