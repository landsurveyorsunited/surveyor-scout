import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Notice, StatusChip, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate, LoadingBlock } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { affiliateService, AffProvider, AffJobRow } from '../../services/affiliateService.ts';

const FILTERS: [string, string][] = [['ready', 'Ready for approval'], ['rejected', 'Rejected'], ['duplicates', 'Duplicates'], ['location', 'Missing or approximate location'],
  ['freshness', 'Stale or expiring'], ['approved', 'Approved'], ['expired', 'Expired or removed']];
const PAGE = 100;

/** Partner listings waiting for review. Tracking links are shown as text so reviewing never creates billable clicks. */
export const AffReviewQueue: React.FC<{ providers: AffProvider[]; onChange: () => void }> = ({ providers, onChange }) => {
  const [filter, setFilter] = useState('ready');
  const [provider, setProvider] = useState('');
  const [rows, setRows] = useState<AffJobRow[] | null>(null);
  const [offset, setOffset] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setRows((await affiliateService.jobs(provider, true)).jobs); setPicked(new Set()); } catch (e: any) { setMsg({ tone: 'error', text: e.message }); }
  }, [provider]);
  useEffect(() => { load(); }, [load]);
  const names = useMemo(() => new Map(providers.map((p) => [p.id, p.name])), [providers]);
  const { lists, groupSize } = useMemo(() => {
    const groupSize = new Map<string, number>(), open = (rows || []).filter((r) => ['staged', 'approved'].includes(r.status));
    for (const r of open) if (r.dup_group) groupSize.set(r.dup_group, (groupSize.get(r.dup_group) || 0) + 1);
    const t = Date.now();
    const items = (rows || []).map((r) => ({ ...r, d: JSON.parse(r.data || '{}') }));
    const live = items.filter((r) => ['staged', 'approved'].includes(r.status));
    const lists: Record<string, typeof items> = {
      ready: items.filter((r) => r.status === 'staged' && r.relevance !== 'rejected' && !r.dup_of_direct),
      rejected: items.filter((r) => r.status === 'rejected' || (r.relevance === 'rejected' && ['staged', 'approved'].includes(r.status))),
      duplicates: live.filter((r) => r.dup_of_direct || (r.dup_group && (groupSize.get(r.dup_group) || 0) > 1)),
      location: live.filter((r) => r.d.precision !== 'city'),
      freshness: live.filter((r) => Date.parse(r.last_seen) < t - 3 * 864e5 || (r.expires_at && Date.parse(r.expires_at) < t + 7 * 864e5)),
      approved: items.filter((r) => r.status === 'approved'),
      expired: items.filter((r) => ['expired', 'removed'].includes(r.status)),
    };
    for (const k of Object.keys(lists)) lists[k].sort((a, b) => String(a.dup_group).localeCompare(String(b.dup_group)) || b.quality - a.quality || a.id.localeCompare(b.id));
    return { lists, groupSize };
  }, [rows]);
  const decide = async (decision: 'approve' | 'reject' | 'restage', ids: string[]) => {
    setBusy(true); setMsg(null);
    try { const r = await affiliateService.decide({ decision, ids }); setMsg({ tone: 'success', text: `${decision === 'approve' ? 'Approved' : decision === 'reject' ? 'Rejected' : 'Returned to review'}: ${r.count}.` }); await load(); onChange(); }
    catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
  };
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const withJobs = providers.filter((p) => (p.stats.stored || 0) > 0 || (p.stats.expired || 0) > 0 || p.publishing !== 'disabled');
  const list = lists[filter] || [], shown = list.slice(offset, offset + PAGE);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-end">
        <label className="text-xs text-gray-300">Provider
          <select className={`${inputCls} mt-1 w-56`} value={provider} onChange={(e) => { setProvider(e.target.value); setOffset(0); }}>
            <option value="">All providers</option>{withJobs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        {provider && filter === 'ready' && lists.ready.length > 0 && (
          <button className={btnPrimary} disabled={busy} onClick={() => decide('approve', lists.ready.map((r) => r.id))}>Approve all {lists.ready.length} ready listings</button>
        )}
      </div>
      <div className="flex gap-1 overflow-x-auto" role="tablist" aria-label="Queue filters">
        {FILTERS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={filter === k} onClick={() => { setFilter(k); setOffset(0); }}
            className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold max-md:min-h-[44px] ${filter === k ? 'bg-white text-black' : 'bg-white/5 text-gray-300 hover:bg-white/10'}`}>
            {label}{rows ? ` (${lists[k].length})` : ''}</button>
        ))}
      </div>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {!rows ? <LoadingBlock /> : !list.length ? (
        <p className="text-sm text-gray-400 p-4 border border-dashed border-gray-700 rounded-xl">{rows.length ? 'Nothing here.' : 'No partner listings yet. Preview requires an approved feed: connect a provider and run its first sync.'}</p>
      ) : (
        <>
          {picked.size > 0 && (
            <div className={`flex flex-wrap gap-2 p-2 rounded-lg bg-gray-900 sticky top-0 z-10 ${cardActions}`}>
              <span className="text-sm text-gray-300 self-center">{picked.size} selected</span>
              <button className={btnPrimary} disabled={busy} onClick={() => decide('approve', [...picked])}>Approve</button>
              <button className={btnDanger} disabled={busy} onClick={() => decide('reject', [...picked])}>Reject</button>
              <button className={btnSecondary} disabled={busy} onClick={() => decide('restage', [...picked])}>Back to review</button>
            </div>
          )}
          <ul className="space-y-2">
            {shown.map((r) => { const it = { ...r.d, id: r.id, status: r.status, relevance: r.relevance, roleGroup: r.role, quality: r.quality, postedAt: r.posted_at, expiresAt: r.expires_at, lastSeen: r.last_seen,
              provider: { name: names.get(r.provider_id) || r.provider_id }, dupSize: r.dup_group ? groupSize.get(r.dup_group) || 1 : 1, duplicateOfDirect: r.dup_of_direct }; return (
              <li key={it.id} className="p-3 rounded-xl border border-gray-800 bg-gray-900/40 flex gap-3">
                <input type="checkbox" aria-label={`Select ${it.title}`} className="mt-1 w-5 h-5 accent-[#ff9900] shrink-0" checked={picked.has(it.id)} onChange={() => toggle(it.id)} />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap gap-2 items-center">
                    <span className="font-bold text-white">{it.title}</span>
                    <StatusChip tone={it.relevance === 'relevant' ? 'good' : it.relevance === 'adjacent' ? 'warn' : 'bad'}>{it.relevance}{it.roleGroup ? ` · ${it.roleGroup}` : ''}</StatusChip>
                    <StatusChip>{it.status}</StatusChip>
                    <span className="text-xs text-gray-400">{it.provider.name} · quality {it.quality}</span>
                  </div>
                  <p className="text-xs text-gray-300">{it.employer || 'Employer not stated'} · {it.location || 'No location'}{it.precision !== 'city' ? <span className="text-amber-300"> · {it.precision === 'state' ? 'state only' : 'location unknown'}</span> : null}
                    {it.postedAt ? ` · posted ${fmtDate(it.postedAt)}` : ''}{it.expiresAt ? ` · expires ${fmtDate(it.expiresAt)}` : ''} · last seen {fmtDate(it.lastSeen)}{it.req ? ` · req ${it.req}` : ''}</p>
                  <p className="text-xs text-gray-400">{it.reason}</p>
                  {it.duplicateOfDirect && <p className="text-xs text-sky-300">Same vacancy as a <Link className="underline" to={`/jobs?job=${encodeURIComponent(it.duplicateOfDirect)}`}>direct employer posting</Link>: the direct posting is shown instead.</p>}
                  {!it.duplicateOfDirect && it.dupSize > 1 && <p className="text-xs text-sky-300">One of {it.dupSize} partner copies of this vacancy: only the best one is shown publicly.</p>}
                  {it.excerpt && <p className="text-xs text-gray-400 line-clamp-2">{it.excerpt}</p>}
                  <code className="block text-[11px] text-gray-500 break-all select-all">{it.url}</code>
                </div>
              </li>
            ); })}
          </ul>
          <div className="flex gap-2">
            {offset > 0 && <button className={btnSecondary} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</button>}
            {offset + PAGE < list.length && <button className={btnSecondary} onClick={() => setOffset(offset + PAGE)}>Next</button>}
          </div>
        </>
      )}
    </div>
  );
};
