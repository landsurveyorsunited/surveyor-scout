import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, StatusChip, credentialKindLabel, fmtDate } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { LoadError, btnPrimary, btnSecondary, btnSmall, inputCls, errText } from './dirUi.tsx';
import { dirImport, MAPPED_STATUSES, type DueCredential, type DueReview, type RecheckResult } from '../../services/dirImport.ts';

type Outcome = { name: string; result: RecheckResult; promoted: Record<string, string> };

const CredentialItem: React.FC<{ c: DueCredential; onDone: (r: RecheckResult) => void }> = ({ c, onDone }) => {
  const [status, setStatus] = useState(c.status && (MAPPED_STATUSES as readonly string[]).includes(c.status) ? c.status : 'active');
  const [statusRaw, setStatusRaw] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const send = async (body: Parameters<typeof dirImport.recheck>[1]) => {
    setBusy(true); setErr('');
    try { onDone(await dirImport.recheck(c.id, body)); }
    catch (e) { setErr(errText(e)); }
    finally { setBusy(false); }
  };
  const record = (e: React.FormEvent) => { e.preventDefault(); send(expiresOn ? { status, statusRaw, expiresOn } : { status, statusRaw }); };
  const unavailable = () => {
    const note = prompt('What happened with the source? (for the log)');
    if (note === null) return;
    send({ result: 'source_unavailable', note });
  };

  return (
    <li className="rounded-xl border border-gray-800 bg-gray-900/60 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold text-white break-words mr-auto">{c.companyName} <span className="text-xs font-normal text-gray-400">{c.state}</span></p>
        {c.reasons.map((r) => <StatusChip key={r} tone="warn">{r}</StatusChip>)}
      </div>
      <p className="text-xs text-gray-400 break-words">
        {credentialKindLabel(c.kind)} {c.number}{c.holderName ? ` · ${c.holderName}` : ''} · now <span className="text-gray-200">{c.statusRaw || c.status || 'unknown'}</span>
        {c.expiresOn && ` · expires ${c.expiresOn}`}{c.lastCheckedAt && ` · checked ${fmtDate(c.lastCheckedAt)}`}
        {c.sourceUrl && <> · <a href={c.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-brand-accent hover:underline">source</a></>}
      </p>
      <form onSubmit={record} className="grid gap-2 md:grid-cols-[10rem_1fr_10rem_auto_auto] items-center">
        <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Mapped status">
          {MAPPED_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input className={inputCls} required value={statusRaw} onChange={(e) => setStatusRaw(e.target.value)} placeholder="Status exactly as shown" aria-label="Status exactly as the regulator shows it" />
        <input type="date" className={inputCls} value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} aria-label="Expires on (optional)" title="Expires on (optional)" />
        <div className={`flex flex-wrap gap-2 md:contents ${cardActions}`}>
          <button type="submit" disabled={busy} className={btnPrimary}>Record</button>
          <button type="button" disabled={busy} onClick={unavailable} className={btnSecondary}>Source unavailable</button>
        </div>
      </form>
      {err && <Notice tone="error">{err}</Notice>}
    </li>
  );
};

export const DirRechecks: React.FC = () => {
  const [data, setData] = useState<{ credentials: DueCredential[]; reviews: DueReview[] } | null>(null);
  const [err, setErr] = useState('');
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [promoteErr, setPromoteErr] = useState('');
  const [promoting, setPromoting] = useState(false);

  const load = useCallback(async () => {
    setErr('');
    try { setData(await dirImport.rechecks()); } catch (e) { setErr(errText(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const done = (c: DueCredential, result: RecheckResult) => {
    setOutcomes((o) => [{ name: `${c.companyName} (${c.state} ${c.number})`, result, promoted: {} }, ...o]);
    load();
  };
  const promote = async (oi: number, a: RecheckResult['alternates'][number]) => {
    if (promoting) return;
    setPromoteErr(''); setPromoting(true);
    try {
      await dirImport.promote({ state: a.state, edition: a.edition, companyId: a.company_id, rank: a.openRank });
      setOutcomes((o) => o.map((x, i) => (i === oi ? { ...x, promoted: { ...x.promoted, [`${a.state}|${a.edition}|${a.openRank}`]: a.name } } : x)));
    } catch (e) { setPromoteErr(errText(e)); }
    finally { setPromoting(false); }
  };

  return (
    <div className="space-y-4">
      {outcomes.map((o, oi) => (
        <div key={oi} className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 text-xs text-gray-300 space-y-2" aria-live="polite">
          <p className="text-white font-bold">{o.name}: {o.result.reviewDecision === 'pending' ? 'source unavailable, state review set back to pending' : 'recorded'}</p>
          {!o.result.removedPlacements.length && <p className="text-gray-400">No placements changed.</p>}
          {o.result.removedPlacements.map((p) => {
            const slot = `${p.state}|${p.edition}|${p.rank}`;
            const alts = o.result.alternates.filter((a) => a.state === p.state && a.edition === p.edition && a.openRank === p.rank);
            return (
              <div key={slot} className="space-y-1">
                <p className="text-amber-200">Removed from {p.state} {p.edition} rank {p.rank}.</p>
                {o.promoted[slot] ? <p className="text-emerald-300">Promoted {o.promoted[slot]} to rank {p.rank}.</p>
                  : !alts.length ? <p className="text-gray-400">No verified alternates.</p>
                  : <div className={`flex flex-wrap gap-2 ${cardActions}`}>{alts.map((a) => (
                    <button key={a.company_id} disabled={promoting} onClick={() => promote(oi, a)} className={`${btnSmall} bg-blue-600 text-white`}>Promote {a.name} ({Number(a.score).toFixed(1)})</button>
                  ))}</div>}
              </div>
            );
          })}
        </div>
      ))}
      {promoteErr && <Notice tone="error">{promoteErr}</Notice>}

      {err && !data ? <LoadError what="rechecks" error={err} onRetry={load} />
        : !data ? <LoadingBlock label="Loading rechecks" />
        : (
          <>
            <section className="space-y-2" aria-label="Credentials due">
              <h4 className="text-sm font-bold text-gray-200">Credentials due ({data.credentials.length})</h4>
              {!data.credentials.length ? <p className="text-sm text-gray-400">Nothing due.</p>
                : <ul className="space-y-2">{data.credentials.map((c) => <CredentialItem key={c.id} c={c} onDone={(r) => done(c, r)} />)}</ul>}
            </section>
            {data.reviews.length > 0 && (
              <section className="space-y-2" aria-label="State reviews due">
                <h4 className="text-sm font-bold text-gray-200">State reviews past their recheck date ({data.reviews.length})</h4>
                <ul className="space-y-1 text-xs text-gray-300">
                  {data.reviews.map((r) => <li key={`${r.companyId}|${r.state}`} className="rounded-lg border border-gray-800 bg-gray-900/40 px-3 py-2">{r.companyName} · {r.state} · {r.decision} · due {r.recheckBy}</li>)}
                </ul>
              </section>
            )}
          </>
        )}
    </div>
  );
};
