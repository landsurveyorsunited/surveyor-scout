import React, { useRef } from 'react';
import { StatusChip } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { ActionBadge, btnSmall } from './dirUi.tsx';
import { show, type BatchRow, type ChildRow } from '../../services/dirImport.ts';

const OUTCOME_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { set: 'good', insert: 'good', update: 'warn', same: 'neutral', blocked: 'bad' };

const childCounts = (rows?: ChildRow[]) => {
  const c: Record<string, number> = {};
  for (const r of rows || []) c[r.outcome] = (c[r.outcome] || 0) + 1;
  return Object.entries(c).map(([k, n]) => `${n} ${k}`).join(' · ');
};

/** One firm in a batch: action, problems, field diff, child row counts, placements, and match review. */
export const DirBatchRow: React.FC<{ row: BatchRow; canMatch: boolean; busy: boolean; onMatch: (companyId: string) => void }> = ({ row, canMatch, busy, onMatch }) => {
  const p = row.plan;
  const errs = p?.errors || [], warns = p?.warnings || [];
  const needsReview = p?.action === 'review';
  const fields = (p?.fields || []).filter((f) => f.outcome !== 'same');
  const same = (p?.fields || []).length - fields.length;
  const children = ([['Offices', p?.offices], ['Credentials', p?.credentials], ['Coverage', p?.coverage]] as const).filter(([, r]) => r?.length);
  // Stays open after a match is chosen, so the re-planned diff (blocked fields, suggestions) is visible.
  const reviewed = useRef(false);
  if (needsReview) reviewed.current = true;
  const open = needsReview || reviewed.current || errs.length > 0 || row.report.length > 0;

  return (
    <li className="rounded-xl border border-gray-800 bg-gray-900/50">
      <details open={open} className="group">
        <summary className="flex flex-wrap items-center gap-2 px-3 py-2 cursor-pointer list-none max-md:min-h-[44px]">
          <span className="text-sm font-bold text-white break-words mr-auto">{p?.name || row.companyKey} <span className="text-xs font-normal text-gray-400">{row.companyKey}</span></span>
          <ActionBadge action={p?.action} />
          {row.status !== 'planned' && row.status !== 'staged' && <StatusChip>{row.status}</StatusChip>}
          {errs.length > 0 && <StatusChip tone="bad">{errs.length} error{errs.length > 1 ? 's' : ''}</StatusChip>}
          {warns.length > 0 && <StatusChip tone="warn">{warns.length} warning{warns.length > 1 ? 's' : ''}</StatusChip>}
        </summary>
        <div className="px-3 pb-3 space-y-3 text-xs text-gray-300">
          {p && (p.companyId || p.matchedBy || p.claimed) && (
            <p className="text-gray-400">
              {p.companyId && <>Firm <span className="text-gray-200 break-all">{p.companyId}</span></>}
              {p.matchedBy && <> · matched by {p.matchedBy}</>}
              {p.claimed && <> · <span className="text-emerald-300">claimed</span></>}
            </p>
          )}
          {errs.length > 0 && <ul className="space-y-0.5 text-red-300">{errs.map((e, i) => <li key={i}>• {e}</li>)}</ul>}
          {warns.length > 0 && <ul className="space-y-0.5 text-amber-200">{warns.map((w, i) => <li key={i}>• {w}</li>)}</ul>}

          {needsReview && (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2">
              <p className="text-amber-200 font-semibold">Is this an existing firm?</p>
              <ul className="space-y-2">
                {(p!.candidates || []).map((c) => (
                  <li key={c.id} className="space-y-1">
                    <p className="text-white">{c.name}<span className="text-gray-400">{[c.city, c.state].filter(Boolean).length ? ` · ${[c.city, c.state].filter(Boolean).join(', ')}` : ''}</span>{c.claimed && <span className="text-emerald-300"> · claimed</span>}</p>
                    {c.reasons.length > 0 && <p className="text-gray-400">{c.reasons.join(' · ')}</p>}
                    {canMatch && <div className={`flex flex-wrap ${cardActions}`}><button disabled={busy} onClick={() => onMatch(c.id)} className={`${btnSmall} bg-blue-600 text-white`}>Same firm: {c.name}</button></div>}
                  </li>
                ))}
              </ul>
              {canMatch && <div className={`flex flex-wrap ${cardActions}`}><button disabled={busy} onClick={() => onMatch('new')} className={`${btnSmall} bg-gray-700 text-white`}>New firm</button></div>}
            </div>
          )}

          {fields.length > 0 && (
            <div>
              <p className="text-gray-400 mb-1">{needsReview ? 'Fields if added as a new firm' : 'Fields'}{same ? ` (${same} unchanged)` : ''}</p>
              <ul className="space-y-1">
                {fields.map((f) => (
                  <li key={f.field} className="break-words">
                    <span className="text-gray-400">{f.field}: </span>
                    {f.outcome !== 'set' && <><span className="text-gray-400 line-through">{show(f.from)}</span> → </>}
                    <span className="text-white">{show(f.to)}</span>{' '}
                    <StatusChip tone={OUTCOME_TONE[f.outcome]}>{f.outcome}</StatusChip>
                    {f.outcome === 'blocked' && <span className="text-gray-400"> kept firm's value, saved as suggestion</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!fields.length && same > 0 && <p className="text-gray-400">Fields: {same} unchanged</p>}

          {children.length > 0 && (
            <p className="text-gray-400">{children.map(([label, r]) => <span key={label} className="mr-3 inline-block">{label}: <span className="text-gray-200">{childCounts(r as ChildRow[])}</span></span>)}</p>
          )}

          {(p?.reviews || []).length > 0 && (
            <p className="text-gray-400">Reviews: {p!.reviews!.map((r) => `${r.state} ${r.decision}${r.ruleVersion ? ` (rule ${r.ruleVersion})` : ''}${r.recheckBy ? `, recheck by ${r.recheckBy}` : ''}`).join(' · ')}</p>
          )}
          {(p?.placements || []).length > 0 && (
            <p className="text-gray-400">Placements: {p!.placements!.map((x) => `${x.state} ${x.edition} ${x.status}${x.rank ? ` #${x.rank}` : ''}${x.score != null ? ` (${Number(x.score).toFixed(1)})` : ''}`).join(' · ')}</p>
          )}

          {row.report.length > 0 && (
            <div>
              <p className="text-gray-400 mb-1">Report</p>
              <ul className="space-y-0.5">{row.report.map((l, i) => <li key={i}>• {l}</li>)}</ul>
            </div>
          )}
          {!p && <p className="text-gray-400">Not planned yet.</p>}
        </div>
      </details>
    </li>
  );
};
