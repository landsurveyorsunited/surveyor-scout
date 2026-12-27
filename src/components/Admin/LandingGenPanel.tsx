import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Copy, Sparkles, History, RotateCcw, X, Pencil, Check } from 'lucide-react';
import { AdminPanel, ConfirmConfig } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, phoneText } from './ResponsiveTable.tsx';
import { lnd, lpDataOf, LpPage, LpData, Tool, LeadRow } from '../../services/toolsService.ts';
import { AGENTS, runSwarm, suggestFor } from '../../services/lpSwarm.ts';
import {
  PURPOSES, LAYOUTS, LOOKS, AUDIENCES, COUNTRIES, pageUrl, purposeOf, placeLabel, slugify, view, pageText, maxOverlap, qualityGate,
  type Audience, type Geo, type GeoOpts, type Layout,
} from '../../services/lpBlocks.ts';
import type { Suggestion } from '../../services/lpAdvisor.ts';
import { LandingView } from '../landing/LandingView.tsx';
import { LpAdvisor } from './LpAdvisor.tsx';
import { US_STATES } from '../../utils/usStates.ts';

const input = `w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none ${phoneText}`;
const btn = `h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50 ${tap}`;
const label = 'block text-xs font-semibold text-gray-400 mb-1';
const date = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Little thumbnails so the three looks are recognisable at a glance. */
const SWATCH: Record<string, React.ReactNode> = {
  'field-report': (
    <div className="h-16 rounded-md bg-[#0b1220] p-2 flex gap-2">
      <div className="flex-1 space-y-1"><div className="h-1 w-8 bg-[#f59e0b]" /><div className="h-2.5 w-full bg-[#f4efe3]/80 rounded-sm" /><div className="h-2.5 w-3/4 bg-[#f4efe3]/80 rounded-sm" /><div className="mt-2 h-3 w-10 bg-[#f59e0b] rounded-sm" /></div>
      <div className="w-10 border border-[#26344d] bg-[#141e31] rounded-sm" />
    </div>
  ),
  'map-first': (
    <div className="h-16 rounded-md overflow-hidden relative bg-[linear-gradient(135deg,#d9e4d1,#c7d6e6)]">
      <div className="absolute inset-0 opacity-50 bg-[repeating-linear-gradient(45deg,transparent_0_8px,#fff_8px_9px)]" />
      <div className="absolute left-2 bottom-2 w-24 rounded-md bg-gray-900/90 p-1.5 space-y-1"><div className="h-2 w-full bg-white/80 rounded-sm" /><div className="h-2.5 w-8 bg-brand-accent rounded-sm" /></div>
    </div>
  ),
  neighborly: (
    <div className="h-16 rounded-md bg-[#fbf8f3] relative overflow-hidden flex flex-col items-center justify-center gap-1">
      <div className="absolute -top-4 -right-4 w-14 h-14 rounded-full bg-emerald-200" />
      <div className="h-2.5 w-24 bg-stone-800 rounded-full relative" /><div className="h-2.5 w-16 bg-stone-800 rounded-full relative" /><div className="h-3 w-12 bg-emerald-700 rounded-full relative mt-1" />
    </div>
  ),
};
/** Block outlines so layouts are recognisable too. */
const LAYOUT_SKETCH: Record<Layout, string[]> = {
  classic: ['h-4', 'h-2', 'h-3', 'h-2'], 'quote-funnel': ['h-4 border-b-2 border-brand-accent', 'h-2', 'h-3 grid', 'h-2'], 'answer-sheet': ['h-3', 'h-3 border-l-2 border-amber-400', 'h-2', 'h-2'],
  'crew-call': ['h-3', 'h-5', 'h-2'], 'member-pitch': ['h-3', 'h-2 w-1/2', 'h-3', 'h-2'], 'partner-deck': ['h-3', 'h-2 w-1/2', 'h-3', 'h-3'],
};

