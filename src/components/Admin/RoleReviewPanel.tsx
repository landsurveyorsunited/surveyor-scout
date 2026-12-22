import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary as btnPrimaryBase, btnSecondary as btnSecondaryBase, btnDanger as btnDangerBase, inputCls as inputBase, fmtDate } from '../Org/ui.tsx';
import { tap, phoneText, cardActions, CardFields, CardField } from './ResponsiveTable.tsx';

// Phones get 44px tap targets and 16px form text (no iOS zoom); md+ keeps the shared sizes.
const btnPrimary = `${btnPrimaryBase} ${tap}`, btnSecondary = `${btnSecondaryBase} ${tap}`, btnDanger = `${btnDangerBase} ${tap}`;
const inputCls = `${inputBase} ${phoneText}`;
const linkBtn = 'max-md:inline-flex max-md:items-center max-md:min-h-[44px]';
const COUNT_COLS = [['pending', 'Waiting'], ['held', 'Held'], ['published', 'Published'], ['merged', 'Merged'], ['closed', 'Closed'], ['publishable', 'Ready to publish'], ['waitingOnOperator', 'Needs operator'], ['waitingOnEvidence', 'Needs evidence']] as const;

type Item = any;
const STATES = [['open', 'Waiting'], ['held', 'Held'], ['published', 'Published'], ['merged', 'Merged'], ['closed', 'Closed'], ['all', 'All']] as const;
const BUCKET_TONE: Record<string, 'good' | 'warn' | 'bad'> = { fresh: 'good', aging: 'warn', stale: 'bad' };

