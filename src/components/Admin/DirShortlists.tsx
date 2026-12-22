import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, StatusChip } from '../Org/ui.tsx';
import { CardFields, CardField } from './ResponsiveTable.tsx';
import { LoadError, btnSmall, inputCls, errText } from './dirUi.tsx';
import { dirImport, US_STATES, type Placement } from '../../services/dirImport.ts';

const STATUS_TONE: Record<string, 'good' | 'warn' | 'bad'> = { selected: 'good', alternate: 'warn', removed: 'bad' };
const REVIEW_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { verified: 'good', pending: 'warn', failed: 'bad' };

export const DirShortlists: React.FC = () => {
  const [state, setState] = useState('');
  const [rows, setRows] = useState<Placement[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!state) return;
    setErr(''); setLoading(true);
    try { setRows((await dirImport.shortlist(state)).placements); } catch (e) { setErr(errText(e)); setRows(null); }
    finally { setLoading(false); }
  }, [state]);
  useEffect(() => { setRows(null); setMsg(null); load(); }, [load]);

  const promote = async (p: Placement, editionRows: Placement[]) => {
    const taken = new Set(editionRows.filter((r) => r.status === 'selected').map((r) => r.rank));
    const open = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((n) => !taken.has(n));
    const ans = prompt(`Promote ${p.name} into which open rank (1–10)?`, open ? String(open) : '');
    if (ans === null) return;
    const rank = Number(ans);
    setBusy(true); setMsg(null);
    try {
      await dirImport.promote({ state, edition: p.edition, companyId: p.companyId, rank });
      setMsg({ tone: 'success', text: `${p.name} promoted to rank ${rank}.` });
      await load();
    } catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
    finally { setBusy(false); }
  };

  const editions = rows ? [...new Set(rows.map((r) => r.edition))] : [];
  const score = (p: Placement) => (p.score != null ? Number(p.score).toFixed(1) : '—');
  const promoteBtn = (p: Placement, ed: Placement[], full = false) => p.status === 'alternate'
    ? <button disabled={busy} onClick={() => promote(p, ed)} className={`${btnSmall} bg-blue-600 text-white ${full ? 'w-full' : ''}`}>Promote</button> : null;

  return (
    <div className="space-y-4">
      <label className="block max-w-xs">
        <span className="block text-xs font-semibold text-gray-300 mb-1">State</span>
        <select className={inputCls} value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">Choose a state…</option>
          {US_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {!state ? null
        : err ? <LoadError what={`the ${state} shortlist`} error={err} onRetry={load} />
        : loading && !rows ? <LoadingBlock label="Loading shortlist" />
        : !rows?.length ? <p className="text-sm text-gray-400">No placements in {state}.</p>
        : editions.map((ed) => {
          const list = rows.filter((r) => r.edition === ed);
          const selected = list.filter((r) => r.status === 'selected').length;
          return (
            <section key={ed} className="space-y-2" aria-label={`Edition ${ed}`}>
              <h4 className="text-sm font-bold text-gray-200">{state} {ed} <span className={`text-xs font-normal ${selected < 10 ? 'text-amber-300' : 'text-gray-400'}`}>{selected} selected{selected < 10 ? ' · shortfall' : ''}</span></h4>
              <table className="hidden md:table w-full text-xs text-left text-gray-300">
                <thead className="text-gray-400"><tr><th className="py-1 pr-3">Rank</th><th className="pr-3">Firm</th><th className="pr-3 text-right">Score</th><th className="pr-3">Status</th><th className="pr-3">Review</th><th className="pr-3">Claimed</th><th></th></tr></thead>
                <tbody>
                  {list.map((p) => (
                    <tr key={p.companyId} className="border-t border-gray-800">
                      <td className="py-1.5 pr-3 tabular-nums">{p.rank ?? '—'}</td>
                      <td className="pr-3 text-white">{p.name}</td>
                      <td className="pr-3 text-right tabular-nums">{score(p)}</td>
                      <td className="pr-3"><StatusChip tone={STATUS_TONE[p.status]}>{p.status}</StatusChip></td>
                      <td className="pr-3">{p.review ? <StatusChip tone={REVIEW_TONE[p.review] || 'neutral'}>{p.review}</StatusChip> : <span className="text-gray-400">none</span>}</td>
                      <td className="pr-3">{p.claimed ? 'Yes' : 'No'}</td>
                      <td className="text-right">{promoteBtn(p, list)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="md:hidden space-y-2">
                {list.map((p) => (
                  <li key={p.companyId} className="p-3 rounded-xl bg-gray-900/60 border border-gray-800 space-y-2">
                    <p className="text-sm font-bold text-white break-words">{p.rank ? `#${p.rank} ` : ''}{p.name} <StatusChip tone={STATUS_TONE[p.status]}>{p.status}</StatusChip></p>
                    <CardFields>
                      <CardField label="Score">{score(p)}</CardField>
                      <CardField label="Review">{p.review || 'none'}</CardField>
                      <CardField label="Claimed">{p.claimed ? 'Yes' : 'No'}</CardField>
                    </CardFields>
                    {promoteBtn(p, list, true)}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
    </div>
  );
};
