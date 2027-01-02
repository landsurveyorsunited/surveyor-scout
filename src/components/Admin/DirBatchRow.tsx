import React, { useRef } from 'react';
import { StatusChip } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { ActionBadge, btnSmall } from './dirUi.tsx';
import { show, type AiCheck, type BatchRow, type ChildRow } from '../../services/dirImport.ts';

export const AI_LABEL: Record<string, [string, 'good' | 'warn' | 'bad' | 'neutral']> = {
  verified: ['AI: verified', 'good'], check: ['AI: check', 'warn'], mismatch: ['AI: mismatch', 'bad'], closed: ['AI: closed', 'bad'], unreachable: ['AI: site down', 'warn'],
};
const SIGNALS: [keyof NonNullable<AiCheck['signals']>, string][] = [['nameOnSite', 'name'], ['phoneOnSite', 'phone'], ['emailOnSite', 'email'], ['cityOnSite', 'city'], ['surveyingWords', 'surveying']];

const AiBlock: React.FC<{ ai: AiCheck; busy: boolean; onVerify: () => void }> = ({ ai, busy, onVerify }) => {
  const sig = ai.signals || {};
  return (
    <div className="space-y-1 rounded-lg border border-gray-800 bg-gray-950/40 p-2">
      <p className="flex flex-wrap items-center gap-2">
        <StatusChip tone={AI_LABEL[ai.verdict]?.[1] || 'neutral'}>{AI_LABEL[ai.verdict]?.[0] || ai.verdict}</StatusChip>
        {ai.confidence > 0 && <span className="text-gray-400">{Math.round(ai.confidence * 100)}% sure</span>}
        <button disabled={busy} onClick={onVerify} className={`${btnSmall} bg-gray-700 text-white ml-auto`}>Re-check</button>
      </p>
      {ai.summary && <p className="text-gray-200">{ai.summary}</p>}
      {sig.siteReached && (
        <p className="text-gray-400">On site: {SIGNALS.filter(([k]) => sig[k] != null).map(([k, l]) => <span key={k} className={`mr-2 ${sig[k] ? 'text-emerald-300' : 'text-red-300'}`}>{sig[k] ? '✓' : '✗'} {l}</span>)}
          {sig.redirectedTo && <span className="text-amber-200">→ redirects to {sig.redirectedTo}</span>}</p>
      )}
      {ai.issues.length > 0 && <ul className="space-y-0.5 text-amber-200">{ai.issues.map((x, i) => <li key={i}>• {x}</li>)}</ul>}
      {ai.checkedUrl && <a href={ai.checkedUrl} target="_blank" rel="noopener noreferrer" className="text-blue-300 underline break-all">{ai.checkedUrl}</a>}
    </div>
  );
};

const OUTCOME_TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = { set: 'good', insert: 'good', update: 'warn', same: 'neutral', blocked: 'bad' };

const childCounts = (rows?: ChildRow[]) => {
  const c: Record<string, number> = {};
  for (const r of rows || []) c[r.outcome] = (c[r.outcome] || 0) + 1;
  return Object.entries(c).map(([k, n]) => `${n} ${k}`).join(' · ');
};

/** One firm in a batch: action, problems, field diff, child row counts, placements, and match review. */
export const DirBatchRow: React.FC<{ row: BatchRow; canMatch: boolean; busy: boolean; onMatch: (companyId: string) => void; onVerify: () => void }> = ({ row, canMatch, busy, onMatch, onVerify }) => {
  const p = row.plan;
  const errs = p?.errors || [], warns = p?.warnings || [];
  const needsReview = p?.action === 'review';
  const fields = (p?.fields || []).filter((f) => f.outcome !== 'same');
  const same = (p?.fields || []).length - fields.length;
  const children = ([['Offices', p?.offices], ['Credentials', p?.credentials], ['Coverage', p?.coverage]] as const).filter(([, r]) => r?.length);
  // Stays open after a match is chosen, so the re-planned diff (blocked fields, suggestions) is visible.
  const reviewed = useRef(false);
  if (needsReview) reviewed.current = true;
  const flagged = !!row.ai && row.ai.verdict !== 'verified';
  const open = needsReview || reviewed.current || flagged || errs.length > 0 || row.report.length > 0;

  return (
    <li className="rounded-xl border border-gray-800 bg-gray-900/50">
      <details open={open} className="group">
        <summary className="flex flex-wrap items-center gap-2 px-3 py-2 cursor-pointer list-none max-md:min-h-[44px]">
          <span className="text-sm font-bold text-white break-words mr-auto">{p?.name || row.companyKey} <span className="text-xs font-normal text-gray-400">{row.companyKey}</span></span>
          <ActionBadge action={p?.action} />
          {row.status !== 'planned' && row.status !== 'staged' && <StatusChip>{row.status}</StatusChip>}
          {errs.length > 0 && <StatusChip tone="bad">{errs.length} error{errs.length > 1 ? 's' : ''}</StatusChip>}
          {warns.length > 0 && <StatusChip tone="warn">{warns.length} warning{warns.length > 1 ? 's' : ''}</StatusChip>}
          {row.ai && <StatusChip tone={AI_LABEL[row.ai.verdict]?.[1] || 'neutral'}>{AI_LABEL[row.ai.verdict]?.[0] || row.ai.verdict}</StatusChip>}
        </summary>
        <div className="px-3 pb-3 space-y-3 text-xs text-gray-300">
          {p && (p.companyId || p.matchedBy || p.claimed) && (
            <p className="text-gray-400">
              {p.companyId && <>Firm <span className="text-gray-200 break-all">{p.companyId}</span></>}
              {p.matchedBy && <> · matched by {p.matchedBy}</>}
              {p.claimed && <> · <span className="text-emerald-300">claimed</span></>}
            </p>
          )}
          {row.ai ? <AiBlock ai={row.ai} busy={busy} onVerify={onVerify} /> : <button disabled={busy} onClick={onVerify} className={`${btnSmall} bg-gray-700 text-white`}>AI check this listing</button>}
          {errs.length > 0 && <ul className="space-y-0.5 text-red-300">{errs.map((e, i) => <li key={i}>• {e}</li>)}</ul>}
          {warns.length > 0 && <ul className="space-y-0.5 text-amber-200">{warns.map((w, i) => <li key={i}>• {w}</li>)}</ul>}
          {p?.legacyQa && <div className="rounded-lg border border-amber-500/30 bg-gray-950/40 p-2 space-y-1">
            <p className="font-semibold">{p.legacyQa.status === 'hold' ? 'Legacy QA hold — excluded from import' : 'Legacy candidate — not verified'}</p>
            <p>Public source references: {p.legacyQa.publicSourceCount} · website evidence: {p.legacyQa.websiteEvidence ? 'attached' : 'not attached'}</p>
            {p.legacyQa.peerCount > 0 && <>
              <p>Possible duplicate keys ({p.legacyQa.peerCount}):</p>
              <ul className="break-all text-amber-200">{p.legacyQa.peers.map((peer) => <li key={peer.batchId + peer.companyKey}>{peer.batchId} / {peer.companyKey}: {peer.reasons.join(', ')}</li>)}</ul>
            </>}
            <p className="text-gray-400">Evidence references are not verification of company, license or ownership.</p>
          </div>}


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
