import React, { useCallback, useEffect, useState } from 'react';
import { Notice, LoadingBlock, fmtDate } from '../Org/ui.tsx';
import { cardActions } from './ResponsiveTable.tsx';
import { DirStateTable } from './DirStateTable.tsx';
import { DirBatchRow } from './DirBatchRow.tsx';
import { BatchStatusChip, LoadError, PillTabs, btnPrimary, btnSecondary, btnDanger, errText } from './dirUi.tsx';
import { dirImport, type Batch } from '../../services/dirImport.ts';

type Filter = 'all' | 'create' | 'update' | 'review' | 'rejected' | 'problems' | 'flagged' | 'legacy-held';
const FLAGGED = new Set(['check', 'mismatch', 'closed', 'unreachable']);
const PAGE = 100;
const STEP_LABEL = { plan: 'Planning', commit: 'Committing', undo: 'Undoing' } as const;

/** One staged batch: summary, per-state counts, the firms, and the plan → approve → commit → undo flow. */
export const DirBatchDetail: React.FC<{ id: string; confirmAction: (c: any) => void; onClose: () => void; onChanged: (dataChanged?: boolean) => void }> = ({ id, confirmAction, onClose, onChanged }) => {
  const [batch, setBatch] = useState<Batch | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warn'; text: string } | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [limit, setLimit] = useState(PAGE);
  const [undoReport, setUndoReport] = useState(false);

  const load = useCallback(async () => {
    setLoadErr('');
    try { setBatch((await dirImport.batch(id)).batch); } catch (e) { setLoadErr(errText(e)); }
  }, [id]);
  useEffect(() => { setBatch(null); setMsg(null); setUndoReport(false); load(); }, [load]);

  /** Calls step until the server says done; each call handles one chunk. */
  const loop = async (action: 'plan' | 'commit' | 'undo', restart = false) => {
    setBusy(true); setMsg(null); setProgress(`${STEP_LABEL[action]}…`);
    try {
      let first = true;
      for (let guard = 0; guard < 10000; guard++) {
        const r = await dirImport.step(id, action, restart && first);
        first = false;
        if (r.stopped) {
          setMsg({ tone: 'error', text: r.error || 'Commit stopped.' });
          if (r.batch) setBatch(r.batch); else await load();
          break;
        }
        if (r.done) {
          if (r.batch) setBatch(r.batch); else await load();
          const reported = !!r.batch?.rows.some((x) => x.report.length);
          setMsg({ tone: 'success', text: action === 'plan' ? 'Plan ready. Check the firms, then approve.' : action === 'commit' ? 'Committed to the directory.' : reported ? 'Undone. Each firm\'s report is below.' : 'Undone.' });
          if (action === 'undo') setUndoReport(true);
          break;
        }
        setProgress(`${STEP_LABEL[action]}… ${r.remaining.toLocaleString()} left`);
      }
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
      await load();
    } finally {
      setBusy(false); setProgress('');
      onChanged(action !== 'plan');
    }
  };

  const approve = async () => {
    setBusy(true); setMsg(null);
    try { setBatch((await dirImport.approve(id)).batch); setMsg({ tone: 'success', text: 'Approved. Commit when ready.' }); onChanged(false); }
    catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
    finally { setBusy(false); }
  };

  const match = async (key: string, companyId: string) => {
    setBusy(true); setMsg(null);
    try { setBatch((await dirImport.match(id, key, companyId)).batch); onChanged(false); }
    catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
    finally { setBusy(false); }
  };

  /** AI listing check: advisory notes per firm, a few firms per call until done. Never changes the plan. */
  const verifyAll = async (restart = false) => {
    setBusy(true); setMsg(null); setProgress('AI checking listings…');
    try {
      let first = true;
      for (let guard = 0; guard < 10000; guard++) {
        const r = await dirImport.verify(id, restart && first);
        first = false;
        if (r.done) {
          const b = r.batch || (await dirImport.batch(id)).batch;
          setBatch(b);
          const n = b.rows.filter((x) => x.ai && FLAGGED.has(x.ai.verdict)).length;
          setMsg({ tone: n ? 'warn' : 'success', text: n ? `AI check done. ${n} listing${n > 1 ? 's' : ''} flagged for a closer look.` : 'AI check done. Nothing flagged.' });
          if (n) setFilter('flagged');
          break;
        }
        setProgress(`AI checking listings… ${r.remaining.toLocaleString()} left`);
      }
    } catch (e) { setMsg({ tone: 'error', text: errText(e) }); await load(); }
    finally { setBusy(false); setProgress(''); }
  };

  const verifyOne = async (key: string) => {
    setBusy(true); setMsg(null); setProgress('AI checking listing…');
    try {
      const { ai } = await dirImport.verifyOne(id, key);
      setBatch((b) => b && { ...b, rows: b.rows.map((x) => x.companyKey === key ? { ...x, ai } : x) });
    } catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
    finally { setBusy(false); setProgress(''); }
  };

  const undo = () => confirmAction({
    title: 'Undo this batch?',
    message: 'Restores what each firm had before this batch. Anything changed since the import is kept and noted in the firm\'s report.',
    isDestructive: true,
    confirmLabel: 'Undo batch',
    onConfirm: () => { void loop('undo'); },
  });

  if (loadErr && !batch) return <LoadError what="the batch" error={loadErr} onRetry={load} />;
  if (!batch) return <LoadingBlock label="Loading batch" />;

  const s = batch.summary;
  const planned = batch.rows.filter((r) => r.plan).length;
  const canMatch = batch.status === 'staged' || batch.status === 'planned';
  const legacy = /^lsu-directory-[0-9]{8}(?:\.p[0-9]+of[0-9]+)?$/.test(batch.id);
  const legacyHeld = batch.rows.filter((r) => r.plan?.legacyQa?.status === 'hold').length;
  const legacyNotChecked = batch.rows.filter((r) => !r.plan?.legacyQa).length;
  // Export only keys, QA explanations, and source evidence counts: not the workbook, contacts or source contents.
  const downloadQa = () => {
    const report = { batchId: batch.id, status: batch.status, reviewOnly: true,
      generatedAt: new Date().toISOString(), counts: { total: batch.rows.length, held: legacyHeld, notChecked: legacyNotChecked },
      rows: batch.rows.map((r) => ({ companyKey: r.companyKey, rowStatus: r.status, action: r.plan?.action || 'not-planned',
        quality: r.plan?.legacyQa || null, matchedCompanyId: r.plan?.companyId || null })) };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = batch.id + '.qa-review.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const rows = batch.rows.filter((r) => filter === 'legacy-held' ? r.plan?.legacyQa?.status === 'hold' : filter === 'all' ? true : filter === 'problems' ? (r.plan?.errors?.length || r.report.length) : filter === 'flagged' ? (r.ai && FLAGGED.has(r.ai.verdict)) : r.plan?.action === filter);
  const aiDone = batch.rows.filter((r) => r.ai).length;
  const flagged = batch.rows.filter((r) => r.ai && FLAGGED.has(r.ai.verdict)).length;
  const problems = batch.rows.filter((r) => r.plan?.errors?.length || r.report.length).length;
  const reportRows = batch.rows.filter((r) => r.report.length);

  return (
    <section className="space-y-4" aria-label={`Batch ${batch.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-base font-bold text-white break-all mr-auto">{batch.id} <BatchStatusChip status={batch.status} /></h4>
        <button onClick={onClose} className={btnSecondary}>Close</button>
      </div>
      <p className="text-xs text-gray-400">
        Staged {fmtDate(batch.createdAt)}{batch.username ? ` by ${batch.username}` : ''}
        {batch.committedAt && ` · committed ${fmtDate(batch.committedAt)}`}{batch.undoneAt && ` · undone ${fmtDate(batch.undoneAt)}`}
        {' · '}{legacy ? 'Legacy QA: new firms remain hidden even when committed' : batch.counts?.listPublic ? 'Firms listed publicly as unclaimed' : 'Firms hidden unless shortlisted'}
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
        {([['Firms', s.uniqueCompanies], ['New', s.create], ['Updates', s.update], ['Need review', s.review], ['Rejected', s.rejected]] as const).map(([l, n]) => (
          <div key={l} className={`rounded-lg border p-2 ${l === 'Need review' && n ? 'border-amber-500/40 bg-amber-500/5' : 'border-gray-800 bg-gray-900/60'}`}>
            <p className="text-lg font-black text-white tabular-nums">{(n || 0).toLocaleString()}</p>
            <p className="text-xs text-gray-400">{l}</p>
          </div>
        ))}
      </div>
      {batch.status === 'staged' && planned < batch.rows.length && <p className="text-xs text-gray-400">{planned.toLocaleString()} of {batch.rows.length.toLocaleString()} firms planned.</p>}

      {legacy && <div className="rounded-lg border border-amber-500/30 bg-gray-900/60 p-3 space-y-2 text-sm text-gray-200">
        <p className="font-bold text-white">Legacy directory migration QA — review only</p>
        <p>Use the existing staged batch, not a new upload. {legacyHeld} held · {legacyNotChecked} not yet checked · {batch.rows.length - legacyHeld - legacyNotChecked} candidate records.</p>
        <p className="text-xs text-gray-400">Candidate does not mean verified. Inspect source evidence, reconcile possible duplicate identity keys, and check licensing separately. Held records stay in this batch and are skipped if you explicitly commit. New legacy firms remain hidden; no ownership, credentials, redirects, or publication are inferred from the import.</p>
        <button onClick={downloadQa} className={btnSecondary}>Download QA review manifest (JSON)</button>
      </div>}
      {progress && <p className="text-sm text-brand-accent" role="status">{progress}</p>}
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      <div className={`flex flex-wrap items-center gap-2 ${cardActions}`}>
        {batch.status === 'staged' && <button disabled={busy} onClick={() => loop('plan')} className={btnPrimary}>{planned ? 'Continue planning' : 'Plan'}</button>}
        {batch.status === 'planned' && <button disabled={busy} onClick={() => loop('plan', true)} className={btnSecondary}>Plan again</button>}
        {batch.status === 'planned' && <button disabled={busy || s.review > 0 || (legacy && legacyNotChecked > 0)} onClick={approve} className={btnPrimary}>Approve</button>}
        {(batch.status === 'approved' || batch.status === 'committing') && <button disabled={busy} onClick={() => legacy ? confirmAction({title:'Commit reviewed legacy candidates?',message:'New candidates will remain hidden. QA-held rows will be skipped. This changes the directory data and is not a redirect or publication.',confirmLabel:'Commit reviewed candidates',onConfirm:()=>{void loop('commit');}}) : loop('commit')} className={btnPrimary}>{batch.status === 'committing' ? 'Continue commit' : 'Commit'}</button>}
        <button disabled={busy} onClick={() => verifyAll(aiDone === batch.rows.length)} className={btnSecondary}>{aiDone === 0 ? 'AI check listings' : aiDone < batch.rows.length ? `Continue AI check (${aiDone}/${batch.rows.length})` : 'AI check again'}</button>
        {(batch.status === 'committed' || batch.status === 'undoing') && <button disabled={busy} onClick={batch.status === 'undoing' ? () => loop('undo') : undo} className={btnDanger}>{batch.status === 'undoing' ? 'Continue undo' : 'Undo'}</button>}
      </div>
      {batch.status === 'planned' && s.review > 0 && <p className="text-xs text-amber-300">Resolve the {s.review} firm{s.review > 1 ? 's that need' : ' that needs'} review before approving.</p>}

      {(batch.warnings || []).length > 0 && (
        <details className="text-xs text-amber-200">
          <summary className="cursor-pointer max-md:min-h-[44px] max-md:flex max-md:items-center">{batch.warnings.length} batch warning{batch.warnings.length > 1 ? 's' : ''}</summary>
          <ul className="mt-1 space-y-0.5">{batch.warnings.map((w, i) => <li key={i}>{w.companyKey && <span className="text-gray-400">{w.companyKey} </span>}{w.path && <code className="text-gray-400">{w.path} </code>}{w.message}</li>)}</ul>
        </details>
      )}

      {undoReport && reportRows.length > 0 && (
        <div className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 text-xs text-gray-300 space-y-2">
          <p className="font-bold text-white">Undo report</p>
          {reportRows.map((r) => (
            <div key={r.companyKey}>
              <p className="text-gray-400">{r.plan?.name || r.companyKey}</p>
              <ul className="pl-3">{r.report.map((l, i) => <li key={i}>• {l}</li>)}</ul>
            </div>
          ))}
        </div>
      )}

      <div>
        <h5 className="text-sm font-bold text-gray-200 mb-2">By state</h5>
        <DirStateTable states={batch.states} showRejected />
      </div>

      <div className="space-y-2">
        <PillTabs label="Show firms" value={filter} onChange={(f) => { setFilter(f); setLimit(PAGE); }} options={[
          ['all', `All ${batch.rows.length}`], ['create', `New ${s.create}`], ['update', `Updates ${s.update}`], ['review', `Review ${s.review}`], ['rejected', `Rejected ${s.rejected}`], ['problems', `Problems ${problems}`], ...(legacy ? [['legacy-held', `Legacy held ${legacyHeld}`] as const] : []), ...(aiDone ? [['flagged', `AI flagged ${flagged}`] as const] : []),
        ] as const} />
        {!rows.length ? <p className="text-sm text-gray-400">Nothing here.</p> : (
          <ul className="space-y-2">
            {rows.slice(0, limit).map((r) => <DirBatchRow key={r.companyKey} row={r} canMatch={canMatch} busy={busy} onMatch={(cid) => match(r.companyKey, cid)} onVerify={() => verifyOne(r.companyKey)} />)}
          </ul>
        )}
        {rows.length > limit && <button onClick={() => setLimit((l) => l + PAGE)} className={`${btnSecondary} max-md:w-full`}>Show more ({(rows.length - limit).toLocaleString()} left)</button>}
      </div>
    </section>
  );
};
