import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Copy, Sparkles, History, RotateCcw, X } from 'lucide-react';
import { AdminPanel, ConfirmConfig } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, phoneText } from './ResponsiveTable.tsx';
import { lnd, publicLink, slugify, LpPage, LpData, LpGeo, Tool, LeadRow } from '../../services/toolsService.ts';
import { PURPOSES, TEMPLATES, AGENTS, runSwarm, editCopy, placeLabel } from '../../services/lpSwarm.ts';
import { LandingView } from '../landing/LandingView.tsx';
import { US_STATES } from '../../utils/usStates.ts';

const input = `w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none ${phoneText}`;
const btn = `h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50 ${tap}`;
const label = 'block text-xs font-semibold text-gray-400 mb-1';
const date = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Little thumbnails so the three templates are recognisable at a glance. */
const SWATCH: Record<string, React.ReactNode> = {
  'field-report': (
    <div className="h-20 rounded-md bg-[#0b1220] p-2 flex gap-2">
      <div className="flex-1 space-y-1"><div className="h-1 w-8 bg-[#f59e0b]" /><div className="h-2.5 w-full bg-[#f4efe3]/80 rounded-sm" /><div className="h-2.5 w-3/4 bg-[#f4efe3]/80 rounded-sm" /><div className="mt-2 h-3 w-10 bg-[#f59e0b] rounded-sm" /></div>
      <div className="w-10 border border-[#26344d] bg-[#141e31] rounded-sm" />
    </div>
  ),
  'map-first': (
    <div className="h-20 rounded-md overflow-hidden relative bg-[linear-gradient(135deg,#d9e4d1,#c7d6e6)]">
      <div className="absolute inset-0 opacity-50 bg-[repeating-linear-gradient(45deg,transparent_0_8px,#fff_8px_9px)]" />
      <div className="absolute left-2 bottom-2 w-24 rounded-md bg-gray-900/90 p-1.5 space-y-1"><div className="h-2 w-full bg-white/80 rounded-sm" /><div className="h-2.5 w-8 bg-brand-accent rounded-sm" /></div>
    </div>
  ),
  neighborly: (
    <div className="h-20 rounded-md bg-[#fbf8f3] relative overflow-hidden flex flex-col items-center justify-center gap-1">
      <div className="absolute -top-4 -right-4 w-14 h-14 rounded-full bg-emerald-200" />
      <div className="h-2.5 w-24 bg-stone-800 rounded-full relative" /><div className="h-2.5 w-16 bg-stone-800 rounded-full relative" /><div className="h-3 w-12 bg-emerald-700 rounded-full relative mt-1" />
    </div>
  ),
};

function parsePlaces(text: string, fallbackState: string) {
  const out: LpGeo[] = [], bad: string[] = [];
  for (const raw of text.split('\n').map(s => s.trim()).filter(Boolean)) {
    const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
    const last = parts.at(-1)?.toUpperCase() || '';
    const hasState = US_STATES.some(s => s.abbr === last);
    const state = hasState ? last : fallbackState;
    const name = (hasState ? parts.slice(0, -1) : parts).join(', ');
    if (!state) { bad.push(raw); continue; }
    if (!name) out.push({ state });
    else if (/^\d{5}$/.test(name)) out.push({ state, zip: name });
    else if (/\b(county|parish|borough)$/i.test(name)) out.push({ state, county: name.replace(/\s+(county|parish|borough)$/i, '') });
    else out.push({ state, city: name });
  }
  return { out, bad };
}

interface Job { key: string; label: string; spec: Omit<LpData, 'page' | 'title'>; step: number; log: string; error?: string; done?: boolean }