function parsePlaces(text: string, fallbackState: string) {
  const out: Geo[] = [], bad: string[] = [];
  for (const raw of text.split('\n').map(s => s.trim()).filter(Boolean)) {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    const last = parts.at(-1)?.toUpperCase() || '';
    const hasState = US_STATES.some(s => s.abbr === last);
    const state = hasState ? last : fallbackState;
    const name = (hasState ? parts.slice(0, -1) : parts).join(', ');
    if (!state) { bad.push(raw); continue; }
    if (!name) out.push({ country: 'US', state });
    else if (/^\d{5}$/.test(name)) out.push({ country: 'US', state, zip: name });
    else if (/\b(county|parish|borough)$/i.test(name)) out.push({ country: 'US', state, county: name.replace(/\s+(county|parish|borough)$/i, '') });
    else out.push({ country: 'US', state, city: name });
  }
  return { out, bad };
}

type Spec = Omit<LpData, 'page' | 'title'>;
interface Job { key: string; label: string; spec: Spec; step: number; log: string; error?: string; done?: boolean }
const QUEUE_KEY = 'ss.lpQueue';
const PAUSED = 'Paused when the tab closed.';
const AUD_ORDER: Audience[] = ['owner', 'firm', 'seeker', 'vendor', 'recruiter'];

