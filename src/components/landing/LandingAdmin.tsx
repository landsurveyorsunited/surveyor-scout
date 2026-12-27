/* The admin bar on a live landing page: edit in place, rewrite or add sections, switch layout and look, regenerate,
   fact check, SEO panel, versions. Edits stay in a draft until "Publish changes"; visitors keep seeing the published page. */
import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Sparkles, RefreshCw, ShieldCheck, Search, History, Save, Upload, X, Check, RotateCcw, Settings2 } from 'lucide-react';
import { lnd, lpDataOf, type LpPage, type Tool, type Handoff } from '../../services/toolsService.ts';
import {
  view, draftOf, pageUrl, LAYOUTS, LOOKS, BLOCK_INFO, purposeOf, pageText, maxOverlap, qualityGate, headFor, blockId, recipeFor, localFactCount,
  type Block, type Facts, type Layout,
} from '../../services/lpBlocks.ts';
import { runSwarm, factCheck, editPage, writeBlock, needsCheck, AGENTS, type SwarmResult } from '../../services/lpSwarm.ts';
import { LandingView, type Editor } from './LandingView.tsx';
import { useLandingHead } from './useLandingHead.ts';
import { useToast } from '../Toast.tsx';

type W = ReturnType<typeof view>;
interface Props {
  item: LpPage; tool: Tool | null; signedIn: boolean;
  onSignIn: () => void; onContinue: (q: string, target: Handoff) => void; onGo: (path: string) => void; onItem: (p: LpPage) => void;
}

function setIn(obj: any, path: (string | number)[], value: unknown): any {
  if (!path.length) return value;
  const [k, ...rest] = path;
  const copy: any = Array.isArray(obj) ? [...obj] : { ...(obj || {}) };
  copy[k] = setIn(copy[k], rest, value);
  return copy;
}
const firstText = (b?: Block) => (b ? String(b.d.headline || b.d.title || b.d.q || b.d.items?.[0]?.title || b.d.items?.[0]?.q || '').slice(0, 90) : '');
const field = 'h-8 px-2 rounded-md bg-gray-900 border border-gray-700 text-xs text-white outline-none focus:border-sky-400';
const barBtn = 'h-8 px-2.5 rounded-md text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40';