/** Imported roles: why each one is waiting, and publish / hold / merge / close decisions with history and reversal. */
export const RoleReviewPanel: React.FC = () => {
  const [state, setState] = useState<string>('open');
  const [data, setData] = useState<{ items: Item[]; sources: any[] } | null>(null);
  const [counts, setCounts] = useState<any>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warn'; text: string; itemId?: string } | null>(null);
  const [termsFor, setTermsFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [bulk, setBulk] = useState<{ decision: string; reason: string; preview?: any } | null>(null);
  const load = useCallback(async () => {
    setError('');
    try { const d = await api(`/api/role-review?state=${state}`); const c = await api('/api/role-review/counts'); setData(d); setCounts(c); }
    catch (e: any) { setError(e.message); }
  }, [state]);
  useEffect(() => { load(); setPicked([]); }, [load]);
  const run = async (fn: () => Promise<any>, done: (r: any) => string, itemId?: string) => {
    setBusy(true); setMsg(null);
    try { const r = await fn(); setMsg({ tone: 'success', text: done(r), itemId }); await load(); }
    catch (e: any) { setMsg({ tone: 'error', text: e.details?.reasons ? `${e.message}: ${e.details.reasons.map((x: any) => x.text).join(' ')}` : e.message, itemId }); }
    finally { setBusy(false); }
  };
  const saveTerms = (sourceId: string, listing: string, evidence: string) =>
    run(() => api(`/api/role-review/sources/${encodeURIComponent(sourceId)}`, { method: 'PUT', body: { listing, evidence } }), () => { setTermsFor(null); return 'Listing permission recorded. Roles from this source that pass every other check can now be published.'; });
  const decide = (id: string, decision: string, extra: any = {}) => {
    if ((decision === 'hold' || decision === 'close') && !extra.reason) {
      const reason = prompt(decision === 'hold' ? 'Why is this role on hold? (required)' : 'Why is this role closed? (required)');
      if (!reason?.trim()) return;
      extra.reason = reason.trim();
    }
    run(() => api(`/api/role-review/${encodeURIComponent(id)}`, { body: { decision, ...extra } }), (r) => r.to === 'published' ? 'Published. It is now on the public Jobs board.' : `${decision}: ${r.from} → ${r.to}`, id);
  };
  const reverse = (decisionId: string) => {
    const reason = prompt('Why was that decision wrong? (required)');
    if (!reason?.trim()) return;
    run(() => api(`/api/role-review/decisions/${encodeURIComponent(decisionId)}/reverse`, { body: { reason } }), () => 'Decision reversed');
  };

  if (error && !data) return <Notice tone="error">Could not load the review queue: {error} <button className={`underline font-bold ${linkBtn}`} onClick={load}>Retry</button></Notice>;
  if (!data) return <LoadingBlock label="Loading review queue" />;
  const unrecorded = (counts ? Object.keys(counts.bySource) : []).length;
  const sourceRows = counts ? Object.entries(counts.bySource).map(([name, c]: any) => {
    const src = data.items.find((i: Item) => i.sourceName === name)?.sourceId;
    return { name, c, src, terms: data.sources.find((s) => s.sourceId === src) };
  }) : [];
  const termsCell = (r: (typeof sourceRows)[number]) => <>{r.terms ? <span title={r.terms.evidence}>{r.terms.listing}</span> : <span className="text-amber-300">not recorded</span>}
    {r.src && <button className={`ml-2 underline text-brand-accent ${linkBtn}`} onClick={() => setTermsFor(r.src)}>Set</button>}</>;
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h2 className="text-xl font-bold text-white">Imported role review</h2>
        <p className="text-sm text-gray-400">A role is published only when its source allows listing, the opening was confirmed live in the last 7 days, the employer and work location are named, and the application link is usable. Every decision is recorded and can be reversed.</p>
        {counts && <p className="text-sm text-gray-300">{counts.publicJobs} public roles · {counts.lsuJobsBoard.note}</p>}
      </header>
      {msg && !msg.itemId && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {termsFor && <SourceTermsForm name={data.items.find((i: Item) => i.sourceId === termsFor)?.sourceName || termsFor} current={data.sources.find((x) => x.sourceId === termsFor)} busy={busy}
        onCancel={() => setTermsFor(null)} onSave={(l, e) => saveTerms(termsFor, l, e)} />}

      {counts && (
        <section aria-labelledby="rr-counts" className="overflow-x-auto">
          <h3 id="rr-counts" className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-2">By source ({unrecorded})</h3>
          <table className="hidden md:table w-full text-xs text-left">
            <thead className="text-gray-400"><tr>{['Source', 'Listing terms', ...COUNT_COLS.map(([, l]) => l)].map((h) => <th key={h} className="pr-3 py-1">{h}</th>)}</tr></thead>
            <tbody>{sourceRows.map((r) => (
              <tr key={r.name} className="border-t border-gray-800 text-gray-300">
                <td className="py-1.5 pr-3">{r.name}</td>
                <td className="pr-3">{termsCell(r)}</td>
                {COUNT_COLS.map(([k]) => <td key={k} className="pr-3 tabular-nums">{r.c[k]}</td>)}
              </tr>
            ))}</tbody>
          </table>
          <ul className="md:hidden space-y-2">{sourceRows.map((r) => (
            <li key={r.name} className="p-3 rounded-xl bg-gray-900/60 border border-gray-800 space-y-2">
              <p className="font-bold text-white text-sm break-words">{r.name}</p>
              <p className="text-xs text-gray-300 flex flex-wrap items-center"><span className="text-gray-400 mr-2">Listing terms</span>{termsCell(r)}</p>
              <CardFields cols="grid-cols-[1fr_auto_1fr_auto]">
                {COUNT_COLS.map(([k, l]) => <CardField key={k} label={l}><span className="tabular-nums">{r.c[k]}</span></CardField>)}
              </CardFields>
            </li>
          ))}</ul>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Review state" className="flex flex-wrap gap-1">
          {STATES.map(([k, l]) => <button key={k} role="tab" aria-selected={state === k} onClick={() => setState(k)}
            className={`px-3 min-h-[34px] ${tap} rounded-lg text-sm font-bold ${state === k ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-300'}`}>{l}</button>)}
        </div>
        <button className={btnSecondary} disabled={busy} onClick={() => run(() => api('/api/role-review/check', { body: { limit: 10 } }), (r) => `Checked ${r.checked.length} links: ${r.checked.map((c: any) => c.result).join(', ') || 'none due'}`)}>Check links now</button>
      </div>

      {picked.length > 0 && (
        <section className="p-3 rounded-xl border border-brand-accent/40 space-y-2" aria-label="Bulk action">
          <p className="text-sm text-white font-bold">{picked.length} selected</p>
          <div className={`flex flex-wrap gap-2 items-end ${cardActions}`}>
            <select className={`${inputCls} md:w-40`} value={bulk?.decision || ''} onChange={(e) => setBulk({ decision: e.target.value, reason: bulk?.reason || '' })} aria-label="Bulk decision">
              <option value="">Choose…</option><option value="publish">Publish</option><option value="hold">Hold</option><option value="close">Close</option></select>
            {bulk?.decision && bulk.decision !== 'publish' && <input className={`${inputCls} flex-1 md:min-w-[14rem]`} placeholder="Reason (required)" value={bulk.reason} onChange={(e) => setBulk({ ...bulk, reason: e.target.value, preview: undefined })} />}
            <button className={btnSecondary} disabled={busy || !bulk?.decision} onClick={async () => {
              setBusy(true); setMsg(null);
              try { const p = await api('/api/role-review/bulk', { body: { itemIds: picked, decision: bulk!.decision, reason: bulk!.reason, preview: true } }); setBulk({ ...bulk!, preview: p }); }
              catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
            }}>Preview</button>
          </div>
          {bulk?.preview && (
            <div className="space-y-2">
              <ul className="text-xs space-y-0.5">{bulk.preview.outcomes.map((o: any) => <li key={o.id} className={o.allowed ? 'text-emerald-300' : 'text-gray-400'}>{o.allowed ? '✓' : '✗'} {o.title} ({o.source}): {o.from} → {o.to}{o.why ? ` · blocked by ${o.why}` : ''}</li>)}</ul>
              <button className={`${btnPrimary} max-md:w-full`} disabled={busy || !bulk.preview.willChange} onClick={() => run(() => api('/api/role-review/bulk', { body: { itemIds: picked, decision: bulk.decision, reason: bulk.reason, preview: false, token: bulk.preview.token } }),
                (r) => { setBulk(null); setPicked([]); return `Applied to ${r.applied}; skipped ${r.skipped.length}`; })}>Apply to {bulk.preview.willChange}</button>
            </div>
          )}
        </section>
      )}

      {!data.items.length ? <p className="text-sm text-gray-400">Nothing in this list.</p> : (
        <ul className="space-y-3">{data.items.map((it: Item) => <RoleRow key={it.id} it={it} picked={picked.includes(it.id)} busy={busy} msg={msg?.itemId === it.id ? msg : null} onRecordTerms={() => setTermsFor(it.sourceId)}
          onPick={() => setPicked((p) => (p.includes(it.id) ? p.filter((x) => x !== it.id) : [...p, it.id]))} onDecide={decide} onReverse={reverse} />)}</ul>
      )}
    </div>
  );
};

const RoleRow: React.FC<{ it: Item; picked: boolean; busy: boolean; msg: { tone: 'success' | 'error' | 'warn'; text: string } | null; onRecordTerms: () => void; onPick: () => void; onDecide: (id: string, d: string, extra?: any) => void; onReverse: (id: string) => void }> = ({ it, picked, busy, msg, onRecordTerms, onPick, onDecide, onReverse }) => {
  const [applyUrl, setApplyUrl] = useState(it.canonicalUrl);
  const blocking = it.reasons.filter((r: any) => r.blocking);
  const ambiguous = it.reasons.some((r: any) => r.code === 'AMBIGUOUS_APPLY_URL');
  // An apply-link choice made here resolves AMBIGUOUS_APPLY_URL, and a hold is lifted by publishing, so neither disables Publish.
  const blockedForPublish = blocking.filter((r: any) => r.code !== 'OPERATOR_HOLD' && !(r.code === 'AMBIGUOUS_APPLY_URL' && it.applyChoices.length > 1));
  const needsTerms = blocking.some((r: any) => r.code === 'SOURCE_PERMISSION_UNKNOWN' || r.code === 'SOURCE_NOT_PERMITTED');
  const latest = it.history.find((h: any) => h.decision !== 'reverse' && !h.reversedAt);
  return (
    <li className="p-4 rounded-xl bg-gray-900/60 border border-gray-700 space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        <label className="shrink-0 max-md:-m-2.5 max-md:p-2.5 flex"><input type="checkbox" className="mt-1 accent-[#ff9900] w-4 h-4 max-md:w-5 max-md:h-5 max-md:mt-0" checked={picked} onChange={onPick} aria-label={`Select ${it.title}`} /></label>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-white break-words">{it.title}</p>
          <p className="text-xs text-gray-300">{it.employer || <span className="text-amber-300">Employer not named</span>} · {it.location || <span className="text-amber-300">No work location</span>}{it.salary ? ` · ${it.salary}` : ''}</p>
        </div>
        <StatusChip tone={it.state === 'published' ? 'good' : it.state === 'held' ? 'warn' : it.state === 'closed' || it.state === 'merged' ? 'neutral' : 'warn'}>{it.state}</StatusChip>
        <StatusChip tone={BUCKET_TONE[it.freshness.bucket]}>{it.freshness.bucket}</StatusChip>
        <span className="text-xs text-gray-400 tabular-nums">{it.completeness}% complete</span>
      </div>
      <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] md:grid-cols-[8.5rem_1fr] gap-x-3 gap-y-0.5 text-xs">
        <dt className="text-gray-400">Source</dt><dd className="text-gray-300">{it.sourceName}</dd>
        <dt className="text-gray-400">Apply at ({it.canonicalKind})</dt><dd className="break-all"><a className="underline text-gray-200" href={it.canonicalUrl} target="_blank" rel="noopener noreferrer">{it.canonicalUrl}</a></dd>
        {it.canonicalUrl !== it.originalUrl && <><dt className="text-gray-400">Original listing</dt><dd className="break-all"><a className="underline text-gray-400" href={it.originalUrl} target="_blank" rel="noopener noreferrer">{it.originalUrl}</a></dd></>}
        <dt className="text-gray-400">Posted / first seen</dt><dd className="text-gray-300">{fmtDate(it.postedAt) || 'unknown'} / {fmtDate(it.firstSeenAt) || 'unknown'}</dd>
        <dt className="text-gray-400">Last confirmed live</dt><dd className="text-gray-300">{it.lastSuccessfulCheckAt ? fmtDate(it.lastSuccessfulCheckAt) : 'never'}{it.lastCheck ? ` · last check ${fmtDate(it.lastCheck.at)}: ${it.lastCheck.status}${it.lastCheck.http ? ` (HTTP ${it.lastCheck.http})` : ''}${it.lastCheck.error ? ` ${it.lastCheck.error}` : ''}` : ''}</dd>
        {it.duplicates.length > 0 && <><dt className="text-gray-400">Possible duplicates</dt><dd className="text-gray-300">{it.duplicates.map((d: any) => `${d.title} · ${d.source} (${d.state}${d.sameUrl ? ', same link' : ''})`).join('; ')}</dd></>}
      </dl>
      {it.reasons.length > 0 && (
        <ul className="text-xs space-y-0.5" aria-label="Why it is waiting">{it.reasons.map((r: any, i: number) => (
          <li key={i} className={r.blocking ? 'text-amber-200' : 'text-gray-400'}>{r.blocking ? '■' : '·'} <b>{r.code}</b>: {r.text}{r.detail ? ` (${r.detail})` : ''}{r.blocking && r.waitingOn !== 'none' ? ` · waiting on ${r.waitingOn}` : ''}</li>
        ))}</ul>
      )}
      {!blocking.length && it.state !== 'published' && it.state !== 'merged' && <p className="text-xs text-emerald-300">Ready to publish.</p>}
      {blockedForPublish.length > 0 && !['published', 'merged', 'closed'].includes(it.state) && (
        <p className="text-xs text-amber-200">Can't publish yet: {blockedForPublish.map((r: any) => r.text).join(' ')}
          {needsTerms && <button className={`ml-2 underline font-bold text-brand-accent ${linkBtn}`} onClick={onRecordTerms}>Record listing permission for this source</button>}</p>
      )}
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <div className={`flex flex-wrap gap-2 items-center ${cardActions}`}>
        {ambiguous && it.applyChoices.length > 1 && (
          <select className={`${inputCls} md:max-w-xs max-md:!basis-full`} aria-label="Application destination" value={applyUrl} onChange={(e) => setApplyUrl(e.target.value)}>{it.applyChoices.map((u: string) => <option key={u} value={u}>{u}</option>)}</select>
        )}
        {!['published', 'merged'].includes(it.state) && <button className={btnPrimary} disabled={busy || blockedForPublish.length > 0} title={blockedForPublish.length ? 'Resolve the reasons above first' : undefined} onClick={() => onDecide(it.id, 'publish', ambiguous ? { applyUrl } : {})}>Publish</button>}
        {it.state !== 'held' && it.state !== 'closed' && <button className={btnSecondary} disabled={busy} onClick={() => onDecide(it.id, 'hold')}>Hold</button>}
        {it.duplicates.filter((d: any) => !['merged', 'closed'].includes(d.state)).map((d: any) => it.state !== 'merged' && (
          <button key={d.id} className={btnSecondary} disabled={busy} onClick={() => onDecide(it.id, 'merge', { targetId: d.id })}>Merge into {d.source}</button>))}
        {it.reasons.some((r: any) => r.code === 'POSSIBLE_DUPLICATE') && <button className={btnSecondary} disabled={busy} onClick={() => onDecide(it.id, 'distinct')}>Not a duplicate</button>}
        {it.state !== 'closed' && <button className={btnDanger} disabled={busy} onClick={() => onDecide(it.id, 'close')}>Close</button>}
      </div>
      {it.history.length > 0 && (
        <details className="text-xs text-gray-400"><summary className={`cursor-pointer ${linkBtn}`}>Decision history ({it.history.length})</summary>
          <ol className="mt-1 space-y-0.5">{it.history.map((h: any) => (
            <li key={h.id} className={h.reversedAt ? 'line-through opacity-60' : ''}>{fmtDate(h.at)} · {h.by} · {h.decision} ({h.from} → {h.to}){h.reason ? `: ${h.reason}` : ''}
              {latest?.id === h.id && <button className={`ml-2 underline text-brand-accent no-underline-none ${linkBtn}`} onClick={() => onReverse(h.id)}>Reverse</button>}</li>
          ))}</ol>
        </details>
      )}
    </li>
  );
};

/** Records whether a source allows its roles to be listed here, with the evidence for it. */
const SourceTermsForm: React.FC<{ name: string; current?: any; busy: boolean; onCancel: () => void; onSave: (listing: string, evidence: string) => void }> = ({ name, current, busy, onCancel, onSave }) => {
  const [listing, setListing] = useState(current?.listing && current.listing !== 'unknown' ? current.listing : 'permitted');
  const [evidence, setEvidence] = useState(current?.evidence || '');
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); ref.current?.querySelector('input')?.focus({ preventScroll: true }); }, []);
  return (
    <form ref={ref} className="p-4 rounded-xl border border-brand-accent/50 bg-gray-900 space-y-3" onSubmit={(e) => { e.preventDefault(); onSave(listing, evidence.trim()); }} aria-label="Listing permission">
      <p className="font-bold text-white">Listing permission: {name}</p>
      <fieldset className="flex flex-wrap gap-4 text-sm text-gray-200">
        <legend className="sr-only">Does this source allow its roles to be listed here?</legend>
        {[['permitted', 'Allowed to list'], ['not_permitted', 'Not allowed'], ['unknown', 'Unknown']].map(([v, l]) => (
          <label key={v} className={`flex items-center gap-2 ${tap}`}><input type="radio" name="listing" value={v} checked={listing === v} onChange={() => setListing(v)} className="accent-[#ff9900]" />{l}</label>))}
      </fieldset>
      {listing !== 'unknown' && (
        <label className="block text-sm text-gray-300">Evidence (required): a link to the source's terms, or who gave permission and when
          <textarea className={`${inputCls} mt-1 w-full`} rows={2} value={evidence} onChange={(e) => setEvidence(e.target.value)} required /></label>
      )}
      <div className={`flex flex-wrap gap-2 ${cardActions}`}><button type="submit" className={btnPrimary} disabled={busy || (listing !== 'unknown' && !evidence.trim())}>Save</button><button type="button" className={btnSecondary} onClick={onCancel}>Cancel</button></div>
    </form>
  );
};