export const LandingGenPanel: React.FC<{ confirmAction: (c: ConfirmConfig) => void }> = ({ confirmAction }) => {
  const { showToast } = useToast();
  const [pages, setPages] = useState<LpPage[] | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [views, setViews] = useState<Record<string, number>>({});
  // Unfinished jobs are kept on this device, so closing the tab doesn't lose a bulk run.
  // They come back paused: nothing calls the AI until you press Resume.
  const [jobs, setJobs] = useState<Job[]>(() => {
    try {
      const saved: Job[] = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
      return saved.filter(j => !j.done).map(j => ({ ...j, step: 0, log: 'Waiting…', error: PAUSED }));
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(jobs.filter(j => !j.done).slice(0, 60))); } catch { /* storage full or blocked */ }
  }, [jobs]);
  const paused = jobs.filter(j => j.error === PAUSED);
  const [form, setForm] = useState({
    country: 'US', purpose: 'fence-install', layout: 'quote-funnel' as Layout, template: 'neighborly', state: '', city: '', county: '', zip: '',
    toolSlug: '', notes: '', bulk: false, places: '', radiusMi: 0, coords: true, wikidata: '', reviewer: localStorage.getItem('lpReviewer') || '',
  });
  const [ideas, setIdeas] = useState<Awaited<ReturnType<typeof suggestFor>> | null>(null);
  const [thinking, setThinking] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const running = useRef(false);
  const stopRef = useRef(false);
  const pagesRef = useRef<LpPage[]>([]);
  pagesRef.current = pages || [];

  const load = useCallback(async () => {
    try { const r = await lnd.list(); setPages(r.pages); setTools(r.tools); setLeads(r.leads); setViews(r.views); }
    catch (e: any) { showToast(e.message, 'error'); setPages([]); }
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  const siblingsOf = (purpose: string, state: string, exceptId = '') => pagesRef.current
    .filter(p => p.id !== exceptId && p.purpose === purpose && p.geo.state === state)
    .map(p => { const v = view(p); return { text: pageText(v.page.blocks || []), facts: v.page.facts }; });

  // The AI team runs here, one page at a time; each finished page is saved as a draft.
  useEffect(() => {
    if (running.current) return;
    const job = jobs.find(j => !j.done && !j.error);
    if (!job) return;
    running.current = true; stopRef.current = false;
    const patch = (p: Partial<Job>) => setJobs(list => list.map(j => (j.key === job.key ? { ...j, ...p } : j)));
    (async () => {
      try {
        const sp = job.spec;
        const tool = tools.find(t => t.slug === sp.toolSlug);
        const res = await runSwarm({ purpose: sp.purpose, layout: sp.layout || 'classic', template: sp.template, geo: sp.geo, toolTitle: tool?.title, notes: sp.notes, siblings: siblingsOf(sp.purpose, sp.geo.state) },
          (i, summary) => patch({ step: i + 1, log: `${AGENTS[i].label}: ${summary}` }), () => stopRef.current);
        const title = `${PURPOSES[sp.purpose].label} · ${res.page.facts?.place || placeLabel(sp.geo)}`;
        const base = slugify(res.slug) || 'page';
        let saved: LpPage | null = null;
        for (let n = 1; n <= 9 && !saved; n++) {
          const slug = n === 1 ? base : `${base.slice(0, 36)}-${n}`;
          try { saved = await lnd.create('lp', slug, { ...sp, title, page: res.page }) as LpPage; }
          catch (e: any) { if (!/slug/i.test(e.message) || n === 9) throw e; }
        }
        setPages(p => [saved!, ...(p || [])]);
        patch({ done: true });
      } catch (e: any) {
        patch({ error: e.message });
        if (e.message !== 'Stopped') showToast(e.message, 'error');
      } finally { running.current = false; setJobs(j => [...j]); }
    })();
  }, [jobs, tools, showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  const P = purposeOf(form.purpose);
  const geoOpts: GeoOpts = { radiusMi: form.radiusMi, coords: form.coords, wikidata: form.wikidata };
  const queue = (specs: Spec[]) => setJobs(j => [...j.filter(x => !x.done), ...specs.map(spec => ({ key: crypto.randomUUID(), label: `${PURPOSES[spec.purpose].label} · ${placeLabel(spec.geo)}`, spec, step: 0, log: 'Waiting…' }))]);
  const base = (): Omit<Spec, 'geo'> => ({ purpose: form.purpose, layout: form.layout, template: form.template, toolSlug: P.audience === 'owner' ? form.toolSlug : '', notes: form.notes, country: form.country, geoOpts, reviewer: form.reviewer.trim() });

  const generate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!COUNTRIES.find(c => c.code === form.country)?.ready) return showToast('Only the United States has data so far.', 'error');
    let geos: Geo[];
    if (form.bulk) {
      const { out, bad } = parsePlaces(form.places, form.state);
      if (bad.length) return showToast(`Add a state to: ${bad.slice(0, 3).join('; ')}`, 'error');
      if (!out.length) return showToast('Add at least one place.', 'error');
      geos = out.slice(0, 50);
    } else {
      if (!form.state && P.audience === 'owner') return showToast('Choose a state.', 'error');
      geos = [{ country: 'US', state: form.state, city: form.city.trim(), county: form.county.trim().replace(/\s+county$/i, ''), zip: /^\d{5}$/.test(form.zip) ? form.zip : '' }];
    }
    if (form.reviewer.trim()) localStorage.setItem('lpReviewer', form.reviewer.trim());
    queue(geos.map(geo => ({ ...base(), geo })));
  };
  const fromAdvisor = (s: Suggestion) => {
    const aud = PURPOSES[s.purpose].audience;
    queue([{ ...base(), purpose: s.purpose, layout: s.layout, toolSlug: '', notes: '', template: aud === 'owner' ? form.template : 'field-report', geo: s.geo }]);
    showToast(`Queued: ${PURPOSES[s.purpose].label}`, 'success');
  };
  const askIdeas = async () => {
    setThinking(true); setIdeas(null);
    try { setIdeas(await suggestFor(form.purpose, { country: 'US', state: form.state, city: form.city, county: form.county, zip: form.zip }, form.notes)); }
    catch (e: any) { showToast(e.message, 'error'); } finally { setThinking(false); }
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const setPurpose = (purpose: string) => {
    const np = purposeOf(purpose);
    setForm(f => ({ ...f, purpose, layout: LAYOUTS[f.layout].for.includes(np.audience) ? f.layout : np.layout, toolSlug: np.audience === 'owner' ? f.toolSlug : '' }));
    setIdeas(null);
  };
  const fits = (Object.keys(LAYOUTS) as Layout[]).filter(l => LAYOUTS[l].for.includes(P.audience));
  const editingPage = pages?.find(p => p.id === editing) || null;
  const active = jobs.filter(j => !j.done);
  const country = COUNTRIES.find(c => c.code === form.country)!;

  return (
    <AdminPanel title="Landing pages">
      {pages && <LpAdvisor pages={pages} leads={leads} onGenerate={fromAdvisor} />}

      <form onSubmit={generate} className="space-y-5">
        <div className="grid sm:grid-cols-[12rem_1fr] gap-3">
          <label><span className={label}>Country</span>
            <select className={input} value={form.country} onChange={set('country')}>
              {COUNTRIES.map(c => <option key={c.code} value={c.code} disabled={!c.ready}>{c.name}{c.ready ? '' : ' (coming later)'}</option>)}
            </select></label>
          <label><span className={label}>Purpose</span>
            <select className={input} value={form.purpose} onChange={e => setPurpose(e.target.value)}>
              {AUD_ORDER.map(a => (
                <optgroup key={a} label={AUDIENCES[a].label}>
                  {Object.entries(PURPOSES).filter(([, p]) => p.audience === a && !p.legacy).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}
                </optgroup>
              ))}
            </select>
            <span className="block mt-1 text-xs text-gray-500">For {P.who}. {P.audience === 'owner' ? 'Leads go to the quote form.' : `Visitors go to ${P.path || AUDIENCES[P.audience].path}.`}</span></label>
        </div>

        <fieldset>
          <legend className={label}>Layout</legend>
          <div className="grid sm:grid-cols-3 gap-3">
            {fits.map(id => (
              <button key={id} type="button" onClick={() => setForm({ ...form, layout: id })} aria-pressed={form.layout === id}
                className={`text-left p-2.5 rounded-xl border transition-colors ${form.layout === id ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-800 hover:border-gray-600'}`}>
                <div className="h-16 rounded-md bg-gray-900 p-2 space-y-1">{LAYOUT_SKETCH[id].map((c, i) => <div key={i} className={`${c} rounded-sm bg-gray-700`} />)}</div>
                <p className="mt-2 text-sm font-bold text-white">{LAYOUTS[id].label}</p>
                <p className="text-xs text-gray-400">{LAYOUTS[id].blurb}</p>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={label}>Look</legend>
          <div className="grid grid-cols-3 gap-3">
            {LOOKS.map(t => (
              <button key={t.id} type="button" onClick={() => setForm({ ...form, template: t.id })} aria-pressed={form.template === t.id}
                className={`text-left p-2 rounded-xl border transition-colors ${form.template === t.id ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-800 hover:border-gray-600'}`}>
                {SWATCH[t.id]}<p className="mt-1.5 text-xs font-bold text-white">{t.label}</p>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <div className="flex items-center justify-between mb-1">
            <legend className={label}>Where</legend>
            <label className="text-xs text-gray-400 flex items-center gap-1.5"><input type="checkbox" checked={form.bulk} onChange={e => setForm({ ...form, bulk: e.target.checked })} />Many places at once</label>
          </div>
          {form.bulk ? (
            <div className="grid sm:grid-cols-[12rem_1fr] gap-3">
              <select className={input} value={form.state} onChange={set('state')} aria-label={`Default ${country.region.toLowerCase()}`}><option value="">Default {country.region.toLowerCase()}…</option>{US_STATES.map(s => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}</select>
              <textarea className={`${input} h-28 py-2`} value={form.places} onChange={set('places')} placeholder={'One per line, up to 50:\nDenver, CO\nElbert County, CO\n80202, CO'} />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <select className={input} value={form.state} onChange={set('state')} aria-label={country.region}>
                <option value="">{P.audience === 'owner' ? `${country.region}…` : 'Nationwide'}</option>{US_STATES.map(s => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}</select>
              <input className={input} value={form.city} onChange={set('city')} placeholder="City (optional)" aria-label="City" />
              <input className={input} value={form.county} onChange={set('county')} placeholder="County (optional)" aria-label="County" />
              <input className={input} value={form.zip} onChange={set('zip')} placeholder="ZIP (optional)" aria-label="ZIP" inputMode="numeric" maxLength={5} />
            </div>
          )}
        </fieldset>

        <details className="rounded-xl border border-gray-800 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-gray-200">Geo metadata and reviewer</summary>
          <div className="mt-3 grid sm:grid-cols-3 gap-3">
            <label><span className={label}>Service radius</span>
              <select className={input} value={form.radiusMi} onChange={e => setForm({ ...form, radiusMi: Number(e.target.value) })}>
                {[0, 5, 10, 25, 50].map(n => <option key={n} value={n}>{n ? `${n} miles (GeoCircle)` : 'Just this place'}</option>)}</select></label>
            <label><span className={label}>Wikidata ID (optional)</span>
              <input className={input} value={form.wikidata} onChange={e => setForm({ ...form, wikidata: e.target.value.trim().toUpperCase().replace(/[^Q0-9]/g, '').slice(0, 12) })} placeholder="Q16554" /></label>
            <label><span className={label}>Reviewed by (needed to publish)</span>
              <input className={input} value={form.reviewer} onChange={set('reviewer')} placeholder="Jane Doe, PLS #12345" /></label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={form.coords} onChange={e => setForm({ ...form, coords: e.target.checked })} />Publish coordinates (ICBM, geo.position, GeoCoordinates)</label>
          <p className="mt-2 text-xs text-gray-500">Always added: geo.region ({form.state ? `US-${form.state}` : 'US'}), geo.placename, the place chain (city → county → state), breadcrumbs, and how land is described in the state (metes and bounds or township and range).</p>
        </details>

        <div className="grid sm:grid-cols-2 gap-3">
          {P.audience === 'owner' && (
            <label><span className={label}>Featured tool (optional)</span>
              <select className={input} value={form.toolSlug} onChange={set('toolSlug')}>
                <option value="">None</option>
                {tools.map(t => <option key={t.id} value={t.slug}>{t.title} (/tool/{t.slug}{t.status !== 'published' ? ', draft' : ''})</option>)}
              </select></label>
          )}
          <label className={P.audience === 'owner' ? '' : 'sm:col-span-2'}><span className={label}>Notes for the AI (optional)</span>
            <input className={input} value={form.notes} onChange={set('notes')} placeholder="e.g. mention HOA fence rules, aim at new-build neighborhoods" /></label>
        </div>

        {ideas && (
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between"><p className="font-bold text-white">AI suggestions</p><button type="button" onClick={() => setIdeas(null)} aria-label="Close" className="text-gray-400 hover:text-white"><X className="w-4 h-4" /></button></div>
            {!!ideas.headlines.length && <div><p className={label}>Headline ideas</p><ul className="space-y-1">{ideas.headlines.map((h, i) => (
              <li key={i} className="flex items-center justify-between gap-2"><span className="text-gray-200">{h}</span>
                <button type="button" onClick={() => setForm(f => ({ ...f, notes: `${f.notes ? `${f.notes}. ` : ''}Use this headline: ${h}` }))} className="text-xs text-sky-300 hover:underline shrink-0">Use</button></li>))}</ul></div>}
            <div className="flex flex-wrap gap-2">
              {ideas.layout !== form.layout && <button type="button" onClick={() => setForm(f => ({ ...f, layout: ideas.layout }))} className={`${btn} bg-gray-800 text-gray-100`}>Layout: {LAYOUTS[ideas.layout].label}</button>}
              {ideas.radiusMi !== form.radiusMi && <button type="button" onClick={() => setForm(f => ({ ...f, radiusMi: ideas.radiusMi }))} className={`${btn} bg-gray-800 text-gray-100`}>Radius: {ideas.radiusMi ? `${ideas.radiusMi} mi` : 'just this place'}</button>}
            </div>
            {!!ideas.notes.length && <div><p className={label}>Angles</p><ul className="space-y-1">{ideas.notes.map((h, i) => (
              <li key={i} className="flex items-center justify-between gap-2"><span className="text-gray-300">{h}</span>
                <button type="button" onClick={() => setForm(f => ({ ...f, notes: `${f.notes ? `${f.notes}. ` : ''}${h}` }))} className="text-xs text-sky-300 hover:underline shrink-0">Add to notes</button></li>))}</ul></div>}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className={`${btn} h-10 px-5 bg-brand-accent text-black inline-flex items-center gap-2`}><Sparkles className="w-4 h-4" />{form.bulk ? 'Generate pages' : 'Generate page'}</button>
          {!form.bulk && <button type="button" disabled={thinking} onClick={askIdeas} className={`${btn} h-10 px-4 bg-gray-800 text-gray-100`}>{thinking ? 'Thinking…' : 'Suggest ideas first'}</button>}
        </div>
      </form>

      {active.length > 0 && (<>
        {paused.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-gray-300">
            <span>{paused.length} page{paused.length === 1 ? '' : 's'} from your last run didn't finish.</span>
            <button type="button" onClick={() => setJobs(l => l.map(x => (x.error === PAUSED ? { ...x, error: undefined } : x)))} className="text-brand-accent font-bold hover:underline">Resume</button>
            <button type="button" onClick={() => setJobs(l => l.filter(x => x.error !== PAUSED))} className="text-gray-400 hover:text-white">Discard</button>
          </div>
        )}
        <ul className="mt-6 space-y-2" aria-live="polite">
          {active.map(j => (
            <li key={j.key} className="rounded-xl border border-brand-accent/30 bg-brand-accent/5 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-bold text-white">{j.label}</p>
                {j.error
                  ? <button type="button" onClick={() => setJobs(l => l.map(x => (x.key === j.key ? { ...x, error: undefined, step: 0, log: 'Retrying…' } : x)))} className="text-xs text-brand-accent hover:underline">Retry</button>
                  : <button type="button" onClick={() => { if (jobs.find(x => !x.done && !x.error)?.key === j.key) stopRef.current = true; else setJobs(l => l.filter(x => x.key !== j.key)); }} className="text-xs text-gray-400 hover:text-white">Stop</button>}
              </div>
              <ol className="mt-2 flex flex-wrap gap-1.5">
                {AGENTS.map((a, i) => {
                  const st = i < j.step ? 'done' : i === j.step && j.error ? 'failed' : i === j.step && j.log !== 'Waiting…' ? 'now' : 'todo';
                  return <li key={a.id} className={`px-2 py-1 rounded-md text-xs font-semibold ${st === 'done' ? 'bg-emerald-500/15 text-emerald-300' : st === 'now' ? 'bg-brand-accent/20 text-brand-accent animate-pulse' : st === 'failed' ? 'bg-red-500/15 text-red-300' : 'bg-gray-800 text-gray-500'}`}>{a.label}</li>;
                })}
              </ol>
              <p className="mt-2 text-xs text-gray-400">{j.error || j.log}</p>
            </li>
          ))}
        </ul>
      </>)}

      <div className="mt-8 border-t border-gray-800 pt-6">
        {!pages ? <p className="text-sm text-gray-500">Loading…</p> : pages.length === 0 ? <p className="text-sm text-gray-500">No landing pages yet.</p> : (
          <ul className="space-y-2">
            {pages.map(p => {
              const mine = leads.filter(l => l.kind === 'lp' && l.slug === p.slug), n = mine.length, vw = views[p.slug] || 0;
              const n30 = mine.filter(l => Date.parse(l.at) > Date.now() - 30 * 864e5).length;
              const v = view(p, true);
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setEditing(p.id)} className="w-full text-left rounded-xl border border-gray-800 bg-gray-900/40 hover:border-gray-600 p-4 flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[12rem]">
                      <span className="block font-bold text-white">{p.title || p.slug}</span>
                      <span className="block text-xs text-gray-400">/lp/{p.slug} · {AUDIENCES[purposeOf(p.purpose).audience].label.replace('Land Surveyors United members: ', 'LSU ')} · {LAYOUTS[v.layout].label} · {LOOKS.find(t => t.id === v.template)?.label}{v.page.review ? ` · AI score ${v.page.review.score}/10` : ''} · {vw} view{vw === 1 ? '' : 's'} (30 days) · {n} lead{n === 1 ? '' : 's'}{vw >= 20 ? ` · ${((n30 / vw) * 100).toFixed(1)}% of views became leads` : ''}</span>
                    </span>
                    {p.draft && <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-200">unpublished changes</span>}
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>{p.status}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingPage && (
        <PageEditor page={editingPage} tools={tools} siblings={siblingsOf(editingPage.purpose, editingPage.geo.state, editingPage.id)} onClose={() => setEditing(null)} confirmAction={confirmAction}
          onSaved={pg => setPages(list => (list || []).map(x => (x.id === pg.id ? pg : x)))}
          onDeleted={() => { setPages(list => (list || []).filter(x => x.id !== editingPage.id)); setEditing(null); }} />
      )}
    </AdminPanel>
  );
};

/** Page settings, versions and publishing. Content edits happen on the page itself ("Edit on page"). */
const PageEditor: React.FC<{ page: LpPage; tools: Tool[]; siblings: { text: string; facts?: any }[]; onClose: () => void; confirmAction: (c: ConfirmConfig) => void; onSaved: (p: LpPage) => void; onDeleted: () => void }> =
  ({ page, tools, siblings, onClose, confirmAction, onSaved, onDeleted }) => {
  const { showToast } = useToast();
  const [busy, setBusy] = useState('');
  const [f, setF] = useState({ slug: page.slug, title: page.title, toolSlug: page.toolSlug || '' });
  const [versions, setVersions] = useState<{ note: string; at: string }[] | null>(null);
  useEffect(() => setF({ slug: page.slug, title: page.title, toolSlug: page.toolSlug || '' }), [page]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const v = useMemo(() => view(page, true), [page]);
  const uniq = siblings.length ? maxOverlap(pageText(v.page.blocks || []), v.page.facts, siblings) : null;
  const pub = view(page);
  const gate = qualityGate({ page: pub.page, reviewer: pub.reviewer }, siblings.length ? maxOverlap(pageText(pub.page.blocks || []), pub.page.facts, siblings) : null);
  const P = purposeOf(page.purpose);

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); } };
  const save = (body: Parameters<typeof lnd.update>[1], msg = 'Saved') => run('save', async () => { onSaved(await lnd.update(page.id, body) as LpPage); setVersions(null); showToast(msg, 'success'); });
  const showVersions = () => run('versions', async () => setVersions((await lnd.versions(page.id)).versions));
  const restore = (i: number) => run('restore', async () => { onSaved(await lnd.update(page.id, { restore: i, note: 'Restored an earlier version' }) as LpPage); setVersions(null); showToast('Restored', 'success'); });
  const tool = tools.find(t => t.slug === f.toolSlug) || null;
  const editHref = `#/lp/${page.slug}?edit=1`;

  return (
    <div className="fixed inset-0 z-[55] bg-black/70 flex" role="dialog" aria-modal="true" aria-label={`Edit ${page.title}`}>
      <div className="m-auto w-full h-full md:h-[94vh] md:w-[96vw] max-w-[1500px] bg-gray-950 md:rounded-2xl border border-gray-800 flex flex-col md:flex-row overflow-hidden">
        <aside className="md:w-[22rem] shrink-0 border-b md:border-b-0 md:border-r border-gray-800 overflow-y-auto p-4 space-y-5 max-h-[45vh] md:max-h-none">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-white truncate">{page.title}</p>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
          </div>

          <a href={editHref} className={`${btn} h-10 w-full inline-flex items-center justify-center gap-2 bg-sky-600 text-white`}><Pencil className="w-4 h-4" />Edit on page</a>
          <p className="text-xs text-gray-500 -mt-3">Edit text in place, rewrite or add sections, switch layout and look, regenerate, fact check and SEO, right on the page.</p>

          <div className="space-y-3">
            {P.audience === 'owner' && <label className="block"><span className={label}>Featured tool</span>
              <select className={input} value={f.toolSlug} onChange={e => setF({ ...f, toolSlug: e.target.value })}><option value="">None</option>{tools.map(t => <option key={t.id} value={t.slug}>{t.title}</option>)}</select></label>}
            <label className="block"><span className={label}>Slug</span><div className="flex items-center gap-1"><span className="text-sm text-gray-500">/lp/</span><input className={input} value={f.slug} onChange={e => setF({ ...f, slug: slugify(e.target.value) })} /></div></label>
            <label className="block"><span className={label}>Admin title</span><input className={input} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            <button type="button" disabled={busy === 'save'} onClick={() => save({ slug: f.slug, data: { ...lpDataOf(page), title: f.title, toolSlug: f.toolSlug }, note: 'Settings' })} className={`${btn} bg-gray-800 text-gray-100`}>Save settings</button>
          </div>

          <div className="text-xs text-gray-400 space-y-1 border-t border-gray-800 pt-4">
            <p className="font-semibold text-gray-300">Published version: ready to publish?</p>
            <ul className="space-y-1">{gate.checks.map(c => <li key={c.label} className="flex items-start gap-1.5">{c.ok ? <Check className="w-3.5 h-3.5 text-emerald-400 mt-0.5" /> : <X className="w-3.5 h-3.5 text-red-400 mt-0.5" />}{c.label}{c.detail ? <span className="text-gray-500"> · {c.detail}</span> : null}</li>)}</ul>
            {page.draft && <p className="pt-1 text-amber-200">Has unpublished changes{uniq != null ? ` (${Math.round(uniq * 100)}% shared with closest sibling)` : ''}. Publish them from the page.</p>}
          </div>
          {v.page.meta && (
            <div className="text-xs text-gray-400 space-y-1 border-t border-gray-800 pt-4">
              <p className="font-semibold text-gray-300">Search listing</p>
              <p className="text-sky-300">{v.page.meta.title}</p>
              <p>{v.page.meta.description}</p>
            </div>
          )}

          <div className="border-t border-gray-800 pt-4 space-y-2">
            <button type="button" onClick={showVersions} className={`${btn} bg-gray-800 text-gray-200 inline-flex items-center gap-1.5`}><History className="w-3.5 h-3.5" />Earlier versions</button>
            {versions && (versions.length === 0 ? <p className="text-xs text-gray-500">No earlier versions yet.</p> : (
              <ul className="space-y-1.5">
                {versions.map((x, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 text-xs">
                    <span className="text-gray-300"><span className="text-gray-500">{date(x.at)}</span><br />Before: {x.note}</span>
                    <button type="button" onClick={() => restore(i)} className="shrink-0 text-brand-accent hover:underline inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />Restore</button>
                  </li>
                ))}
              </ul>
            ))}
          </div>

          <div className="border-t border-gray-800 pt-4 flex flex-wrap gap-2">
            {page.status === 'published'
              ? <button type="button" onClick={() => save({ status: 'draft' }, 'Unpublished')} className={`${btn} bg-gray-800 text-gray-200`}>Unpublish</button>
              : <button type="button" disabled={!gate.ok} title={gate.ok ? '' : 'Fix the checklist first'} onClick={() => save({ status: 'published' }, `Published at /lp/${page.slug}`)} className={`${btn} bg-emerald-600 text-white`}>Publish</button>}
            <a href={`#/lp/${page.slug}`} target="_blank" rel="noopener noreferrer" className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><ExternalLink className="w-3.5 h-3.5" />Open</a>
            <button type="button" onClick={() => navigator.clipboard.writeText(pageUrl(page.slug, page.geo)).then(() => showToast(page.status === 'published' ? 'Public link copied' : 'Link copied. It works once the page is published.', 'success'))} className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><Copy className="w-3.5 h-3.5" />Link</button>
            {page.status !== 'published' && <button type="button" onClick={() => confirmAction({ title: 'Delete this page?', message: 'The page and its versions are removed. Leads it collected are kept.', isDestructive: true, confirmLabel: 'Delete',
              onConfirm: async () => { try { await lnd.remove(page.id); onDeleted(); } catch (e: any) { showToast(e.message, 'error'); } } })} className={`${btn} bg-red-500/15 text-red-300`}>Delete</button>}
          </div>
        </aside>
        <div className="flex-1 min-h-0 overflow-y-auto bg-black">
          {page.draft && <p className="sticky top-0 z-10 bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs px-4 py-2">Showing the unpublished draft.</p>}
          <LandingView slug={page.slug} purpose={page.purpose} page={v.page} template={v.template} layout={v.layout} reviewer={v.reviewer} updatedAt={page.at}
            tool={tool} signedIn onSignIn={() => {}} onContinue={() => {}} onGo={() => {}} preview />
        </div>
      </div>
    </div>
  );
};
