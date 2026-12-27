import React, { useCallback, useEffect, useState } from 'react';
import { Lightbulb, Sparkles, X, Clock } from 'lucide-react';
import { suggestNext, hide, type Suggestion } from '../../services/lpAdvisor.ts';
import { PURPOSES, LAYOUTS } from '../../services/lpBlocks.ts';
import type { LpPage, LeadRow } from '../../services/toolsService.ts';
import { tap } from './ResponsiveTable.tsx';

const btn = `h-8 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 ${tap}`;
const place = (s: Suggestion) => (s.geo.county ? `${s.geo.county} County, ${s.geo.state}` : s.geo.state || 'United States');

/** "What should I generate next?" Ranked from directory demand, open jobs and existing pages; the AI adds the reasons on request. */
export const LpAdvisor: React.FC<{ pages: LpPage[]; leads: LeadRow[]; onGenerate: (s: Suggestion) => void }> = ({ pages, leads, onGenerate }) => {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async (ai: boolean) => {
    setBusy(true); setError('');
    try { setList(await suggestNext(pages, leads, ai)); } catch (e: any) { setError(e?.message || 'Could not load suggestions.'); } finally { setBusy(false); }
  }, [pages, leads]);
  // Ranking is cheap and runs on open; the AI wording only when asked.
  useEffect(() => { load(false); }, [pages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const drop = (s: Suggestion, days: number) => { hide(s.key, days); setList(l => (l || []).filter(x => x.key !== s.key)); };

  return (
    <section className="mb-8 rounded-xl border border-gray-800 bg-gray-900/40 p-4" aria-labelledby="lp-next">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="lp-next" className="font-bold text-white flex items-center gap-2"><Lightbulb className="w-4 h-4 text-brand-accent" />What to build next</h3>
        <button type="button" disabled={busy} onClick={() => load(true)} className={`${btn} bg-gray-800 text-gray-100`}><Sparkles className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />{busy ? 'Thinking…' : 'Ask AI why'}</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
      {!list ? <p className="mt-3 text-sm text-gray-500">Looking at demand…</p> : !list.length ? <p className="mt-3 text-sm text-gray-500">No gaps found in the last 90 days of searches and current jobs. Check back as demand comes in.</p> : (
        <ol className="mt-3 space-y-2">
          {list.map((s, i) => (
            <li key={s.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-800 p-3">
              <span className="w-6 text-center text-sm font-bold text-gray-500">{i + 1}</span>
              <span className="flex-1 min-w-[14rem]">
                <span className="block text-sm font-bold text-white">{PURPOSES[s.purpose]?.label} · {place(s)}</span>
                <span className="block text-xs text-gray-400">{s.reason || s.why} <span className="text-gray-500">· {LAYOUTS[s.layout].label}</span></span>
              </span>
              <button type="button" onClick={() => { onGenerate(s); drop(s, 1); }} className={`${btn} bg-brand-accent text-black`}>Generate</button>
              <button type="button" onClick={() => drop(s, 7)} title="Hide for a week" aria-label="Hide for a week" className={`${btn} bg-gray-800 text-gray-300`}><Clock className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => drop(s, 365)} title="Dismiss" aria-label="Dismiss" className={`${btn} bg-gray-800 text-gray-300`}><X className="w-3.5 h-3.5" /></button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
};
