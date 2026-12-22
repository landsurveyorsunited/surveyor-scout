import React, { useState } from 'react';
import { ResumeJob } from '../../../utils/resume.ts';
import { resumeAi } from '../../../services/resumeAi.ts';
import { inputCls, btnPrimary } from '../Page.tsx';
import { SparkleIcon } from '../../icons.tsx';

/** Shorthand notes → 3–4 bullets built only from those notes. Each one can be edited and picked. */
export const BulletHelper: React.FC<{ job: ResumeJob; onAdd: (lines: string[]) => void }> = ({ job, onAdd }) => {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<{ text: string; on: boolean }[]>([]);

  const run = async () => {
    setBusy(true); setError('');
    try {
      const bullets = await resumeAi.bullets(notes, job.title, job.company);
      if (!bullets.length) setError('No bullets came back. Add a little more detail and try again.');
      setDrafts(bullets.map((text) => ({ text, on: true })));
    } catch (e: any) {
      setError(e?.message || 'Could not write bullets.');
    } finally {
      setBusy(false);
    }
  };

  const add = () => {
    onAdd(drafts.filter((d) => d.on && d.text.trim()).map((d) => d.text.trim()));
    setDrafts([]); setNotes(''); setOpen(false);
  };

  if (!open) {
    return (
      <button type="button" className="text-xs font-bold text-brand-accent flex items-center gap-1" onClick={() => setOpen(true)}>
        <SparkleIcon className="w-3.5 h-3.5" /> Write bullets from notes
      </button>
    );
  }
  return (
    <div className="bg-gray-900/70 border border-gray-800 rounded-lg p-2.5 space-y-2">
      <textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} autoFocus
        placeholder="ran 2-man crew, ALTA + topo, R12i, TBC" />
      <div className="flex items-center gap-3">
        <button type="button" className={`${btnPrimary} py-1.5`} disabled={busy || !notes.trim()} onClick={run}>{busy ? 'Writing…' : drafts.length ? 'Try again' : 'Write bullets'}</button>
        <button type="button" className="text-xs text-gray-400 hover:text-white" onClick={() => { setOpen(false); setDrafts([]); }}>Cancel</button>
      </div>
      {error && <p className="text-xs text-red-400">{error}</p>}
      {drafts.length > 0 && (
        <div className="space-y-1.5">
          {drafts.map((d, i) => (
            <div key={i} className="flex gap-2 items-start">
              <input type="checkbox" className="mt-2.5 accent-orange-500" aria-label="Use this bullet" checked={d.on}
                onChange={() => setDrafts(drafts.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} />
              <textarea className={`${inputCls} py-1.5`} rows={2} value={d.text} onChange={(e) => setDrafts(drafts.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            </div>
          ))}
          <button type="button" className={`${btnPrimary} py-1.5`} disabled={!drafts.some((d) => d.on)} onClick={add}>Add selected</button>
        </div>
      )}
    </div>
  );
};
