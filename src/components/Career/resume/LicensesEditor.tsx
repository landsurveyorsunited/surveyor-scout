import React from 'react';
import { ResumeLicense, newId } from '../../../utils/resume.ts';
import { US_STATES } from '../../../utils/usStates.ts';
import { LICENSE_TYPES } from '../../../utils/surveyingTerms.ts';
import { inputCls } from '../Page.tsx';
import { PlusIcon, TrashIcon } from '../../icons.tsx';

/** Licenses as entries (type, state, number, expiry) so the PDH tracker and verification can use them. */
export const LicensesEditor: React.FC<{ licenses: ResumeLicense[]; verified?: (l: ResumeLicense) => boolean; audience?: React.ReactNode; onChange: (l: ResumeLicense[]) => void }> = ({ licenses, verified, audience, onChange }) => {
  const set = (id: string, patch: Partial<ResumeLicense>) => onChange(licenses.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-semibold text-gray-400 flex items-center gap-2">Licenses {audience}</span>
        <button type="button" className="text-xs font-bold text-brand-accent flex items-center gap-1"
          onClick={() => onChange([...licenses, { id: newId(), type: 'PLS', state: '', number: '', expiry: '' }])}>
          <PlusIcon className="w-4 h-4" /> Add
        </button>
      </div>
      {licenses.length === 0 && <p className="text-sm text-gray-400">No licenses added.</p>}
      <div className="space-y-2">
        {licenses.map((l) => (
          <div key={l.id} className="grid grid-cols-2 sm:grid-cols-[6rem_6rem_1fr_9.5rem_auto] gap-2 items-center">
            <input className={inputCls} list="license-types" aria-label="License type" value={l.type} onChange={(e) => set(l.id, { type: e.target.value.slice(0, 20) })} />
            <select className={inputCls} aria-label="State" value={l.state} onChange={(e) => set(l.id, { state: e.target.value })}>
              <option value="">State</option>
              {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.abbr}</option>)}
            </select>
            <input className={inputCls} aria-label="License number" placeholder="Number" value={l.number} onChange={(e) => set(l.id, { number: e.target.value.slice(0, 40) })} />
            <input className={inputCls} type="date" aria-label="Expires" title="Expires" value={l.expiry} onChange={(e) => set(l.id, { expiry: e.target.value })} />
            <div className="flex items-center gap-2 justify-end">
              {verified?.(l) && <span className="text-xs font-bold text-emerald-400 whitespace-nowrap">✓ Verified</span>}
              <button type="button" aria-label="Remove license" className="text-gray-400 hover:text-red-300 p-1" onClick={() => onChange(licenses.filter((x) => x.id !== l.id))}>
                <TrashIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <datalist id="license-types">{LICENSE_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
};
