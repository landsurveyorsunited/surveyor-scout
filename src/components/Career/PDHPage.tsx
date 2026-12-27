import React, { useMemo, useState } from 'react';
import { User } from '../../types.ts';
import { useSyncedState } from '../../hooks/useSyncedState.ts';
import { US_STATES } from '../../utils/usStates.ts';
import { newId } from '../../utils/resume.ts';
import { useResume } from '../../hooks/useResume.ts';
import { Page, Card, SignInGate, inputCls, btnPrimary } from './Page.tsx';
import { TrashIcon, PlusIcon } from '../icons.tsx';
import { todayISO, today as localMidnight, parseLocalDate } from '../../utils/today.ts';

interface PDHEntry { id: string; date: string; title: string; provider: string; hours: number; category: string }
interface PDHLicense { id: string; state: string; type: string; cycleStart: string; renewalDate: string; requiredHours: number }
interface PDHData { entries: PDHEntry[]; licenses: PDHLicense[] }

const EMPTY: PDHData = { entries: [], licenses: [] };
const CATEGORIES = ['Technical', 'Ethics', 'Standards of practice', 'State law / rules', 'Business', 'Other'];
const today = todayISO;

interface Props { user: User | null; isLoading: boolean; onSignIn: () => void }

export const PDHPage: React.FC<Props> = ({ user, isLoading, onSignIn }) => (
  <SignInGate user={user} loading={isLoading} title="PDH tracker" reason="Sign in to log professional development hours and track each license's renewal." onSignIn={onSignIn}>
    <PDHTracker />
  </SignInGate>
);