export const LandingAdmin: React.FC<Props> = ({ item, tool, signedIn, onSignIn, onContinue, onGo, onItem }) => {
  const { showToast } = useToast();
  const P = purposeOf(item.purpose);
  const saved = useMemo(() => view(item, true), [item]);
  const [w, setW] = useState<W>(saved);
  useEffect(() => setW(saved), [saved]);
  const [editOn, setEditOn] = useState(() => /[?&]edit=1\b/.test(window.location.hash + window.location.search));
  const [busy, setBusy] = useState<string | null>(null);
  const [panel, setPanel] = useState<'seo' | 'versions' | null>(null);
  const [instruction, setInstruction] = useState('');
  const [regen, setRegen] = useState<{ step: number; log: string } | null>(null);
  const [compare, setCompare] = useState<{ next: SwarmResult; pick: Record<string, boolean>; meta: boolean } | null>(null);
  const [versions, setVersions] = useState<{ note: string; at: string }[] | null>(null);
  const [siblings, setSiblings] = useState<{ text: string; facts?: Facts }[] | null>(null);

  const toDraft = (x: W) => draftOf(x, item.page);
  const dirty = JSON.stringify(toDraft(w)) !== JSON.stringify(toDraft(saved));
  const pending = dirty || !!item.draft;
  const blocks = w.page.blocks || [];

  useEffect(() => {
    let live = true;
    lnd.list().then(r => live && setSiblings(r.pages.filter(p => p.id !== item.id && p.purpose === item.purpose && p.geo.state === item.geo.state)
      .map(p => { const v = view(p); return { text: pageText(v.page.blocks || []), facts: v.page.facts }; }))).catch(() => live && setSiblings([]));
    return () => { live = false; };
  }, [item.id, item.purpose, item.geo.state]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const uniqueness = useMemo(() => (siblings?.length ? maxOverlap(pageText(blocks), w.page.facts, siblings) : null), [siblings, blocks, w.page.facts]);
  const gate = qualityGate({ page: w.page, reviewer: w.reviewer }, uniqueness);
  useLandingHead({ slug: item.slug, purpose: item.purpose, page: w.page, geoOpts: w.geoOpts, reviewer: w.reviewer, updatedAt: item.at });

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e: any) { showToast(e?.message || String(e), 'error'); } finally { setBusy(null); }
  };
  const setBlocks = (fn: (bs: Block[]) => Block[], uncheck = false) =>
    setW(x => ({ ...x, page: { ...x.page, blocks: fn(x.page.blocks || []), ...(uncheck ? { checked: false } : {}) } }));
  const fill = async (b: Block, instruction?: string) => {
    const d = await writeBlock(b.type, { purpose: item.purpose, facts: w.page.facts, blocks, instruction, current: b.d });
    setBlocks(bs => bs.map(x => (x.id === b.id ? { ...x, d } : x)), true);
  };

  const editor: Editor = {
    busy,
    set: (id, path, value) => setBlocks(bs => bs.map(b => (b.id === id ? { ...b, d: setIn(b.d, path, value) } : b)), typeof value === 'string' && needsCheck(value, w.page.facts)),
    move: (id, dir) => setBlocks(bs => { const i = bs.findIndex(b => b.id === id), j = i + dir; if (i < 0 || j < 0 || j >= bs.length) return bs; const c = [...bs]; [c[i], c[j]] = [c[j], c[i]]; return c; }),
    toggle: id => setBlocks(bs => bs.map(b => (b.id === id ? { ...b, hidden: !b.hidden } : b))),
    remove: id => setBlocks(bs => bs.filter(b => b.id !== id)),
    rewrite: id => {
      const b = blocks.find(x => x.id === id);
      if (!b) return;
      const ins = window.prompt(`How should the AI rewrite "${BLOCK_INFO[b.type].label}"? Leave blank for a fresh take.`, '');
      if (ins === null) return;
      run(id, () => fill(b, ins.trim() || undefined));
    },
    add: (type, at) => {
      const b: Block = { id: blockId(), type, d: type === 'resources' ? { title: '', items: [] } : {} };
      setBlocks(bs => [...bs.slice(0, at), b, ...bs.slice(at)]);
      if (Object.keys(BLOCK_INFO[type].shape).length && type !== 'resources') run(b.id, () => fill(b));
    },
  };

  const changeLayout = (layout: Layout) => {
    const recipe = recipeFor(layout, P.audience).filter(t => t !== 'tool' || item.toolSlug);
    const pool = [...blocks];
    const next: Block[] = [], fresh: Block[] = [];
    for (const t of recipe) {
      const i = pool.findIndex(b => b.type === t);
      if (i >= 0) next.push({ ...pool.splice(i, 1)[0], hidden: false });
      else { const b: Block = { id: blockId(), type: t, d: t === 'resources' ? { title: '', items: [] } : {} }; next.push(b); fresh.push(b); }
    }
    const rest = pool.map(b => ({ ...b, hidden: true }));
    setW(x => ({ ...x, layout, page: { ...x.page, blocks: [...next, ...rest] } }));
    const toWrite = fresh.filter(b => Object.keys(BLOCK_INFO[b.type].shape).length && b.type !== 'resources');
    if (toWrite.length) run('layout', async () => {
      for (const b of toWrite) {
        const d = await writeBlock(b.type, { purpose: item.purpose, facts: w.page.facts, blocks: next });
        setBlocks(bs => bs.map(x => (x.id === b.id ? { ...x, d } : x)), true);
      }
    });
    if (rest.length) showToast(`${rest.length} section${rest.length === 1 ? '' : 's'} not in this layout ${rest.length === 1 ? 'is' : 'are'} hidden at the bottom.`, 'info');
  };

  const aiEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const ins = instruction.trim();
    if (!ins) return;
    run('ai', async () => {
      const r = await editPage(blocks, w.page.facts, item.purpose, ins);
      setBlocks(() => r.blocks, true);
      setInstruction('');
      showToast(r.summary || 'Updated. Review it, then save.', 'success');
    });
  };
  const regenerate = () => run('regen', async () => {
    setRegen({ step: 0, log: 'Starting…' });
    try {
      const next = await runSwarm({ purpose: item.purpose, layout: w.layout, template: w.template, geo: item.geo, toolTitle: tool?.title, notes: item.notes, siblings: siblings || [] },
        (i, log) => setRegen({ step: i + 1, log: `${AGENTS[i].label}: ${log}` }), () => false);
      setCompare({ next, meta: true, pick: Object.fromEntries((next.page.blocks || []).map(b => [b.id, true])) });
    } finally { setRegen(null); }
  });
  const acceptRegen = () => {
    if (!compare) return;
    const nb = compare.next.page.blocks || [];
    const all = nb.every(b => compare.pick[b.id]);
    const merged = [...blocks];
    for (const b of nb) {
      if (!compare.pick[b.id]) continue;
      const i = merged.findIndex(x => x.type === b.type);
      if (i >= 0) merged[i] = { ...b, id: merged[i].id, hidden: merged[i].hidden, d: b.type === 'resources' ? merged[i].d : b.d };
      else merged.push(b);
    }
    setW(x => ({
      ...x,
      page: {
        ...x.page, ...compare.next.page, blocks: merged, meta: compare.meta ? compare.next.page.meta : x.page.meta,
        checked: all ? true : !!x.page.checked && !!compare.next.page.checked,
      },
    }));
    setCompare(null);
    showToast('Applied. Save the draft or publish when you are happy.', 'success');
  };
  const runFactCheck = () => run('fact', async () => {
    const r = await factCheck(blocks, w.page.facts, item.purpose);
    setW(x => ({ ...x, page: { ...x.page, blocks: r.blocks, checked: true, issues: r.issues } }));
    showToast(r.issues.length ? `Fact check fixed ${r.issues.length} thing${r.issues.length === 1 ? '' : 's'}.` : 'Fact check passed.', 'success');
  });

  const persist = (key: string, body: Parameters<typeof lnd.update>[1], msg: string) =>
    run(key, async () => {
      try { onItem(await lnd.update(item.id, body) as LpPage); }
      catch (e: any) { throw /too large/i.test(e?.message || '') ? new Error('This page is too long to save. Remove some sections (hidden ones still count), then try again.') : e; }
      setVersions(null); showToast(msg, 'success');
    });
  const saveDraft = () => persist('save', { data: { ...lpDataOf(item), draft: toDraft(w) }, note: 'Draft saved' }, 'Draft saved. Visitors still see the published page.');
  const discard = () => { if (window.confirm('Discard all unpublished changes?')) persist('save', { data: { ...lpDataOf(item), draft: null }, note: 'Discarded draft' }, 'Draft discarded'); };
  const publish = () => {
    if (!gate.ok) { setPanel('seo'); showToast(`Not ready: ${gate.checks.find(c => !c.ok)!.label}.`, 'error'); return; }
    const d = toDraft(w);
    persist('publish', { status: 'published', data: { ...lpDataOf(item), page: { ...w.page, copy: undefined }, template: d.template, layout: d.layout, geoOpts: d.geoOpts, reviewer: d.reviewer, draft: null }, note: 'Published changes' },
      item.status === 'published' ? 'Changes published' : 'Page published');
  };

  const fits = (Object.keys(LAYOUTS) as Layout[]).filter(l => LAYOUTS[l].for.includes(P.audience));
  const meta = w.page.meta || { title: '', description: '', keywords: [] };
  const setMeta = (k: 'title' | 'description', v: string) => setW(x => ({ ...x, page: { ...x.page, meta: { ...meta, [k]: v } } }));
  const setGeo = (k: string, v: unknown) => setW(x => ({ ...x, geoOpts: { ...x.geoOpts, [k]: v } }));
  const words = pageText(blocks.filter(b => !b.hidden)).split(/\s+/).filter(Boolean).length;
  const ld = useMemo(() => JSON.stringify(headFor({ url: pageUrl(item.slug, item.geo), purpose: item.purpose, page: w.page, geoOpts: w.geoOpts, reviewer: w.reviewer, updatedAt: item.at }).ld, null, 2), [item, w]);

  return (
    <div className="pb-40">
      <LandingView slug={item.slug} purpose={item.purpose} page={w.page} template={w.template} layout={w.layout} reviewer={w.reviewer} updatedAt={item.at}
        tool={tool} signedIn={signedIn} onSignIn={onSignIn} onContinue={onContinue} onGo={onGo} editor={editOn ? editor : null} />

      {panel && (
        <aside className="fixed right-0 top-0 bottom-28 z-[60] w-full sm:w-[26rem] bg-gray-950 border-l border-gray-800 text-gray-200 overflow-y-auto p-4 space-y-5 shadow-2xl" aria-label={panel === 'seo' ? 'SEO and publishing' : 'Versions'}>
          <div className="flex items-center justify-between"><p className="font-bold text-white">{panel === 'seo' ? 'SEO and publishing' : 'Earlier versions'}</p>
            <button type="button" onClick={() => setPanel(null)} aria-label="Close" className="p-1 text-gray-400 hover:text-white"><X className="w-5 h-5" /></button></div>
          {panel === 'versions' ? (
            !versions ? <p className="text-sm text-gray-500">Loading…</p> : !versions.length ? <p className="text-sm text-gray-500">No earlier versions yet.</p> : (
              <ul className="space-y-2">{versions.map((v, i) => (
                <li key={i} className="flex items-start justify-between gap-2 text-xs">
                  <span><span className="text-gray-500">{new Date(v.at).toLocaleString()}</span><br />Before: {v.note}</span>
                  <button type="button" disabled={!!busy} onClick={() => window.confirm('Restore this version? It replaces the published page and clears any draft.') && persist('restore', { restore: i, note: 'Restored an earlier version' }, 'Restored')} className="shrink-0 text-sky-400 hover:underline inline-flex items-center gap-1"><RotateCcw className="w-3 h-3" />Restore</button>
                </li>))}</ul>
            )
          ) : (
            <>
              <section className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Ready to publish?</p>
                <ul className="space-y-1.5 text-sm">{gate.checks.map(c => (
                  <li key={c.label} className="flex items-start gap-2">{c.ok ? <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /> : <X className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
                    <span>{c.label}{c.detail ? <span className="text-gray-500"> · {c.detail}</span> : null}</span></li>))}</ul>
                {!w.page.checked && <button type="button" disabled={!!busy} onClick={runFactCheck} className={`${barBtn} bg-gray-800 text-gray-100`}><ShieldCheck className="w-3.5 h-3.5" />{busy === 'fact' ? 'Checking…' : 'Run fact check'}</button>}
              </section>
              <section className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Search listing</p>
                <div className="rounded-lg bg-white p-3 text-left">
                  <p className="text-xs text-[#202124] truncate">{pageUrl(item.slug, item.geo)}</p>
                  <p className="text-[#1a0dab] text-lg leading-snug">{meta.title || 'No title'}</p>
                  <p className="text-sm text-[#4d5156] line-clamp-2">{meta.description}</p>
                </div>
                <label className="block text-xs text-gray-400">Title <span className={meta.title.length > 60 ? 'text-amber-400' : ''}>({meta.title.length}/60)</span>
                  <input className={`${field} w-full mt-1`} value={meta.title} onChange={e => setMeta('title', e.target.value.slice(0, 80))} /></label>
                <label className="block text-xs text-gray-400">Description <span className={meta.description.length > 160 || meta.description.length < 120 ? 'text-amber-400' : ''}>({meta.description.length}/160)</span>
                  <textarea className={`${field} w-full mt-1 h-20 py-1.5`} value={meta.description} onChange={e => setMeta('description', e.target.value.slice(0, 200))} /></label>
              </section>
              <section className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Reviewer and place</p>
                <label className="block text-xs text-gray-400">Reviewed by (licensed surveyor's name and license, shown on the page)
                  <input className={`${field} w-full mt-1`} value={w.reviewer} onChange={e => setW(x => ({ ...x, reviewer: e.target.value.slice(0, 120) }))} placeholder="e.g. Jane Doe, PLS #12345" /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-xs text-gray-400">Service radius
                    <select className={`${field} w-full mt-1`} value={w.geoOpts.radiusMi} onChange={e => setGeo('radiusMi', Number(e.target.value))}>
                      {[0, 5, 10, 25, 50].map(n => <option key={n} value={n}>{n ? `${n} miles` : 'Just this place'}</option>)}</select></label>
                  <label className="block text-xs text-gray-400">Wikidata ID
                    <input className={`${field} w-full mt-1`} value={w.geoOpts.wikidata} onChange={e => setGeo('wikidata', e.target.value.trim().toUpperCase().replace(/[^Q0-9]/g, '').slice(0, 12))} placeholder="Q16554" /></label>
                </div>
                <label className="flex items-center gap-2 text-xs text-gray-300"><input type="checkbox" checked={w.geoOpts.coords} onChange={e => setGeo('coords', e.target.checked)} />Publish coordinates (ICBM, geo.position, GeoCoordinates)</label>
                <p className="text-xs text-gray-500">{w.page.facts?.regionCode ? `geo.region ${w.page.facts.regionCode}` : 'No region'}{w.page.facts?.lat != null ? ` · ${w.page.facts.lat.toFixed(3)}, ${w.page.facts.lng!.toFixed(3)}` : ' · no coordinates found'}{w.page.facts?.surveySystem ? ` · ${w.page.facts.surveySystem.replace(/ \(.*\)$/, '')}` : ''}</p>
              </section>
              <section className="space-y-1 text-xs text-gray-400">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Page</p>
                <p>{words} words · {localFactCount(w.page.facts, blocks)} local facts · {uniqueness == null ? 'no sibling pages' : `${Math.round(uniqueness * 100)}% shared with closest sibling`}{w.page.review ? ` · AI score ${w.page.review.score}/10` : ''}</p>
                {!!w.page.questions?.length && <details><summary className="cursor-pointer text-gray-300">Questions this page answers</summary><ul className="mt-1 list-disc pl-4">{w.page.questions.map((q, i) => <li key={i}>{q}</li>)}</ul></details>}
                {!!w.page.issues?.length && <details><summary className="cursor-pointer text-gray-300">Fact checker fixed</summary><ul className="mt-1 list-disc pl-4">{w.page.issues.map((q, i) => <li key={i}>{q}</li>)}</ul></details>}
                <details><summary className="cursor-pointer text-gray-300">Structured data (JSON-LD)</summary><pre className="mt-1 p-2 rounded bg-black text-[10px] leading-snug overflow-x-auto max-h-80">{ld}</pre></details>
                <p className="pt-1 text-gray-500">Search engines that don't run JavaScript, and AI crawlers, can't read these tags until pages are served from your own domain.</p>
              </section>
            </>
          )}
        </aside>
      )}

      {compare && (
        <div className="fixed inset-0 z-[70] bg-black/70 flex p-3" role="dialog" aria-modal="true" aria-label="Compare regenerated page">
          <div className="m-auto w-full max-w-3xl max-h-full overflow-y-auto rounded-2xl bg-gray-950 border border-gray-800 p-5 text-gray-200">
            <p className="text-lg font-bold text-white">Pick what to keep from the new version</p>
            <p className="text-sm text-gray-400">Checked sections replace the current ones. Nothing is saved until you save or publish.</p>
            <ul className="mt-4 divide-y divide-gray-800">
              <li className="py-3"><label className="flex gap-3 items-start text-sm"><input type="checkbox" className="mt-1" checked={compare.meta} onChange={e => setCompare({ ...compare, meta: e.target.checked })} />
                <span className="flex-1 grid sm:grid-cols-2 gap-3"><span><span className="block text-xs text-gray-500">Search title now</span>{w.page.meta?.title || '—'}</span><span><span className="block text-xs text-emerald-400">New</span>{compare.next.page.meta?.title}</span></span></label></li>
              {(compare.next.page.blocks || []).map(b => (
                <li key={b.id} className="py-3"><label className="flex gap-3 items-start text-sm"><input type="checkbox" className="mt-1" checked={!!compare.pick[b.id]} onChange={e => setCompare({ ...compare, pick: { ...compare.pick, [b.id]: e.target.checked } })} />
                  <span className="flex-1"><span className="block font-bold text-white">{BLOCK_INFO[b.type].label}</span>
                    <span className="grid sm:grid-cols-2 gap-3 mt-1"><span><span className="block text-xs text-gray-500">Now</span>{firstText(blocks.find(x => x.type === b.type)) || '—'}</span><span><span className="block text-xs text-emerald-400">New</span>{firstText(b) || '(live data)'}</span></span></span></label></li>
              ))}
            </ul>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setCompare(null)} className={`${barBtn} h-10 px-4 bg-gray-800 text-gray-200`}>Keep current</button>
              <button type="button" onClick={acceptRegen} className={`${barBtn} h-10 px-4 bg-sky-600 text-white`}>Use checked sections</button>
            </div>
          </div>
        </div>
      )}

      <div className="fixed bottom-0 inset-x-0 z-[65] bg-gray-950/95 backdrop-blur border-t border-gray-800 text-gray-200">
        {regen && <div className="px-4 py-1.5 text-xs text-sky-300 border-b border-gray-800 truncate" aria-live="polite">Regenerating ({regen.step}/{AGENTS.length}) · {regen.log}</div>}
        <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
          <span className={`shrink-0 px-2 py-1 rounded-full text-[11px] font-bold ${item.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>{item.status}</span>
          {pending && <span className="shrink-0 text-[11px] text-amber-300">{dirty ? 'Unsaved changes' : 'Unpublished draft'}</span>}
          <button type="button" onClick={() => setEditOn(v => !v)} aria-pressed={editOn} className={`${barBtn} ${editOn ? 'bg-sky-600 text-white' : 'bg-gray-800 text-gray-100'}`}><Pencil className="w-3.5 h-3.5" />{editOn ? 'Editing' : 'Edit'}</button>
          <label className="sr-only" htmlFor="lp-layout">Layout</label>
          <select id="lp-layout" className={field} value={w.layout} disabled={!!busy} onChange={e => changeLayout(e.target.value as Layout)}>
            {fits.map(l => <option key={l} value={l}>{LAYOUTS[l].label}</option>)}{!fits.includes(w.layout) && <option value={w.layout}>{LAYOUTS[w.layout].label}</option>}</select>
          <label className="sr-only" htmlFor="lp-look">Look</label>
          <select id="lp-look" className={field} value={w.template} onChange={e => setW(x => ({ ...x, template: e.target.value }))}>{LOOKS.map(l => <option key={l.id} value={l.id}>{l.label}</option>)}</select>
          <form onSubmit={aiEdit} className="flex items-center gap-1 shrink-0">
            <input className={`${field} w-56`} value={instruction} onChange={e => setInstruction(e.target.value)} placeholder="Ask the AI: make it more urgent…" aria-label="Instruction for the AI editor" />
            <button type="submit" disabled={!!busy || !instruction.trim()} className={`${barBtn} bg-gray-800 text-gray-100`}><Sparkles className={`w-3.5 h-3.5 ${busy === 'ai' ? 'animate-spin' : ''}`} />Apply</button>
          </form>
          <button type="button" disabled={!!busy} onClick={regenerate} className={`${barBtn} bg-gray-800 text-gray-100`}><RefreshCw className={`w-3.5 h-3.5 ${busy === 'regen' ? 'animate-spin' : ''}`} />Regenerate</button>
          <button type="button" disabled={!!busy} onClick={runFactCheck} className={`${barBtn} ${w.page.checked ? 'bg-gray-800 text-gray-100' : 'bg-amber-500/20 text-amber-200'}`}><ShieldCheck className="w-3.5 h-3.5" />{busy === 'fact' ? 'Checking…' : w.page.checked ? 'Checked' : 'Fact check'}</button>
          <button type="button" onClick={() => setPanel(p => (p === 'seo' ? null : 'seo'))} className={`${barBtn} ${gate.ok ? 'bg-gray-800 text-gray-100' : 'bg-gray-800 text-amber-200'}`}><Search className="w-3.5 h-3.5" />SEO {gate.checks.filter(c => c.ok).length}/{gate.checks.length}</button>
          <button type="button" onClick={() => { setPanel(p => (p === 'versions' ? null : 'versions')); lnd.versions(item.id).then(r => setVersions(r.versions)).catch(e => showToast(e.message, 'error')); }} className={`${barBtn} bg-gray-800 text-gray-100`}><History className="w-3.5 h-3.5" />Versions</button>
          <a href="#/admin" className={`${barBtn} bg-gray-800 text-gray-100`}><Settings2 className="w-3.5 h-3.5" />Admin</a>
          <span className="flex-1" />
          {item.draft && !dirty && <button type="button" disabled={!!busy} onClick={discard} className={`${barBtn} bg-gray-800 text-gray-300`}>Discard draft</button>}
          <button type="button" disabled={!!busy || !dirty} onClick={saveDraft} className={`${barBtn} bg-gray-800 text-gray-100`}><Save className="w-3.5 h-3.5" />{busy === 'save' ? 'Saving…' : 'Save draft'}</button>
          {item.status === 'published' && !pending
            ? <button type="button" disabled={!!busy} onClick={() => persist('publish', { status: 'draft' }, 'Unpublished')} className={`${barBtn} bg-gray-800 text-gray-100`}>Unpublish</button>
            : <button type="button" disabled={!!busy} onClick={publish} title={gate.ok ? '' : 'Open SEO to see what is missing'} className={`${barBtn} ${gate.ok ? 'bg-emerald-600 text-white' : 'bg-emerald-600/30 text-emerald-100'}`}><Upload className="w-3.5 h-3.5" />{busy === 'publish' ? 'Publishing…' : item.status === 'published' ? 'Publish changes' : 'Publish'}</button>}
        </div>
      </div>
    </div>
  );
};
