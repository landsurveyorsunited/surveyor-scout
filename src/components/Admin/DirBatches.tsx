import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, fmtDate } from '../Org/ui.tsx';
import { tap, cardActions, CardFields, CardField } from './ResponsiveTable.tsx';
import { DirStateTable } from './DirStateTable.tsx';
import { DirBatchDetail } from './DirBatchDetail.tsx';
import { BatchStatusChip, LoadError, btnPrimary, btnSecondary, inputCls, linkBtn, errText } from './dirUi.tsx';
import { dirImport, type BatchListItem, type Issue, type Validation } from '../../services/dirImport.ts';

/** Errors grouped by companyKey, each with its JSON path. */
const IssueList: React.FC<{ issues: Issue[]; tone: 'error' | 'warn' }> = ({ issues, tone }) => {
  const groups = new Map<string, Issue[]>();
  for (const i of issues) { const k = i.companyKey || 'Batch'; groups.set(k, [...(groups.get(k) || []), i]); }
  return (
    <ul className="space-y-2 max-h-80 overflow-y-auto text-xs">
      {[...groups].map(([k, list]) => (
        <li key={k}>
          <p className="font-bold text-white break-all">{k}</p>
          <ul className="pl-3 space-y-0.5">
            {list.map((i, n) => <li key={n} className={tone === 'error' ? 'text-red-300' : 'text-amber-200'}>{i.path && <code className="text-gray-400 break-all">{i.path}</code>} {i.message}</li>)}
          </ul>
        </li>
      ))}
    </ul>
  );
};

const ValidationResult: React.FC<{ v: Validation }> = ({ v }) => (
  <div className="space-y-3 rounded-lg border border-gray-800 bg-gray-900/60 p-3">
    {v.valid ? <Notice tone="success">No errors{v.counts ? ` · ${v.counts.companies.toLocaleString()} firms` : ''}.{v.parts ? ` It will be staged as ${v.parts.length} batches of up to 150 firms (${v.parts[0]} … ${v.parts[v.parts.length - 1]}); plan and commit each one.` : ''}</Notice>
      : <Notice tone="error">{v.errorCount.toLocaleString()} error{v.errorCount === 1 ? '' : 's'}{v.errors.length < v.errorCount ? ` (showing ${v.errors.length})` : ''}. Nothing can be staged until they are fixed.</Notice>}
    {v.errors.length > 0 && <IssueList issues={v.errors} tone="error" />}
    {v.warnings?.length > 0 && <div><p className="text-xs font-bold text-amber-200 mb-1">{v.warnings.length} warning{v.warnings.length > 1 ? 's' : ''}</p><IssueList issues={v.warnings} tone="warn" /></div>}
    {v.counts?.states && <DirStateTable states={v.counts.states} />}
  </div>
);