const PDHTracker: React.FC = () => {
  const [data, setData] = useSyncedState<PDHData>('surveyorScoutPDH', EMPTY);
  const [entry, setEntry] = useState({ date: today(), title: '', provider: '', hours: '', category: CATEGORIES[0] });
  const [lic, setLic] = useState({ state: '', type: 'PLS', cycleStart: '', renewalDate: '', requiredHours: '' });
  const [addingLicense, setAddingLicense] = useState(false);
  const [resume] = useResume();
  // Résumé licenses not tracked here yet, offered as one-tap starts.
  const untracked = resume.licenses.filter((r) => r.state && r.type && !data.licenses.some((l) => l.state === r.state && l.type.toUpperCase() === r.type.toUpperCase()));

  const entries = useMemo(() => [...data.entries].sort((a, b) => b.date.localeCompare(a.date)), [data.entries]);
  const totalYear = useMemo(() => {
    const y = String(new Date().getFullYear());
    return data.entries.filter((e) => e.date.startsWith(y)).reduce((s, e) => s + e.hours, 0);
  }, [data.entries]);

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Number(entry.hours);
    if (!entry.title.trim() || !(hours > 0)) return;
    setData((d) => ({ ...d, entries: [...d.entries, { id: newId(), date: entry.date || today(), title: entry.title.trim(), provider: entry.provider.trim(), hours, category: entry.category }] }));
    setEntry({ ...entry, title: '', provider: '', hours: '' });
  };

  const addLicense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lic.state || !lic.renewalDate) return;
    setData((d) => ({ ...d, licenses: [...d.licenses, { id: newId(), state: lic.state, type: lic.type, cycleStart: lic.cycleStart, renewalDate: lic.renewalDate, requiredHours: Number(lic.requiredHours) || 0 }] }));
    setLic({ state: '', type: 'PLS', cycleStart: '', renewalDate: '', requiredHours: '' });
    setAddingLicense(false);
  };

  return (
    <Page title="PDH tracker" actions={<span className="text-sm text-gray-400"><b className="text-white tabular-nums">{totalYear}</b> hours this year</span>}>
      <div className="space-y-4">
        <Card title="Licenses" right={!addingLicense && <button className="text-xs font-bold text-brand-accent flex items-center gap-1" onClick={() => setAddingLicense(true)}><PlusIcon className="w-4 h-4" /> Add license</button>}>
          {data.licenses.length === 0 && !addingLicense && <p className="text-sm text-gray-400">Add a license to see progress toward its renewal.</p>}
          <div className="space-y-3">
            {data.licenses.map((l) => {
              const start = l.cycleStart || '0000';
              const earned = data.entries.filter((e) => e.date >= start && e.date <= l.renewalDate).reduce((s, e) => s + e.hours, 0);
              const pct = l.requiredHours ? Math.min(100, Math.round((earned / l.requiredHours) * 100)) : 100;
              const days = Math.round((parseLocalDate(l.renewalDate).getTime() - localMidnight().getTime()) / 864e5);
              const short = l.requiredHours > earned;
              return (
                <div key={l.id} className="border border-gray-800 rounded-xl p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-white">{l.type} · {l.state}</p>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-semibold ${days < 0 ? 'text-red-400' : days < 90 && short ? 'text-amber-300' : 'text-gray-400'}`}>
                        {days < 0 ? `Renewal passed ${-days} days ago` : `Renews in ${days} days`}
                      </span>
                      <button aria-label="Remove license" className="text-gray-400 hover:text-red-300" onClick={() => setData((d) => ({ ...d, licenses: d.licenses.filter((x) => x.id !== l.id) }))}><TrashIcon className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="mt-2 h-2 rounded-full bg-gray-800 overflow-hidden">
                    <div className={`h-full ${short ? 'bg-brand-accent' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1 tabular-nums">
                    {earned} {l.requiredHours ? `of ${l.requiredHours}` : ''} hours{l.cycleStart ? ` since ${l.cycleStart}` : ''}{short ? ` · ${l.requiredHours - earned} to go` : l.requiredHours ? ' · complete' : ''}
                  </p>
                </div>
              );
            })}
          </div>
          {!addingLicense && untracked.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400">From your résumé:</span>
              {untracked.map((r) => (
                <button key={r.id} type="button" className="px-2.5 py-1 rounded-full text-xs font-semibold border border-brand-accent/50 text-brand-accent hover:bg-brand-accent/10"
                  onClick={() => { setLic({ state: r.state, type: r.type, cycleStart: '', renewalDate: r.expiry, requiredHours: '' }); setAddingLicense(true); }}>
                  + {r.type} · {r.state}
                </button>
              ))}
            </div>
          )}
          {addingLicense && (
            <form onSubmit={addLicense} className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3">
              <select className={inputCls} value={lic.state} onChange={(e) => setLic({ ...lic, state: e.target.value })} required aria-label="State">
                <option value="">State</option>
                {US_STATES.map((s) => <option key={s.abbr} value={s.abbr}>{s.abbr}</option>)}
              </select>
              <select className={inputCls} value={lic.type} onChange={(e) => setLic({ ...lic, type: e.target.value })} aria-label="License type">
                {[...new Set(['PLS', 'RPLS', 'LSIT', 'PE', 'Other', lic.type])].map((t) => <option key={t}>{t}</option>)}
              </select>
              <input className={inputCls} type="number" min="0" placeholder="Hours needed" value={lic.requiredHours} onChange={(e) => setLic({ ...lic, requiredHours: e.target.value })} aria-label="Required hours" />
              <input className={inputCls} type="date" title="Cycle start" value={lic.cycleStart} onChange={(e) => setLic({ ...lic, cycleStart: e.target.value })} aria-label="Cycle start" />
              <input className={inputCls} type="date" title="Renewal date" value={lic.renewalDate} onChange={(e) => setLic({ ...lic, renewalDate: e.target.value })} required aria-label="Renewal date" />
              <div className="col-span-2 sm:col-span-5 flex gap-2">
                <button className={btnPrimary}>Save license</button>
                <button type="button" className="text-sm text-gray-400" onClick={() => setAddingLicense(false)}>Cancel</button>
              </div>
            </form>
          )}
        </Card>

        <Card title="Log hours">
          <form onSubmit={addEntry} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input className={`${inputCls} col-span-2 sm:col-span-2`} placeholder="Course or seminar" value={entry.title} onChange={(e) => setEntry({ ...entry, title: e.target.value })} required />
            <input className={`${inputCls} col-span-2 sm:col-span-1`} placeholder="Provider" value={entry.provider} onChange={(e) => setEntry({ ...entry, provider: e.target.value })} />
            <input className={inputCls} type="number" min="0.25" step="0.25" placeholder="Hours" value={entry.hours} onChange={(e) => setEntry({ ...entry, hours: e.target.value })} required />
            <input className={inputCls} type="date" value={entry.date} onChange={(e) => setEntry({ ...entry, date: e.target.value })} aria-label="Date" />
            <select className={inputCls} value={entry.category} onChange={(e) => setEntry({ ...entry, category: e.target.value })} aria-label="Category">
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <button className={`${btnPrimary} col-span-2 sm:col-span-6 sm:justify-self-start`}><PlusIcon className="w-4 h-4" /> Add hours</button>
          </form>
        </Card>

        <Card title={`History (${entries.length})`}>
          {entries.length === 0 ? <p className="text-sm text-gray-400">No hours logged yet.</p> : (
            <ul className="divide-y divide-gray-800">
              {entries.map((e) => (
                <li key={e.id} className="py-2.5 flex items-center gap-3">
                  <span className="text-xs text-gray-400 w-20 shrink-0 tabular-nums">{e.date}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-white truncate">{e.title}</p>
                    <p className="text-xs text-gray-400 truncate">{[e.provider, e.category].filter(Boolean).join(' · ')}</p>
                  </div>
                  <span className="text-sm font-bold text-brand-accent tabular-nums">{e.hours}h</span>
                  <button aria-label="Delete entry" className="text-gray-400 hover:text-red-300" onClick={() => setData((d) => ({ ...d, entries: d.entries.filter((x) => x.id !== e.id) }))}><TrashIcon className="w-4 h-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
};
