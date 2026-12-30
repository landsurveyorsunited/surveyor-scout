import React, { useState } from 'react';
import { Notice, StatusChip, fmtDate } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { btnSecondary, btnSmall, inputCls, errText } from './dirUi.tsx';
import { dirImport, type RuleAiField, type RuleAiResult, type RuleCheckStatus, type StateRule, type StatusSuggestion } from '../../services/dirImport.ts';
import { STATE_BOARDS, STATE_BOARDS_SOURCE } from '../../data/stateBoards.js';

/** AI help for one state's rule: draft from official pages, re-check a saved rule, and map new status wording. Never saves; staff check and click Save. */

export const CHECK_LABEL: Record<RuleCheckStatus, [string, 'good' | 'warn' | 'bad' | 'neutral']> = {
  ok: ['AI: ok', 'good'], changed: ['AI: changed', 'warn'], moved: ['AI: page moved', 'bad'], unreadable: ['AI: unreadable', 'neutral'],
};

export const FIELD_LABEL: Record<string, string> = {
  regulator: 'Regulator', rulesUrl: 'Official rules URL', firmLookupUrl: 'Firm lookup URL', individualLookupUrl: 'Individual license lookup URL',
  organizationFilingSource: 'Organization filing source', businessRegistryUrl: 'Business registry URL', bulkAccess: 'Bulk access', notes: 'Notes',
};

const host = (u?: string) => { try { return new URL(u || '').hostname.replace(/^www\./, ''); } catch { return u || ''; } };

/** The quote and page behind an AI-filled field, shown under that field. */
export const AiSource: React.FC<{ src: RuleAiField }> = ({ src }) => (
  <span className="block text-xs text-sky-200 mt-1 break-words">
    <span className="font-bold">AI</span>{src.quote ? <> · “{src.quote}”</> : ' · link found on the board’s pages'}
    {src.url && src.url !== 'pasted' && <> · <a href={src.url} target="_blank" rel="noopener noreferrer" className="underline">{host(src.url)}</a></>}
    {src.url === 'pasted' && ' · pasted text'}
  </span>
);

const ResultBlock: React.FC<{
  res: RuleAiResult; form: StateRule; onUse: (field: string, f: RuleAiField) => void; onUseStatus: (raw: string, mapped: string) => void; mapped: Set<string>;
}> = ({ res, form, onUse, onUseStatus, mapped }) => {
  const fields = Object.entries(res.fields || {}).filter(([k, f]) => String((form as any)[k] || '') !== f.value);
  const statuses = (res.statusMap || []).filter((s) => !mapped.has(s.raw));
  const rejected = res.rejected || [];
  return (
    <div className="space-y-2 text-xs text-gray-300">
      {res.status && (
        <p className="flex flex-wrap items-center gap-2">
          <StatusChip tone={CHECK_LABEL[res.status][1]}>{CHECK_LABEL[res.status][0]}</StatusChip>
          {res.summary && <span className="text-gray-200">{res.summary}</span>}
          {res.checkedAt && <span className="text-gray-400">{fmtDate(res.checkedAt)}</span>}
        </p>
      )}
      {(res.changedPages || []).length > 0 && <p className="text-amber-200">Changed since the last check: {res.changedPages!.map(host).join(', ')}</p>}
      <ul className="space-y-0.5">
        {(res.pages || []).map((p) => (
          <li key={p.url} className={p.error || p.moved ? 'text-amber-200' : 'text-gray-400'}>
            {p.error ? '✗' : '✓'} <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline break-all">{p.url}</a>
            {p.error && ` · ${p.error}`}{p.moved && p.finalUrl && ` · now redirects to ${host(p.finalUrl)}`}
          </li>
        ))}
      </ul>
      {res.error && <Notice tone="warn">{res.error}</Notice>}
      {fields.length > 0 && (
        <div className="space-y-2">
          <p className="font-semibold text-gray-200">Suggested by AI</p>
          {fields.map(([k, f]) => (
            <div key={k} className="rounded-lg border border-gray-800 bg-gray-950/40 p-2 space-y-1">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-gray-200">{FIELD_LABEL[k] || k}</span>
                <button type="button" onClick={() => onUse(k, f)} className={`${btnSmall} bg-blue-600 text-white ml-auto`}>Use</button>
              </p>
              {(form as any)[k] && <p className="text-gray-400 line-through break-words">{String((form as any)[k])}</p>}
              <p className="text-white break-words">{f.value}</p>
              {f.why && <p className="text-gray-400">{f.why}</p>}
              <AiSource src={f} />
            </div>
          ))}
        </div>
      )}
      {statuses.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold text-gray-200">Status wording on the pages</p>
          {statuses.map((s) => (
            <p key={s.raw} className="flex flex-wrap items-center gap-2">
              <span className="text-white">“{s.raw}”</span> → <span>{s.mapped}</span>
              <button type="button" onClick={() => onUseStatus(s.raw, s.mapped)} className={`${btnSmall} bg-blue-600 text-white`}>Use</button>
            </p>
          ))}
        </div>
      )}
      {rejected.length > 0 && (
        <details>
          <summary className="cursor-pointer text-gray-400">AI couldn’t confirm {rejected.length} suggestion{rejected.length > 1 ? 's' : ''} (left out)</summary>
          <ul className="mt-1 space-y-0.5">{rejected.map((r, i) => <li key={i}>• {FIELD_LABEL[r.field] || r.field}: <span className="text-gray-200 break-words">{r.value}</span> — {r.reason}</li>)}</ul>
        </details>
      )}
      {!res.error && !fields.length && !statuses.length && !res.status && <p className="text-gray-400">No new suggestions from these pages.</p>}
    </div>
  );
};

