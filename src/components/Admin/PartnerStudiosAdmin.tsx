/** Admin → Recruiters & vendors: open or close each program, beta limits and prices, launch emails, and approved partners. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api.ts';
import { resetPartnerPrograms } from '../Studio/studioApi.ts';

type Kind = 'recruiter' | 'vendor';
interface Program { open: boolean; openedAt: string | null; settings: Record<string, number>; waitlist: number; waitlistPending: number }
interface Org { id: string; name: string; slug: string; status: string; plan: string; planStatus: string | null; ownerUsername?: string; badges: { verified?: boolean; authorizedDealer?: string[] }; createdAt: string }
const LABELS: Record<string, string> = { liveJobs: 'Beta live jobs', firstMessagesPerWeek: 'Beta first messages / week', proLiveJobs: 'Paid live jobs', proMessagesPerWeek: 'Paid first messages / week',
  products: 'Beta live products', proProducts: 'Paid live products', sponsoredSlots: 'Sponsored slots (Featured)', priceCents: 'Paid plan price (cents / month, 0 = off)', featuredPriceCents: 'Featured price (cents / month, 0 = off)' };
const btn = 'h-8 px-3 rounded text-xs font-bold bg-gray-800 text-gray-200 hover:bg-gray-700 disabled:opacity-40';

export const PartnerStudiosAdmin: React.FC<{ kind: Kind; notify: (m: string, t?: 'error' | 'success') => void }> = ({ kind, notify: notifyProp }) => {
  const notifyRef = useRef(notifyProp);
  notifyRef.current = notifyProp;
  const notify = useCallback((m: string, t?: 'error' | 'success') => notifyRef.current(m, t), []);
  const [p, setP] = useState<Program | null>(null);
  const [meta, setMeta] = useState({ stripe: false, email: false });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [orgs, setOrgs] = useState<Org[] | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await api<{ programs: Record<Kind, Program>; stripe: boolean; email: boolean }>('/api/admin/partner-programs');
      setP(r.programs[kind]); setMeta({ stripe: r.stripe, email: r.email });
      setDraft(Object.fromEntries(Object.entries(r.programs[kind].settings).map(([k, v]) => [k, String(v)])));
      setOrgs((await api<{ orgs: Org[] }>(`/api/admin/partner-orgs?kind=${kind}`)).orgs);
    } catch (e: any) { notify(e.message, 'error'); }
  }, [kind, notify]);
  useEffect(() => { setP(null); setOrgs(null); load(); }, [load]);
  const save = async (body: Record<string, unknown>, done: string) => {
    setBusy(true);
    try { await api(`/api/admin/partner-programs/${kind}`, { method: 'PUT', body }); resetPartnerPrograms(); notify(done, 'success'); await load(); }
    catch (e: any) { notify(e.message, 'error'); } finally { setBusy(false); }
  };
  const sendWaitlist = async () => {
    setBusy(true);
    try { const r = await api<{ sent: number; failed: number; remaining: number }>(`/api/admin/partner-programs/${kind}/notify`, { body: {} }); notify(`Sent ${r.sent}${r.failed ? `, ${r.failed} failed` : ''}. ${r.remaining} left.`, 'success'); await load(); }
    catch (e: any) { notify(e.message, 'error'); } finally { setBusy(false); }
  };
  const updateOrg = async (o: Org, body: Record<string, unknown>) => {
    try { await api(`/api/admin/partner-orgs/${o.id}`, { body }); await load(); } catch (e: any) { notify(e.message, 'error'); }
  };
  if (!p) return <p className="text-sm text-gray-400" role="status">Loading program…</p>;
  return (
    <div className="space-y-4 mb-6">
      <div className="rounded-lg border border-gray-800 bg-gray-900/50 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-white font-bold flex-1">{kind === 'recruiter' ? 'Recruiter' : 'Vendor'} program is <span className={p.open ? 'text-emerald-300' : 'text-amber-300'}>{p.open ? 'open' : 'coming soon'}</span></p>
          <button className={`${btn} ${p.open ? '' : 'bg-brand-accent text-black hover:bg-orange-400'}`} disabled={busy}
            onClick={() => (p.open || window.confirm(`Open the ${kind} program? Approved ${kind}s get their studio and a notification, and /join/${kind}s starts taking applications.`)) && save({ open: !p.open }, p.open ? 'Program closed.' : 'Program opened.')}>
            {p.open ? 'Close program' : 'Open program'}</button>
          <Link to={`/studio/${kind}`} className={btn + ' inline-flex items-center'}>Preview studio</Link>
        </div>
        <p className="text-xs text-gray-400 mt-2">Waiting list: {p.waitlist} ({p.waitlistPending} not yet emailed).
          {p.open && p.waitlistPending > 0 && <button className={`${btn} ml-2`} disabled={busy || !meta.email} title={meta.email ? '' : 'Save a Resend key in API keys first'} onClick={sendWaitlist}>Email the next 50</button>}</p>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-bold text-gray-300">Limits and prices</summary>
          <div className="grid sm:grid-cols-2 gap-2 mt-2">
            {Object.keys(draft).map((k) => (
              <label key={k} className="text-xs text-gray-400">{LABELS[k] || k}
                <input type="number" min={0} className="mt-0.5 w-full h-8 px-2 rounded bg-gray-950 border border-gray-700 text-sm text-white" value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          {!meta.stripe && <p className="text-xs text-amber-300 mt-2">Stripe isn't connected, so paid plans stay off even with a price.</p>}
          <button className={`${btn} mt-2`} disabled={busy} onClick={() => save({ settings: Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v) || 0])) }, 'Saved.')}>Save limits and prices</button>
        </details>
      </div>
      <div>
        <h3 className="text-sm font-bold text-white mb-2">Approved {kind}s {orgs && <span className="text-gray-400 font-normal">{orgs.length}</span>}</h3>
        {!orgs?.length ? <p className="text-xs text-gray-400">None yet. Approving an application below creates the studio.</p> : (
          <ul className="divide-y divide-gray-800 rounded-lg border border-gray-800 text-sm">
            {orgs.map((o) => (
              <li key={o.id} className="p-3 flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-[10rem] text-white font-semibold">{o.name}<span className="block text-xs text-gray-400 font-normal">@{o.ownerUsername} · {o.status} · {o.plan}{o.planStatus === 'granted' ? ' (granted)' : ''}</span></span>
                <Link className={btn + ' inline-flex items-center'} to={`/studio/${kind}?org=${encodeURIComponent(o.id)}`}>Open</Link>
                <select className="h-8 px-2 rounded bg-gray-950 border border-gray-700 text-xs text-white" value={o.plan} onChange={(e) => updateOrg(o, { plan: e.target.value })} aria-label="Plan">
                  {(kind === 'vendor' ? ['beta', 'pro', 'featured'] : ['beta', 'pro']).map((x) => <option key={x}>{x}</option>)}
                </select>
                {kind === 'vendor' && <>
                  <button className={btn} onClick={() => updateOrg(o, { badges: { verified: !o.badges?.verified } })}>{o.badges?.verified ? 'Unverify' : 'Verify'}</button>
                  <button className={btn} onClick={() => { const v = window.prompt('Authorized dealer for which brands? (comma-separated, blank to clear)', (o.badges?.authorizedDealer || []).join(', ')); if (v !== null) updateOrg(o, { badges: { authorizedDealer: v } }); }}>Dealer badge</button>
                </>}
                <button className={btn} onClick={() => (o.status === 'active' ? window.confirm(`Suspend ${o.name}? Their studio closes${kind === 'vendor' ? ' and products are hidden' : ''}.`) : true) && updateOrg(o, { status: o.status === 'active' ? 'suspended' : 'active' })}>{o.status === 'active' ? 'Suspend' : 'Restore'}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