export const LandingGenPanel: React.FC<{ confirmAction: (c: ConfirmConfig) => void }> = ({ confirmAction }) => {
  const { showToast } = useToast();
  const [pages, setPages] = useState<LpPage[] | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [form, setForm] = useState({ purpose: 'boundary-dispute', template: 'field-report', state: '', city: '', county: '', zip: '', toolSlug: '', notes: '', bulk: false, places: '' });
  const [editing, setEditing] = useState<string | null>(null);
  const running = useRef(false);
  const stopRef = useRef(false);

  const load = useCallback(async () => {
    try { const r = await lnd.list(); setPages(r.pages); setTools(r.tools); setLeads(r.leads); }
    catch (e: any) { showToast(e.message, 'error'); setPages([]); }
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  // The swarm runs here, one page at a time; each finished page is saved as a draft.
  useEffect(() => {
    if (running.current) return;
    const job = jobs.find(j => !j.done && !j.error);
    if (!job) return;
    running.current = true; stopRef.current = false;
    const patch = (p: Partial<Job>) => setJobs(list => list.map(j => (j.key === job.key ? { ...j, ...p } : j)));
    (async () => {
      try {
        const tool = tools.find(t => t.slug === job.spec.toolSlug);
        const res = await runSwarm({ purpose: job.spec.purpose, template: job.spec.template, geo: job.spec.geo, toolTitle: tool?.title, notes: job.spec.notes },
          (i, summary) => patch({ step: i + 1, log: `${AGENTS[i].label}: ${summary}` }), () => stopRef.current);
        const title = `${PURPOSES[job.spec.purpose].label} · ${res.page.facts?.place || placeLabel(job.spec.geo)}`;
        const base = slugify(res.slug || `${job.spec.purpose}-${job.spec.geo.city || job.spec.geo.county || job.spec.geo.zip || ''}-${job.spec.geo.state}`) || 'page';
        let saved: LpPage | null = null;
        for (let n = 1; n <= 9 && !saved; n++) {
          const slug = n === 1 ? base : `${base.slice(0, 36)}-${n}`;
          try { saved = await lnd.create('lp', slug, { ...job.spec, title, page: res.page }) as LpPage; }
          catch (e: any) { if (!/slug/i.test(e.message) || n === 9) throw e; }
        }
        setPages(p => [saved!, ...(p || [])]);
        patch({ done: true });
      } catch (e: any) {
        patch({ error: e.message });
        if (e.message !== 'Stopped') showToast(e.message, 'error');
      } finally { running.current = false; setJobs(j => [...j]); }
    })();
  }, [jobs, tools, showToast]);

  const generate = (e: React.FormEvent) => {
    e.preventDefault();
    const spec = { purpose: form.purpose, template: form.template, toolSlug: form.toolSlug, notes: form.notes };
    let geos: LpGeo[];
    if (form.bulk) {
      const { out, bad } = parsePlaces(form.places, form.state);
      if (bad.length) return showToast(`Add a state to: ${bad.slice(0, 3).join('; ')}`, 'error');
      if (!out.length) return showToast('Add at least one place.', 'error');
      geos = out.slice(0, 50);
    } else {
      if (!form.state) return showToast('Choose a state.', 'error');
      geos = [{ state: form.state, city: form.city.trim(), county: form.county.trim().replace(/\s+county$/i, ''), zip: /^\d{5}$/.test(form.zip) ? form.zip : '' }];
    }
    setJobs(j => [...j.filter(x => !x.done), ...geos.map(geo => ({ key: crypto.randomUUID(), label: `${PURPOSES[spec.purpose].label} · ${placeLabel(geo)}`, spec: { ...spec, geo }, step: 0, log: 'Waiting…' }))]);
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const purpose = PURPOSES[form.purpose];
  const editingPage = pages?.find(p => p.id === editing) || null;
  const active = jobs.filter(j => !j.done);

  return (
    <AdminPanel title="Landing pages">
      <form onSubmit={generate} className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-3">
          <label><span className={label}>Purpose</span>
            <select className={input} value={form.purpose} onChange={set('purpose')}>{Object.entries(PURPOSES).map(([id, p]) => <option key={id} value={id}>{p.label}</option>)}</select>
            <span className="block mt-1 text-xs text-gray-500">For {purpose.audience}.</span></label>
          <label><span className={label}>Featured tool (optional)</span>
            <select className={input} value={form.toolSlug} onChange={set('toolSlug')}>
              <option value="">None</option>
              {tools.map(t => <option key={t.id} value={t.slug}>{t.title} (/tool/{t.slug}{t.status !== 'published' ? ', draft' : ''})</option>)}
            </select></label>
        </div>

        <fieldset>
          <legend className={label}>Template</legend>
          <div className="grid sm:grid-cols-3 gap-3">
            {TEMPLATES.map(t => (
              <button key={t.id} type="button" onClick={() => setForm({ ...form, template: t.id })} aria-pressed={form.template === t.id}
                className={`text-left p-2.5 rounded-xl border transition-colors ${form.template === t.id ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-800 hover:border-gray-600'}`}>
                {SWATCH[t.id]}
                <p className="mt-2 text-sm font-bold text-white">{t.label}</p>
                <p className="text-xs text-gray-400">{t.blurb}</p>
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
              <select className={input} value={form.state} onChange={set('state')} aria-label="Default state"><option value="">Default state…</option>{US_STATES.map(s => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}</select>
              <textarea className={`${input} h-28 py-2`} value={form.places} onChange={set('places')} placeholder={'One per line, up to 50:\nDenver, CO\nElbert County, CO\n80202, CO'} />
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <select className={input} value={form.state} onChange={set('state')} aria-label="State"><option value="">State…</option>{US_STATES.map(s => <option key={s.abbr} value={s.abbr}>{s.name}</option>)}</select>
              <input className={input} value={form.city} onChange={set('city')} placeholder="City (optional)" aria-label="City" />
              <input className={input} value={form.county} onChange={set('county')} placeholder="County (optional)" aria-label="County" />
              <input className={input} value={form.zip} onChange={set('zip')} placeholder="ZIP (optional)" aria-label="ZIP" inputMode="numeric" maxLength={5} />
            </div>
          )}
        </fieldset>

        <label className="block"><span className={label}>Notes for the AI (optional)</span>
          <input className={input} value={form.notes} onChange={set('notes')} placeholder="e.g. mention HOA fence rules, aim at new-build neighborhoods" /></label>

        <button type="submit" className={`${btn} h-10 px-5 bg-brand-accent text-black inline-flex items-center gap-2`}><Sparkles className="w-4 h-4" />{form.bulk ? 'Generate pages' : 'Generate page'}</button>
      </form>

      {active.length > 0 && (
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
      )}

      <div className="mt-8 border-t border-gray-800 pt-6">
        {!pages ? <p className="text-sm text-gray-500">Loading…</p> : pages.length === 0 ? <p className="text-sm text-gray-500">No landing pages yet.</p> : (
          <ul className="space-y-2">
            {pages.map(p => {
              const n = leads.filter(l => l.kind === 'lp' && l.slug === p.slug).length;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setEditing(p.id)} className="w-full text-left rounded-xl border border-gray-800 bg-gray-900/40 hover:border-gray-600 p-4 flex flex-wrap items-center gap-3">
                    <span className="flex-1 min-w-[12rem]">
                      <span className="block font-bold text-white">{p.title || p.slug}</span>
                      <span className="block text-xs text-gray-400">/lp/{p.slug} · {TEMPLATES.find(t => t.id === p.template)?.label}{p.page.review ? ` · AI score ${p.page.review.score}/10` : ''} · {n} lead{n === 1 ? '' : 's'}</span>
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${p.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>{p.status}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingPage && (
        <PageEditor page={editingPage} tools={tools} onClose={() => setEditing(null)} confirmAction={confirmAction}
          onSaved={pg => setPages(list => (list || []).map(x => (x.id === pg.id ? pg : x)))}
          onDeleted={() => { setPages(list => (list || []).filter(x => x.id !== editingPage.id)); setEditing(null); }} />
      )}
    </AdminPanel>
  );
};

const dataOf = (p: LpPage): LpData => ({ title: p.title, purpose: p.purpose, geo: p.geo, template: p.template, toolSlug: p.toolSlug, notes: p.notes, page: p.page });

const PageEditor: React.FC<{ page: LpPage; tools: Tool[]; onClose: () => void; confirmAction: (c: ConfirmConfig) => void; onSaved: (p: LpPage) => void; onDeleted: () => void }> =
  ({ page, tools, onClose, confirmAction, onSaved, onDeleted }) => {
  const { showToast } = useToast();
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState('');
  const [f, setF] = useState({ slug: page.slug, title: page.title, template: page.template, toolSlug: page.toolSlug || '' });
  const [versions, setVersions] = useState<{ note: string; at: string }[] | null>(null);
  useEffect(() => setF({ slug: page.slug, title: page.title, template: page.template, toolSlug: page.toolSlug || '' }), [page]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); } };
  const save = (body: Parameters<typeof lnd.update>[1], msg = 'Saved') => run('save', async () => { onSaved(await lnd.update(page.id, body) as LpPage); setVersions(null); showToast(msg, 'success'); });
  const aiEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const ins = instruction.trim();
    if (!ins || !page.page.copy) return;
    run('ai', async () => {
      const r = await editCopy(page.page.copy!, page.page.facts, ins);
      onSaved(await lnd.update(page.id, { data: { ...dataOf(page), page: { ...page.page, copy: r.copy } }, note: `AI edit: ${ins}` }) as LpPage);
      setInstruction(''); setVersions(null); showToast(r.summary || 'Updated', 'success');
    });
  };
  const showVersions = () => run('versions', async () => setVersions((await lnd.versions(page.id)).versions));
  const restore = (i: number) => run('restore', async () => { onSaved(await lnd.update(page.id, { restore: i, note: 'Restored an earlier version' }) as LpPage); setVersions(null); showToast('Restored', 'success'); });

  const tool = tools.find(t => t.slug === f.toolSlug) || null;
  const preview: LpPage = { ...page, template: f.template };

  return (
    <div className="fixed inset-0 z-[55] bg-black/70 flex" role="dialog" aria-modal="true" aria-label={`Edit ${page.title}`}>
      <div className="m-auto w-full h-full md:h-[94vh] md:w-[96vw] max-w-[1500px] bg-gray-950 md:rounded-2xl border border-gray-800 flex flex-col md:flex-row overflow-hidden">
        <aside className="md:w-[22rem] shrink-0 border-b md:border-b-0 md:border-r border-gray-800 overflow-y-auto p-4 space-y-5 max-h-[45vh] md:max-h-none">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-white truncate">{page.title}</p>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
          </div>

          <form onSubmit={aiEdit} className="space-y-2">
            <span className={label}>Ask the AI editor</span>
            <textarea className={`${input} h-20 py-2`} value={instruction} onChange={e => setInstruction(e.target.value)} placeholder="e.g. make the headline more urgent, add a FAQ about HOA rules" />
            <button type="submit" disabled={busy === 'ai'} className={`${btn} bg-brand-accent text-black inline-flex items-center gap-1.5`}><Sparkles className="w-3.5 h-3.5" />{busy === 'ai' ? 'Editing…' : 'Apply'}</button>
          </form>

          <div className="space-y-3">
            <label className="block"><span className={label}>Template</span>
              <select className={input} value={f.template} onChange={e => setF({ ...f, template: e.target.value })}>{TEMPLATES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label>
            <label className="block"><span className={label}>Featured tool</span>
              <select className={input} value={f.toolSlug} onChange={e => setF({ ...f, toolSlug: e.target.value })}><option value="">None</option>{tools.map(t => <option key={t.id} value={t.slug}>{t.title}</option>)}</select></label>
            <label className="block"><span className={label}>Slug</span><div className="flex items-center gap-1"><span className="text-sm text-gray-500">/lp/</span><input className={input} value={f.slug} onChange={e => setF({ ...f, slug: slugify(e.target.value) })} /></div></label>
            <label className="block"><span className={label}>Admin title</span><input className={input} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
            <button type="button" disabled={busy === 'save'} onClick={() => save({ slug: f.slug, data: { ...dataOf(page), title: f.title, template: f.template, toolSlug: f.toolSlug }, note: 'Settings' })} className={`${btn} bg-gray-800 text-gray-100`}>Save settings</button>
          </div>

          {page.page.meta && (
            <div className="text-xs text-gray-400 space-y-1 border-t border-gray-800 pt-4">
              <p className="font-semibold text-gray-300">Search listing</p>
              <p className="text-sky-300">{page.page.meta.title}</p>
              <p>{page.page.meta.description}</p>
            </div>
          )}
          {!!page.page.issues?.length && (
            <div className="text-xs text-gray-400 border-t border-gray-800 pt-4">
              <p className="font-semibold text-gray-300 mb-1">Fact checker fixed</p>
              <ul className="list-disc pl-4 space-y-1">{page.page.issues.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}

          <div className="border-t border-gray-800 pt-4 space-y-2">
            <button type="button" onClick={showVersions} className={`${btn} bg-gray-800 text-gray-200 inline-flex items-center gap-1.5`}><History className="w-3.5 h-3.5" />Earlier versions</button>
            {versions && (versions.length === 0 ? <p className="text-xs text-gray-500">No earlier versions yet.</p> : (
              <ul className="space-y-1.5">
                {versions.map((v, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 text-xs">
                    <span className="text-gray-300"><span className="text-gray-500">{date(v.at)}</span><br />Before: {v.note}</span>
                    <button type="button" onClick={() => restore(i)} className="shrink-0 text-brand-accent hover:underline inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />Restore</button>
                  </li>
                ))}
              </ul>
            ))}
          </div>

          <div className="border-t border-gray-800 pt-4 flex flex-wrap gap-2">
            {page.status === 'published'
              ? <button type="button" onClick={() => save({ status: 'draft' }, 'Unpublished')} className={`${btn} bg-gray-800 text-gray-200`}>Unpublish</button>
              : <button type="button" onClick={() => save({ status: 'published' }, `Published at /lp/${page.slug}`)} className={`${btn} bg-emerald-600 text-white`}>Publish</button>}
            <a href={`#/lp/${page.slug}`} target="_blank" rel="noopener noreferrer" className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><ExternalLink className="w-3.5 h-3.5" />Open</a>
            <button type="button" onClick={() => navigator.clipboard.writeText(publicLink('lp', page.slug)).then(() => showToast('Public link copied', 'success'))} className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><Copy className="w-3.5 h-3.5" />Link</button>
            {page.status !== 'published' && <button type="button" onClick={() => confirmAction({ title: 'Delete this page?', message: 'The page and its versions are removed. Leads it collected are kept.', isDestructive: true, confirmLabel: 'Delete',
              onConfirm: async () => { try { await lnd.remove(page.id); onDeleted(); } catch (e: any) { showToast(e.message, 'error'); } } })} className={`${btn} bg-red-500/15 text-red-300`}>Delete</button>}
          </div>
        </aside>
        <div className="flex-1 min-h-0 overflow-y-auto bg-black">
          <LandingView page={preview} tool={tool} projectType="not_sure" ctaTarget="directory" signedIn onSignIn={() => {}} onContinue={() => {}} preview />
        </div>
      </div>
    </div>
  );
};
