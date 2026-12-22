import React, { useState } from 'react';
import { orgService, type Workspace } from '../../services/orgService.ts';
import { RELOCATION_LABELS, relocationOffered, type Relocation } from '../../services/jobsV2.ts';
import { Field, btnPrimary, inputCls } from './ui.tsx';

/** The firm's relocation policy. It prefills each new job post; every job can still change it. */
export const RelocationDefault: React.FC<{ ws: Workspace }> = ({ ws }) => {
  const start: Relocation = ws.organization.hiringDefaults?.relocation || { level: 'unknown' };
  const [level, setLevel] = useState(start.level);
  const [amount, setAmount] = useState(start.amount ? String(start.amount) : '');
  const [note, setNote] = useState(start.note || '');
  const [state, setState] = useState<{ busy?: boolean; msg?: string; error?: boolean }>({});
  const offered = relocationOffered({ level });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ busy: true });
    try {
      await orgService.setHiringDefaults(ws.organization.id, {
        level, ...(offered && amount ? { amount: Number(amount) } : {}), ...(offered && note.trim() ? { note: note.trim() } : {}) });
      setState({ msg: 'Saved. New job posts will start with this.' });
    } catch (err: any) { setState({ msg: err.message || 'Could not save.', error: true }); }
  };

  return (
    <form onSubmit={save} className="rounded-xl border border-gray-700 p-4 space-y-3" aria-labelledby="hub-relocation">
      <h3 id="hub-relocation" className="text-sm font-bold text-white">Do you pay relocation?</h3>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Relocation"><select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="unknown">Decide per job</option>
          {Object.entries(RELOCATION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select></Field>
        {offered && <>
          <Field label="Up to ($, optional)"><input className={inputCls} type="number" min={1} max={250000} step={100} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
          <Field label="Details (optional)"><input className={inputCls} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Moving truck and first month's rent" /></Field>
        </>}
      </div>
      <div className="flex items-center gap-3">
        <button className={btnPrimary} disabled={state.busy}>{state.busy ? 'Saving…' : 'Save'}</button>
        {state.msg && <p role="status" className={`text-sm ${state.error ? 'text-red-400' : 'text-emerald-300'}`}>{state.msg}</p>}
      </div>
    </form>
  );
};
