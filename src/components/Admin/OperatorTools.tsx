import React, { useCallback, useEffect, useState } from 'react';
import { orgService } from '../../services/orgService.ts';
import { Notice, StatusChip, btnPrimary as btnPrimaryBase, btnSecondary as btnSecondaryBase, btnDanger as btnDangerBase, inputCls as inputBase, fmtDate } from '../Org/ui.tsx';
import { tap, phoneText, cardActions, ScrollFade } from './ResponsiveTable.tsx';

// Phones get 44px tap targets and 16px form text (no iOS zoom); md+ keeps the shared sizes.
const btnPrimary = `${btnPrimaryBase} ${tap}`, btnSecondary = `${btnSecondaryBase} ${tap}`, btnDanger = `${btnDangerBase} ${tap}`;
const inputCls = `${inputBase} ${phoneText}`;

const ask = (q: string) => { const r = prompt(q); return r && r.trim() ? r.trim() : null; };

/** Disputed claims, stale contact details, duplicate offices, reversible company merges, and directory demand. */
export const OperatorTools: React.FC = () => {
  const [h, setH] = useState<any>(null);
  const [dir, setDir] = useState<any>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [merge, setMerge] = useState({ fromId: '', toId: '' });
  const load = useCallback(() => {
    setError('');
    Promise.all([orgService.orgHealth(), orgService.directoryAdmin()]).then(([a, b]) => { setH(a); setDir(b); }).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const run = async (fn: () => Promise<unknown>, done: string) => {
    setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: done }); load(); } catch (e: any) { setMsg({ tone: 'error', text: e.message }); }
  };
  if (error) return <Notice tone="error">Operator tools: {error} <button className={`underline font-bold ${tap}`} onClick={load}>Retry</button></Notice>;
  if (!h) return null;
  return (
    <section className="space-y-6" aria-labelledby="ops-h">
      <h3 id="ops-h" className="text-sm font-bold uppercase tracking-wider text-gray-400">Operator tools</h3>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <div>
        <h4 className="text-sm font-bold text-white">Disputed claims ({h.disputes.length})</h4>
        {!h.disputes.length ? <p className="text-sm text-gray-400">None.</p> : <ul className="mt-2 space-y-2">{h.disputes.map((d: any) => (
          <li key={d.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 text-sm">
            <p className="text-white font-bold">{d.firmName} <StatusChip tone={d.status === 'revoked' ? 'bad' : 'warn'}>{d.status}</StatusChip></p>
            <p className="text-xs text-gray-400">@{d.by} · {fmtDate(d.at)} · current owner @{d.owner || '—'}</p>
            <p className="text-gray-200 mt-1">“{d.reason}”</p>
            <div className={`mt-2 flex flex-wrap gap-2 ${cardActions}`}>
              {d.status === 'open' && <><button className={btnSecondary} onClick={() => { const r = ask('Why dismiss?'); if (r) run(() => orgService.decideDispute(d.id, 'dismiss', r), 'Dismissed'); }}>Dismiss</button>
                <button className={btnDanger} onClick={() => { const r = ask('Why revoke ownership? (reversible)'); if (r) run(() => orgService.decideDispute(d.id, 'revoke', r), 'Ownership revoked; staff access removed'); }}>Revoke ownership</button></>}
              {d.status === 'revoked' && <button className={btnSecondary} onClick={() => { const r = ask('Why reinstate?'); if (r) run(() => orgService.decideDispute(d.id, 'reverse', r), 'Owner and staff reinstated'); }}>Reverse: reinstate owner</button>}
            </div>
          </li>))}</ul>}
      </div>

      <div>
        <h4 className="text-sm font-bold text-white">Contact details not confirmed in a year ({h.staleContacts.length})</h4>
        {!h.staleContacts.length ? <p className="text-sm text-gray-400">None.</p> : <ul className="mt-2 divide-y divide-gray-800 text-sm">{h.staleContacts.slice(0, 30).map((c: any) => (
          <li key={c.id} className="py-2 flex flex-wrap items-center gap-2">
            <span className="flex-1 min-w-0 text-gray-200">{c.name} <span className="text-xs text-gray-400">{[c.phone, c.website].filter(Boolean).join(' · ')} · last confirmed {c.lastConfirmed ? fmtDate(c.lastConfirmed) : 'never'}{c.managed ? '' : ' · unclaimed'}</span></span>
            {c.flagged ? <button className={btnSecondary} onClick={() => run(() => orgService.flagContact(c.id, false), 'Flag cleared')}>Clear flag</button>
              : <button className={btnSecondary} onClick={() => run(() => orgService.flagContact(c.id, true), c.managed ? 'Flagged; the owner was asked to confirm' : 'Flagged as possibly out of date')}>Flag as possibly out of date</button>}
          </li>))}</ul>}
      </div>

      <div>
        <h4 className="text-sm font-bold text-white">Duplicate offices ({h.duplicateOffices.length})</h4>
        {!h.duplicateOffices.length ? <p className="text-sm text-gray-400">None found.</p> : <ul className="mt-2 space-y-2">{h.duplicateOffices.map((g: any) => (
          <li key={g.offices.map((o: any) => o.id).join()} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 text-sm">
            <p className="text-white font-bold">{g.firmName}</p>
            <ul className="text-xs text-gray-300">{g.offices.map((o: any) => <li key={o.id}>{o.label} · {[o.street, o.city, o.state].filter(Boolean).join(', ')}{o.isPrimary ? ' (main)' : ''}</li>)}</ul>
            <button className={`${btnSecondary} mt-2 max-md:w-full`} onClick={() => { const r = ask(`Keep “${g.offices[0].label}” and merge “${g.offices[1].label}” into it? Reason:`); if (r) run(() => orgService.mergeOffices(g.offices[0].id, g.offices[1].id, r), 'Offices merged; coverage, jobs and staff moved'); }}>Merge into the first</button>
          </li>))}</ul>}
      </div>

      <div>
        <h4 className="text-sm font-bold text-white">Merge two company records</h4>
        <p className="text-xs text-gray-400">The first firm's links, IDs, offices, coverage, credentials and jobs move to the second. Applications and staff stay with the first. Reversible.</p>
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const r = ask('Reason for the merge'); if (r) run(() => orgService.mergeCompanies(merge.fromId.trim(), merge.toId.trim(), r), 'Merged. Old links now open the kept firm.'); }}>
          <label className="text-xs text-gray-400 max-md:w-full">Merge (firm ID)<input className={`${inputCls} mt-1`} value={merge.fromId} onChange={(e) => setMerge({ ...merge, fromId: e.target.value })} required /></label>
          <label className="text-xs text-gray-400 max-md:w-full">into (firm ID)<input className={`${inputCls} mt-1`} value={merge.toId} onChange={(e) => setMerge({ ...merge, toId: e.target.value })} required /></label>
          <button className={`${btnPrimary} max-md:w-full`}>Merge</button>
        </form>
        {h.merges.length > 0 && <ul className="mt-2 text-xs text-gray-300 space-y-1">{h.merges.map((m: any) => (
          <li key={m.id} className={m.reversedAt ? 'opacity-60' : ''}>{fmtDate(m.at)} · {m.kind} {m.fromId} → {m.toId} · {m.by} · {m.reason}{m.reversedAt ? ` · reversed ${fmtDate(m.reversedAt)}` : <> · <button className={`underline text-brand-accent ${tap}`} onClick={() => { const r = ask('Why reverse?'); if (r) run(() => orgService.reverseMerge(m.id, r), 'Merge reversed'); }}>Reverse</button></>}</li>))}</ul>}
      </div>

      {dir && (
        <div>
          <h4 className="text-sm font-bold text-white">Find a surveyor</h4>
          <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const v = Number((e.currentTarget.elements.namedItem('r') as HTMLInputElement).value); run(() => orgService.setDirectorySettings(v), 'Fallback radius saved'); }}>
            <label className="text-xs text-gray-400">Fallback radius for firms without listed coverage (miles)<input name="r" type="number" min={5} max={300} defaultValue={dir.settings.fallbackRadiusMiles} className={`${inputCls} mt-1 w-32`} /></label>
            <button className={btnSecondary}>Save</button>
          </form>
          <p className="text-xs text-gray-400 mt-3">Demand in the last 90 days, by county and project (no addresses or ZIP codes are recorded):</p>
          {dir.demand.length ? <ScrollFade className="mt-1"><table className="text-xs text-left w-full max-md:whitespace-nowrap"><thead className="text-gray-400"><tr><th className="pr-3">Area</th><th className="pr-3">Project</th><th className="pr-3">Searches</th><th>No coverage</th></tr></thead>
            <tbody>{dir.demand.slice(0, 25).map((d: any, i: number) => <tr key={i} className="border-t border-gray-800 text-gray-300"><td className="pr-3 py-1">{d.county ? `${d.county} County, ` : ''}{d.state}</td><td className="pr-3">{d.project}</td><td className="pr-3 tabular-nums">{d.searches}</td><td className="tabular-nums">{d.noCoverage}</td></tr>)}</tbody></table></ScrollFade>
            : <p className="text-xs text-gray-400">No searches yet.</p>}
        </div>
      )}
    </section>
  );
};
