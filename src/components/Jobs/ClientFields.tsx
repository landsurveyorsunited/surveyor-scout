import React, { useMemo } from 'react';
import { Building2, CheckCircle2, HelpCircle, PlusCircle, EyeOff } from 'lucide-react';
import { Company } from '../../types.ts';
import { US_STATES } from '../../utils/usStates.ts';
import type { DirectoryPlacement } from './JobImportPanel.tsx';

export interface ClientInfo {
  confidential: boolean;
  name: string;
  city: string;
  state: string;
  website: string;
  /** A directory firm the recruiter confirmed is the client. */
  companyId: string;
  placement: DirectoryPlacement | null;
}
export const emptyClient: ClientInfo = { confidential: false, name: '', city: '', state: '', website: '', companyId: '', placement: null };

const norm = (s: string) => s.toLowerCase().replace(/&/g, ' and ').replace(/[.,'’"()]/g, ' ')
  .replace(/\b(inc|llc|pllc|pc|co|corp|corporation|company|ltd|lp|llp|and|the|associates|group)\b/g, ' ').replace(/\s+/g, ' ').trim();

const field = 'w-full mt-1 min-h-[44px] bg-gray-900 p-2.5 rounded-xl border border-white/15 text-sm text-white focus:border-brand-accent focus:outline-none';
const label = 'text-xs font-bold text-gray-300 uppercase tracking-wider';

/** The hiring company behind a recruiter's listing, and where it lands in the directory. */
export const ClientFields: React.FC<{ value: ClientInfo; onChange: (v: ClientInfo) => void; companies: Company[] }> = ({ value, onChange, companies }) => {
  const set = (patch: Partial<ClientInfo>) => onChange({ ...value, ...patch });
  // Typing a different name forgets an earlier match.
  const setIdentity = (patch: Partial<ClientInfo>) => onChange({ ...value, ...patch, companyId: '', placement: null });

  const localMatch = useMemo(() => {
    const n = norm(value.name);
    if (n.length < 3) return null;
    return companies.find((c) => !c.hiddenFromDirectory && norm(c.name) === n && (!value.state || !c.address?.state || c.address.state.toUpperCase() === value.state)) || null;
  }, [companies, value.name, value.state]);

  const p = value.placement;
  let hint: React.ReactNode = null;
  if (value.companyId || p?.status === 'existing') {
    const name = p?.firm?.name || companies.find((c) => c.id === value.companyId)?.name || value.name;
    hint = <span className="text-emerald-300 flex gap-1.5"><CheckCircle2 className="w-4 h-4 shrink-0" />Links to {name} in the directory.</span>;
  } else if (p?.status === 'possible' && p.firm) {
    hint = (
      <span className="text-amber-200 flex flex-wrap items-center gap-2">
        <HelpCircle className="w-4 h-4 shrink-0" />
        Is this {p.firm.name}{p.firm.city ? ` (${p.firm.city}, ${p.firm.state})` : ''} from the directory?
        <button type="button" onClick={() => set({ companyId: p.firm!.id, name: p.firm!.name })} className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-bold">Yes, same company</button>
        <button type="button" onClick={() => set({ placement: { status: 'new' } })} className="px-2 py-1 rounded-md text-gray-300 hover:text-white">No</button>
      </span>
    );
  } else if (localMatch) {
    hint = <span className="text-emerald-300 flex gap-1.5"><CheckCircle2 className="w-4 h-4 shrink-0" />Matches {localMatch.name} in the directory; the job will link to it.</span>;
  } else if (value.name.trim().length >= 2 && value.state) {
    hint = <span className="text-sky-200 flex gap-1.5"><PlusCircle className="w-4 h-4 shrink-0" />{value.name.trim()} will be added to the directory as an unclaimed listing the firm can claim.</span>;
  } else if (value.name.trim().length >= 2) {
    hint = <span className="text-gray-400 flex gap-1.5"><Building2 className="w-4 h-4 shrink-0" />Add the client's state to list them in the directory too.</span>;
  }

  return (
    <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-black text-white uppercase tracking-wider">Hiring company</p>
        <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
          <input type="checkbox" checked={value.confidential} onChange={(e) => set({ confidential: e.target.checked })} />
          <EyeOff className="w-3.5 h-3.5" /> Confidential client
        </label>
      </div>
      {value.confidential ? (
        <p className="text-xs text-gray-400">Shown as “Confidential client”, listed by your agency. Nothing is added to the directory.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <div className="sm:col-span-3">
              <label className={label} htmlFor="client-name">Company name *</label>
              <input id="client-name" required value={value.name} onChange={(e) => setIdentity({ name: e.target.value })} placeholder="e.g. Summit Geomatics" className={field} />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor="client-city">City</label>
              <input id="client-city" value={value.city} onChange={(e) => set({ city: e.target.value })} placeholder="Boise" className={field} />
            </div>
            <div>
              <label className={label} htmlFor="client-state">State</label>
              <select id="client-state" value={value.state} onChange={(e) => setIdentity({ state: e.target.value })} className={field}>
                <option value="">—</option>
                {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.abbr}</option>)}
              </select>
            </div>
            <div className="sm:col-span-6">
              <label className={label} htmlFor="client-website">Company website</label>
              <input id="client-website" type="url" value={value.website} onChange={(e) => set({ website: e.target.value })} placeholder="https://summitgeo.com" className={field} />
            </div>
          </div>
          {hint && <p className="text-xs">{hint}</p>}
        </>
      )}
    </div>
  );
};