/** Inside the rule form. `blank` = the state has no saved rule yet, so a draft fills the form directly. */
export const RuleAiPanel: React.FC<{
  saved: StateRule; form: StateRule; mapped: Set<string>; lastCheck?: RuleAiResult | null;
  onUse: (field: string, f: RuleAiField) => void; onUseStatus: (raw: string, mapped: string) => void; onDraft: (res: RuleAiResult) => void; onChecked: (res: RuleAiResult) => void;
}> = ({ saved, form, mapped, lastCheck, onUse, onUseStatus, onDraft, onChecked }) => {
  const board = (STATE_BOARDS as Record<string, { board: string; url: string }>)[saved.state];
  const [urls, setUrls] = useState(() => [...new Set([form.rulesUrl, form.individualLookupUrl, form.firmLookupUrl, board?.url].filter(Boolean) as string[])].join('\n'));
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const [res, setRes] = useState<RuleAiResult | null>(lastCheck || null);
  const [statusRes, setStatusRes] = useState<StatusSuggestion[] | null>(null);

  const go = async (mode: 'draft' | 'check') => {
    setBusy(mode === 'draft' ? 'Reading the board’s pages and drafting…' : 'Reading the saved pages and re-checking…'); setErr('');
    try {
      const list = urls.split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)).slice(0, 4);
      const r = await dirImport.ruleAi(saved.state, { mode, urls: list, pasted: pasted.trim() || undefined });
      setRes(r);
      if (mode === 'draft') onDraft(r); else onChecked(r);
    } catch (e) { setErr(errText(e)); }
    finally { setBusy(''); }
  };
  const suggestStatuses = async () => {
    setBusy('Looking for status wording that isn’t mapped yet…'); setErr('');
    try { setStatusRes((await dirImport.ruleStatusAi(saved.state, [])).suggestions); } catch (e) { setErr(errText(e)); }
    finally { setBusy(''); }
  };

  return (
    <section className="space-y-3 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3" aria-label="AI help">
      <div className="flex flex-wrap items-center gap-2">
        <h5 className="text-sm font-bold text-white mr-auto">AI help</h5>
        <button type="button" disabled={!!busy} onClick={() => go('draft')} className={`${btnSmall} bg-blue-600 text-white`}>Draft with AI</button>
        {saved.ruleVersion && <button type="button" disabled={!!busy} onClick={() => go('check')} className={`${btnSmall} bg-gray-700 text-white`}>Re-check with AI</button>}
        <button type="button" disabled={!!busy} onClick={suggestStatuses} className={`${btnSmall} bg-gray-700 text-white`}>Map new status wording</button>
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-gray-300 mb-1">Pages to read (one link per line, up to 4)</span>
        <textarea rows={3} className={`${inputCls} font-mono text-xs`} value={urls} onChange={(e) => setUrls(e.target.value)} spellCheck={false} />
        {board && <span className="block text-xs text-gray-400 mt-1">Board from the <a href={STATE_BOARDS_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">NCEES board directory</a>: {board.board}</span>}
      </label>
      <details>
        <summary className="cursor-pointer text-xs text-gray-300">Paste page text (for sites that block reading)</summary>
        <textarea rows={5} className={`${inputCls} text-xs mt-1`} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Copy the text of the board’s rules or lookup page from your browser and paste it here." />
      </details>
      {busy && <p className="text-sm text-brand-accent" role="status">{busy}</p>}
      {err && <Notice tone="error">{err}</Notice>}
      {res && <ResultBlock res={res} form={form} onUse={onUse} onUseStatus={onUseStatus} mapped={mapped} />}
      {statusRes && (
        <div className="space-y-1 text-xs text-gray-300">
          <p className="font-semibold text-gray-200">Unmapped wording on imported credentials</p>
          {!statusRes.filter((s) => !mapped.has(s.raw)).length && <p className="text-gray-400">Every wording seen on {saved.state} credentials is already mapped.</p>}
          {statusRes.filter((s) => !mapped.has(s.raw)).map((s) => (
            <p key={s.raw} className="flex flex-wrap items-center gap-2">
              <span className="text-white">“{s.raw}”</span> → <span>{s.mapped}</span>
              <button type="button" onClick={() => onUseStatus(s.raw, s.mapped)} className={`${btnSmall} bg-blue-600 text-white`}>Use</button>
              {s.why && <span className="basis-full text-gray-400">{s.why}</span>}
            </p>
          ))}
        </div>
      )}
      <p className="text-xs text-gray-400">AI suggestions are checked against the pages read: each needs an exact quote or a link found there. Nothing is saved until you click Save rule.</p>
    </section>
  );
};

/** Grid button: re-check every saved rule that is due (never checked, or older than its recheck days). */
export const RecheckDue: React.FC<{ rules: StateRule[]; checks: Record<string, RuleAiResult>; onChecked: (state: string, r: RuleAiResult) => void }> = ({ rules, checks, onChecked }) => {
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const due = rules.filter((r) => {
    if (!r.ruleVersion) return false;
    const at = checks[r.state]?.checkedAt;
    return !at || Date.now() - Date.parse(at) > (Number(r.recheckDays) || 90) * 864e5;
  });
  const run = async () => {
    setErr('');
    for (let i = 0; i < due.length; i++) {
      setBusy(`Re-checking ${due[i].state} (${i + 1} of ${due.length})…`);
      try { onChecked(due[i].state, await dirImport.ruleAi(due[i].state, { mode: 'check' })); }
      catch (e) { setErr(`${due[i].state}: ${errText(e)}`); break; }
    }
    setBusy('');
  };
  if (!due.length && !busy) return null;
  return (
    <div className={`flex flex-wrap items-center gap-2 ${cardActions}`}>
      <button type="button" disabled={!!busy} onClick={run} className={btnSecondary}>Re-check {due.length} due rule{due.length === 1 ? '' : 's'} with AI</button>
      {busy && <span className="text-sm text-brand-accent" role="status">{busy}</span>}
      {err && <Notice tone="error">{err}</Notice>}
    </div>
  );
};