/** initialText pre-fills the paste box (a converted research workbook); the panel remounts this to apply a new one. */
export const DirBatches: React.FC<{ confirmAction: (c: any) => void; onDataChange?: () => void; initialText?: string }> = ({ confirmAction, onDataChange, initialText = '' }) => {
  const [batches, setBatches] = useState<BatchListItem[] | null>(null);
  const [listErr, setListErr] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [fileText, setFileText] = useState('');
  const [pasted, setPasted] = useState(initialText);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [listPublic, setListPublic] = useState(true);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warn'; text: string } | null>(null);

  const refresh = useCallback(async () => {
    setListErr('');
    try { setBatches((await dirImport.batches()).batches); } catch (e) { setListErr(errText(e)); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const pick = async (f?: File) => {
    if (!f) return;
    setValidation(null); setMsg(null);
    try { setFileText(await f.text()); setFileName(f.name); }
    catch { setMsg({ tone: 'error', text: 'Could not read that file.' }); }
  };
  const clearFile = () => { setFileName(''); setFileText(''); setValidation(null); };

  const parse = () => {
    const text = (fileText || pasted).trim();
    if (!text) { setMsg({ tone: 'error', text: 'Choose a file or paste JSON first.' }); return undefined; }
    try { return JSON.parse(text); }
    catch (e: any) { setMsg({ tone: 'error', text: `Not valid JSON: ${e.message}` }); return undefined; }
  };

  const check = async () => {
    setMsg(null); setValidation(null);
    const payload = parse();
    if (payload === undefined) return;
    setBusy(true);
    try { setValidation(await dirImport.validate(payload)); }
    catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
    finally { setBusy(false); }
  };

  const stage = async () => {
    setMsg(null);
    const payload = parse();
    if (payload === undefined) return;
    setBusy(true);
    try {
      const r = await dirImport.stage(payload, listPublic, (done, total) => setProgress(`Staged ${done} of ${total}…`));
      setMsg({ tone: r.reused ? 'warn' : 'success', text: r.parts
        ? (r.reused ? `This file was staged before as ${r.parts} batches. Opened the first.` : `Staged as ${r.parts} batches. Opened the first; plan and commit each one from the list below.`)
        : (r.reused ? 'This exact batch was staged before. Opened it.' : 'Batch staged. Plan it next.') });
      setValidation(null); clearFile(); setPasted('');
      setOpenId(r.batch.id);
      await refresh();
    } catch (e: any) {
      if (e?.status === 422 && e.details?.errors) setValidation({ valid: false, errors: e.details.errors, errorCount: e.details.errorCount ?? e.details.errors.length, warnings: e.details.warnings || [] });
      setMsg({ tone: 'error', text: errText(e) });
    } finally { setBusy(false); setProgress(''); }
  };

  /** The detail did something: the list status is stale and the staging message no longer applies. */
  const changed = (dataChanged = true) => { setMsg(null); refresh(); if (dataChanged) onDataChange?.(); };

  return (
    <div className="space-y-8">
      {openId ? (
        <DirBatchDetail id={openId} confirmAction={confirmAction} onClose={() => setOpenId(null)} onChanged={changed} />
      ) : (
        <section className="space-y-3" aria-label="New batch">
          <p className="text-sm text-gray-300">Upload or paste a directory import (JSON). Check it first; staging saves it without changing any firm.</p>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${btnSecondary} cursor-pointer focus-within:ring-2 focus-within:ring-brand-accent`}>
              Choose file
              <input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} disabled={busy} />
            </label>
            {fileName && <span className="text-xs text-gray-300 break-all">{fileName} ({Math.round(fileText.length / 1024).toLocaleString()} KB) <button onClick={clearFile} className={`text-gray-400 hover:text-white ${linkBtn}`}>Remove</button></span>}
          </div>
          {!fileName && (
            <textarea value={pasted} onChange={(e) => { setPasted(e.target.value); setValidation(null); }} rows={6} spellCheck={false}
              placeholder="…or paste JSON here" aria-label="Import JSON" className={`${inputCls} font-mono text-xs`} />
          )}
          <label className="flex items-start gap-2 text-sm text-white cursor-pointer">
            <input type="checkbox" checked={listPublic} onChange={(e) => setListPublic(e.target.checked)} className="mt-0.5 w-5 h-5 accent-orange-500" />
            <span>List these firms publicly as unclaimed
              <span className="block text-xs text-gray-400">Off: firms stay hidden unless they have a shortlist placement. Undo hides them again either way.</span></span>
          </label>
          <div className={`flex flex-wrap gap-2 ${cardActions}`}>
            <button onClick={check} disabled={busy || !(fileText || pasted.trim())} className={btnSecondary}>{busy ? 'Working…' : 'Check'}</button>
            <button onClick={stage} disabled={busy || !(fileText || pasted.trim()) || (validation ? !validation.valid : false)} className={btnPrimary}>{progress || (validation?.parts ? `Stage ${validation.parts.length} batches` : 'Stage batch')}</button>
          </div>
          {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
          {validation && <ValidationResult v={validation} />}
        </section>
      )}
      {openId && msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <section aria-label="Batches">
        <h4 className="text-sm font-bold text-gray-200 mb-2">Batches</h4>
        {listErr && !batches ? <LoadError what="batches" error={listErr} onRetry={refresh} />
          : !batches ? <LoadingBlock label="Loading batches" />
          : !batches.length ? <p className="text-sm text-gray-400">No batches yet.</p>
          : (
            <>
              <table className="hidden md:table w-full text-xs text-left text-gray-300">
                <thead className="text-gray-400"><tr><th className="py-1 pr-3">Batch</th><th className="pr-3">Status</th><th className="pr-3 text-right">Firms</th><th className="pr-3">By</th><th className="pr-3">Staged</th><th className="pr-3">Committed</th><th></th></tr></thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id} className={`border-t border-gray-800 ${openId === b.id ? 'bg-white/5' : ''}`}>
                      <td className="py-1.5 pr-3 text-white break-all">{b.id}</td>
                      <td className="pr-3"><BatchStatusChip status={b.status} /></td>
                      <td className="pr-3 text-right tabular-nums">{(b.counts?.companies ?? '—').toLocaleString()}</td>
                      <td className="pr-3">{b.username}</td>
                      <td className="pr-3 whitespace-nowrap">{fmtDate(b.createdAt)}</td>
                      <td className="pr-3 whitespace-nowrap">{b.undoneAt ? `undone ${fmtDate(b.undoneAt)}` : fmtDate(b.committedAt)}</td>
                      <td className="text-right"><button onClick={() => { setMsg(null); setOpenId(b.id); }} className="text-brand-accent hover:underline font-bold">Open</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="md:hidden space-y-2">
                {batches.map((b) => (
                  <li key={b.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-800 space-y-2">
                    <p className="text-sm font-bold text-white break-all">{b.id} <BatchStatusChip status={b.status} /></p>
                    <CardFields>
                      <CardField label="Firms">{b.counts?.companies ?? '—'}</CardField>
                      <CardField label="By">{b.username}</CardField>
                      <CardField label="Staged">{fmtDate(b.createdAt)}</CardField>
                      {(b.committedAt || b.undoneAt) && <CardField label={b.undoneAt ? 'Undone' : 'Committed'}>{fmtDate(b.undoneAt || b.committedAt)}</CardField>}
                    </CardFields>
                    <button onClick={() => { setMsg(null); setOpenId(b.id); }} className={`${btnSecondary} w-full ${tap}`}>Open</button>
                  </li>
                ))}
              </ul>
            </>
          )}
      </section>
    </div>
  );
};
