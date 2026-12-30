import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Copy, RefreshCw, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { AdminPanel, ConfirmConfig } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, phoneText } from './ResponsiveTable.tsx';
import { lnd, lookUpWebsimProject, toolData, publicLink, slugify, SUGGESTED_TOOLS, Tool, ResolvedProject, LeadRow, ToolRole } from '../../services/toolsService.ts';

const input = `w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none ${phoneText}`;
const btn = `h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50 ${tap}`;
const label = 'block text-xs font-semibold text-gray-400 mb-1';

const ROLES: { id: ToolRole; label: string; hint: string }[] = [
  { id: 'tool', label: 'Tool', hint: 'Just the project, full width.' },
  { id: 'landing', label: 'Landing page (lead generator)', hint: 'Headline, the project, then a lead form.' },
  { id: 'gateway', label: 'Gateway to the app', hint: 'A landing page that hands visitors into the app, filtered to their area, after they send a lead.' },
];
const PROJECT_TYPES = [
  ['boundary', 'Find or mark property lines'], ['fence', 'Fence, wall or addition'], ['purchase', 'Buy, sell or refinance'], ['build', 'Build or permit (plot/site plan)'],
  ['flood', 'Flood / elevation certificate'], ['split', 'Split or subdivide land'], ['dispute', 'Boundary disagreement'], ['commercial', 'Commercial / ALTA'],
  ['topo', 'Topographic'], ['construction', 'Construction staking'], ['not_sure', 'Not sure yet'],
];
const HANDOFFS = [['directory', 'Directory, filtered to their area'], ['find', 'Find-a-surveyor flow'], ['jobs', 'Jobs']];
const date = (iso: string) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const Segmented = <T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) => (
  <div role="tablist" className="inline-flex p-1 rounded-lg bg-gray-900 border border-gray-800">
    {options.map(o => (
      <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
        className={`px-3 h-8 rounded-md text-xs font-bold ${tap} ${value === o.id ? 'bg-brand-accent text-black' : 'text-gray-400 hover:text-white'}`}>{o.label}</button>
    ))}
  </div>
);

const BRIDGE = `// In the Websim project. Only does something when it runs inside the app.
const inScout = window.parent !== window;
const scout = (msg) => inScout && window.parent.postMessage({ source: 'scout-bridge', ...msg }, '*');

// Send visitors on to Surveyor Scout (gateway tools).
function scoutHandoff(areaOrZip) { scout({ type: 'handoff', q: areaOrZip }); }

// Hide the app's loading spinner as soon as the tool can be used.
scout({ type: 'ready' });

// Optional, with "Size the frame to the project" on: report the page height.
// Size the page by its content, not 100vh, or it can never shrink.
new ResizeObserver(() => scout({ type: 'resize', height: document.documentElement.scrollHeight }))
  .observe(document.documentElement);`;

export const ToolsPanel: React.FC<{ confirmAction: (c: ConfirmConfig) => void }> = ({ confirmAction }) => {
  const { showToast } = useToast();
  const [section, setSection] = useState<'tools' | 'leads'>('tools');
  const [tools, setTools] = useState<Tool[] | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [on, setOn] = useState(true);
  const [url, setUrl] = useState('');
  const [resolved, setResolved] = useState<ResolvedProject | null>(null);
  const [draft, setDraft] = useState({ slug: '', title: '', role: 'landing' as ToolRole, page: '' });
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { const r = await lnd.list(); setTools(r.tools); setLeads(r.leads); setOn(r.on); }
    catch (e: any) { showToast(e.message, 'error'); setTools([]); }
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  const lookUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setBusy('resolve'); setResolved(null);
    try {
      const p = await lookUpWebsimProject(url.trim());
      setResolved(p);
      setDraft({ slug: p.suggestedSlug, title: p.title, role: 'landing', page: '' });
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };

  const add = async () => {
    if (!resolved) return;
    setBusy('add');
    try {
      const t = await lnd.create('tool', draft.slug, toolData(resolved, { title: draft.title, role: draft.role, settings: { page: draft.page, headline: draft.title } })) as Tool;
      setTools(l => [t, ...(l || [])]); setResolved(null); setUrl(''); setOpen(t.id);
      showToast(`Added /tool/${t.slug} as a draft`, 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };

  const addSuggested = async (s: typeof SUGGESTED_TOOLS[number]) => {
    setBusy(s.slug);
    try {
      const p = await lookUpWebsimProject(s.url);
      const t = await lnd.create('tool', s.slug, toolData(p, s.data)) as Tool;
      setTools(l => [t, ...(l || [])]); setOpen(t.id);
      showToast(`Added /tool/${t.slug} as a draft`, 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };

  const toggleOn = async () => {
    try { await lnd.setOn(!on); setOn(!on); showToast(!on ? 'Tools and landing pages are visible to visitors' : 'All tools and landing pages are hidden from visitors', 'success'); }
    catch (e: any) { showToast(e.message, 'error'); }
  };

  const resync = async () => {
    setBusy('resync');
    try {
      const { tools: r } = await lnd.resync();
      const updated = r.filter(x => x.updated).length, newer = r.filter(x => !x.updated && x.latestVersion > x.version).length, gone = r.filter(x => x.unavailable).length, failed = r.filter(x => x.error).length;
      showToast([updated && `${updated} auto-updated`, newer && `${newer} with a newer version`, gone && `${gone} unavailable`, failed && `${failed} not reached`].filter(Boolean).join(' · ') || 'All tools are up to date', gone || failed ? 'error' : 'success');
      await load();
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(''); }
  };
  const suggestions = tools ? SUGGESTED_TOOLS.filter(s => !tools.some(t => t.sourceUrl === s.url || t.slug === s.slug)) : [];
  const leadCount = (slug: string) => leads.filter(l => l.kind === 'tool' && l.slug === slug).length;

  return (
    <AdminPanel title="Tools" actions={
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy === 'resync'} onClick={resync} title="Ask Websim for each tool's latest version" className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}>
          <RefreshCw className={`w-3.5 h-3.5 ${busy === 'resync' ? 'animate-spin' : ''}`} />{busy === 'resync' ? 'Checking…' : 'Resync all'}</button>
        <button type="button" onClick={toggleOn} title="Master switch for every public tool and landing page"
          className={`${btn} border ${on ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>{on ? 'Public: on' : 'Public: off'}</button>
        <Segmented value={section} onChange={setSection} options={[{ id: 'tools', label: 'Tools' }, { id: 'leads', label: `Leads${leads.length ? ` (${leads.length})` : ''}` }]} />
      </div>
    }>
      {section === 'leads' ? <LeadsList leads={leads} /> : (
        <div className="space-y-6">
          <form onSubmit={lookUp} className="flex flex-col sm:flex-row gap-2">
            <input className={input} value={url} onChange={e => setUrl(e.target.value)} placeholder="Paste a Websim link: websim.com/@user/project or websim.com/p/…" aria-label="Websim project link" />
            <button type="submit" disabled={busy === 'resolve'} className={`${btn} h-10 bg-brand-accent text-black shrink-0`}>{busy === 'resolve' ? 'Looking up…' : 'Look up'}</button>
          </form>

          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-400">Suggested:</span>
              {suggestions.map(s => (
                <button key={s.slug} type="button" disabled={!!busy} onClick={() => addSuggested(s)} className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-100`}>
                  <Plus className="w-3.5 h-3.5" />{busy === s.slug ? 'Adding…' : `${s.data.title} → /tool/${s.slug}`}
                </button>
              ))}
            </div>
          )}

          {resolved && (
            <div className="rounded-xl border border-brand-accent/40 bg-brand-accent/5 p-4 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold text-white">{resolved.title}</p>
                <p className="text-xs text-gray-400">{resolved.owner ? `@${resolved.owner} · ` : ''}v{resolved.version} · {resolved.fileCount} files{resolved.hasServer ? ' · has its own backend' : ''}</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label><span className={label}>Slug</span>
                  <div className="flex items-center gap-1"><span className="text-sm text-gray-500">/tool/</span><input className={input} value={draft.slug} onChange={e => setDraft({ ...draft, slug: slugify(e.target.value) })} /></div></label>
                <label><span className={label}>Title</span><input className={input} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
                <label><span className={label}>Role</span>
                  <select className={input} value={draft.role} onChange={e => setDraft({ ...draft, role: e.target.value as ToolRole })}>{ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
                  <span className="block mt-1 text-xs text-gray-500">{ROLES.find(r => r.id === draft.role)?.hint}</span></label>
                {resolved.htmlPages.length > 1 && (
                  <label><span className={label}>Start page</span>
                    <select className={input} value={draft.page} onChange={e => setDraft({ ...draft, page: e.target.value })}>
                      <option value="">{resolved.entry} (default)</option>
                      {resolved.htmlPages.filter(p => p !== resolved.entry).map(p => <option key={p} value={p}>{p}</option>)}
                    </select></label>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={add} disabled={busy === 'add' || draft.slug.length < 2} className={`${btn} bg-brand-accent text-black`}>{busy === 'add' ? 'Adding…' : 'Add as draft'}</button>
                <button type="button" onClick={() => setResolved(null)} className={`${btn} bg-gray-800 text-gray-200`}>Cancel</button>
              </div>
            </div>
          )}

          {!tools ? <p className="text-gray-500 text-sm">Loading…</p> : tools.length === 0 ? <p className="text-gray-500 text-sm">No tools yet.</p> : (
            <ul className="space-y-3">
              {tools.map(t => <ToolRow key={t.id} tool={t} leads={leadCount(t.slug)} open={open === t.id} onToggle={() => setOpen(open === t.id ? null : t.id)}
                onSaved={n => setTools(l => (l || []).map(x => (x.id === n.id ? n : x)))} onDeleted={() => setTools(l => (l || []).filter(x => x.id !== t.id))} confirmAction={confirmAction} />)}
            </ul>
          )}

          <details className="rounded-lg border border-gray-800 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-gray-300">Let a project talk to the app</summary>
            <p className="mt-2 text-xs text-gray-400">Add this to the Websim project. Gateway tools call <code>scoutHandoff('80202')</code> when the visitor is done, and the app opens the directory for that area. <code>ready</code> clears the loading spinner; <code>resize</code> only counts when the tool's frame sizing is set to follow the project.</p>
            <pre className="mt-3 p-3 rounded-lg bg-gray-950 border border-gray-800 text-xs text-gray-300 overflow-x-auto">{BRIDGE}</pre>
            <button type="button" onClick={() => navigator.clipboard.writeText(BRIDGE).then(() => showToast('Copied', 'success'))} className={`${btn} mt-2 bg-gray-800 text-gray-200`}>Copy</button>
          </details>
        </div>
      )}
    </AdminPanel>
  );
};

const ToolRow: React.FC<{ tool: Tool; leads: number; open: boolean; onToggle: () => void; onSaved: (t: Tool) => void; onDeleted: () => void; confirmAction: (c: ConfirmConfig) => void }> =
  ({ tool, leads, open, onToggle, onSaved, onDeleted, confirmAction }) => {
  const { showToast } = useToast();
  const init = () => ({ slug: tool.slug, title: tool.title, description: tool.description, role: tool.role, version: tool.version, ...tool.settings });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const [latest, setLatest] = useState(tool.info?.latestVersion || tool.version);
  const [lastNote, setLastNote] = useState('');
  useEffect(() => { setF(init()); setLatest(tool.info?.latestVersion || tool.version); }, [tool]); // eslint-disable-line react-hooks/exhaustive-deps
  // The newest history entry, so an automatic update can be undone in one click.
  useEffect(() => { if (open) lnd.versions(tool.id).then(r => setLastNote(r.versions[0]?.note || '')).catch(() => {}); }, [open, tool]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); try { await fn(); } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); } };
  const save = () => run(async () => {
    const { slug, title, description, role, version, ...settings } = f;
    const data = { ...tool, title, description, role, version: Number(version) || tool.version, settings: { ...settings, height: Number(settings.height) || 820 } };
    for (const k of ['id', 'slug', 'status', 'at'] as const) delete (data as any)[k];
    onSaved(await lnd.update(tool.id, { slug, data, note: 'Settings' }) as Tool);
    showToast('Saved', 'success');
  });
  const setStatus = (status: 'draft' | 'published') => run(async () => {
    onSaved(await lnd.update(tool.id, { status }) as Tool);
    showToast(status === 'published' ? `Published at /tool/${tool.slug}` : 'Unpublished', 'success');
  });
  const check = () => run(async () => {
    const p = await lookUpWebsimProject(tool.sourceUrl || `https://websim.com/p/${tool.projectId}`);
    setLatest(p.latestVersion);
    showToast(p.latestVersion > Number(f.version) ? `Version ${p.latestVersion} is available` : 'Up to date', 'success');
  });
  const setAuto = (autoUpdate: boolean) => run(async () => {
    const data = { ...tool, autoUpdate };
    for (const k of ['id', 'slug', 'status', 'at'] as const) delete (data as any)[k];
    onSaved(await lnd.update(tool.id, { data, note: autoUpdate ? 'Auto-update on' : 'Auto-update off' }) as Tool);
  });
  const rollBack = () => confirmAction({
    title: `Undo "${lastNote}"?`, message: `/tool/${tool.slug} goes back to the version it used before. Auto-update turns off so the same version isn't applied again; turn it back on once the project is fixed.`, confirmLabel: 'Roll back',
    onConfirm: async () => {
      try {
        const back = await lnd.update(tool.id, { restore: 0, note: `Rolled back: ${lastNote}` }) as Tool;
        const data = { ...back, autoUpdate: false };
        for (const k of ['id', 'slug', 'status', 'at'] as const) delete (data as any)[k];
        onSaved(await lnd.update(tool.id, { data, note: 'Auto-update off after rollback' }) as Tool);
        showToast('Rolled back; auto-update is off', 'success');
      } catch (e: any) { showToast(e.message, 'error'); }
    },
  });
  const ago = (iso?: string) => { if (!iso) return ''; const h = Math.round((Date.now() - Date.parse(iso)) / 36e5); return h < 1 ? 'checked just now' : h < 48 ? `checked ${h}h ago` : `checked ${Math.round(h / 24)}d ago`; };
  const del = () => confirmAction({
    title: `Delete /tool/${tool.slug}?`, message: 'The tool is removed. Leads it collected are kept.', isDestructive: true, confirmLabel: 'Delete',
    onConfirm: async () => { try { await lnd.remove(tool.id); onDeleted(); showToast('Deleted', 'success'); } catch (e: any) { showToast(e.message, 'error'); } },
  });
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <li className="rounded-xl border border-gray-800 bg-gray-900/40">
      <div className="p-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onToggle} className="flex-1 min-w-[12rem] text-left" aria-expanded={open}>
          <p className="font-bold text-white flex items-center gap-2">{tool.title}{open ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}</p>
          <p className="text-xs text-gray-400 mt-0.5">/tool/{tool.slug} · {ROLES.find(r => r.id === tool.role)?.label} · v{tool.version}{latest > tool.version ? ` (v${latest} available)` : ''}{tool.autoUpdate ? ' · auto-update' : ''}{tool.info?.checkedAt ? ` · ${ago(tool.info.checkedAt)}` : ''} · {leads} lead{leads === 1 ? '' : 's'}</p>
        </button>
        {tool.info?.unavailable && <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-red-500/20 text-red-300" title="The Websim project is private or deleted">Source unavailable</span>}
        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${tool.status === 'published' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-gray-700 text-gray-200'}`}>{tool.status}</span>
        <a href={`#/tool/${tool.slug}`} target="_blank" rel="noopener noreferrer" className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><ExternalLink className="w-3.5 h-3.5" />Open</a>
        {tool.status === 'published'
          ? <button type="button" disabled={busy} onClick={() => setStatus('draft')} className={`${btn} bg-gray-800 text-gray-200`}>Unpublish</button>
          : <button type="button" disabled={busy} onClick={() => setStatus('published')} className={`${btn} bg-brand-accent text-black`}>Publish</button>}
      </div>
      {open && (
        <div className="border-t border-gray-800 p-4 space-y-4">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label><span className={label}>Slug</span><div className="flex items-center gap-1"><span className="text-sm text-gray-500">/tool/</span><input className={input} value={f.slug} onChange={e => setF({ ...f, slug: slugify(e.target.value) })} /></div>
              {f.slug !== tool.slug && <span className="block mt-1 text-xs text-gray-500">The old link will redirect here.</span>}</label>
            <label><span className={label}>Title</span><input className={input} value={f.title} onChange={set('title')} /></label>
            <label><span className={label}>Pinned version</span>
              <div className="flex gap-2"><input className={input} type="number" min={1} value={f.version} onChange={set('version')} />
                <button type="button" onClick={check} disabled={busy} className={`${btn} h-10 bg-gray-800 text-gray-200 shrink-0`} title="Check Websim for a newer version" aria-label="Check for a newer version"><RefreshCw className="w-3.5 h-3.5" /></button></div>
              {latest > Number(f.version) && <button type="button" onClick={() => setF({ ...f, version: latest })} className="mt-1 text-xs text-brand-accent hover:underline">Use v{latest}</button>}</label>
            <label><span className={label}>Role</span>
              <select className={input} value={f.role} onChange={set('role')}>{ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
            <label><span className={label}>Frame height (px)</span><input className={input} type="number" min={400} max={2000} value={f.height} onChange={set('height')} disabled={f.role === 'tool'} />
              <span className="block mt-1 text-xs text-gray-500">{f.role === 'tool' ? 'Tool pages fill the screen.' : 'Never taller than the screen; 70% of it on phones.'}</span></label>
            <label><span className={label}>On phones</span>
              <select className={input} value={f.mobile || 'fullscreen'} onChange={set('mobile')} disabled={f.role === 'tool'}>
                <option value="fullscreen">Card that opens it full screen (best for maps)</option>
                <option value="inline">Embedded in the page</option>
              </select></label>
            <label><span className={label}>Frame sizing</span>
              <select className={input} value={f.autoHeight ? 'auto' : 'fixed'} onChange={e => setF({ ...f, autoHeight: e.target.value === 'auto' })} disabled={f.role === 'tool'}>
                <option value="fixed">Fixed height</option>
                <option value="auto">Follow the project (needs the resize bridge)</option>
              </select></label>
            {(tool.info?.htmlPages?.length || 0) > 1 && (
              <label><span className={label}>Start page</span>
                <select className={input} value={f.page} onChange={set('page')}><option value="">{tool.info?.entry || 'index.html'} (default)</option>
                  {tool.info!.htmlPages!.filter(p => p !== tool.info?.entry).map(p => <option key={p} value={p}>{p}</option>)}</select></label>
            )}
            {f.role !== 'tool' && <>
              <label className="sm:col-span-2 lg:col-span-3"><span className={label}>Headline</span><input className={input} value={f.headline} onChange={set('headline')} placeholder={tool.title} /></label>
              <label className="sm:col-span-2 lg:col-span-3"><span className={label}>Subhead</span><input className={input} value={f.subhead} onChange={set('subhead')} placeholder={tool.description} /></label>
              <label><span className={label}>Lead form heading</span><input className={input} value={f.cta} onChange={set('cta')} placeholder="Want a licensed surveyor to confirm it?" /></label>
              <label><span className={label}>Leads are for</span>
                <select className={input} value={f.projectType} onChange={set('projectType')}>{PROJECT_TYPES.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
              <label><span className={label}>Hand visitors off to</span>
                <select className={input} value={f.handoff} onChange={set('handoff')}>{HANDOFFS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label>
            </>}
          </div>
          <DevicePreview tool={tool} />
          <div className="flex flex-wrap items-center gap-3 text-sm text-gray-300">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!tool.autoUpdate} disabled={busy} onChange={e => setAuto(e.target.checked)} />
              Update automatically when the Websim project publishes a new version</label>
            {/^Auto-updated/.test(lastNote) && <button type="button" disabled={busy} onClick={rollBack} className="text-xs text-brand-accent hover:underline">Roll back ({lastNote})</button>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={save} className={`${btn} bg-brand-accent text-black`}>Save</button>
            <button type="button" onClick={() => navigator.clipboard.writeText(publicLink('tool', tool.slug)).then(() => showToast('Public link copied', 'success'))} className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><Copy className="w-3.5 h-3.5" />Copy public link</button>
            {tool.sourceUrl && <a href={tool.sourceUrl} target="_blank" rel="noopener noreferrer" className={`${btn} inline-flex items-center gap-1 bg-gray-800 text-gray-200`}><ExternalLink className="w-3.5 h-3.5" />Source project</a>}
            {tool.status !== 'published' && <button type="button" onClick={del} className={`${btn} bg-red-500/15 text-red-300 ml-auto`}>Delete</button>}
          </div>
        </div>
      )}
    </li>
  );
};

const DEVICES = [{ id: 'phone', label: 'Phone', w: 390, h: 844 }, { id: 'tablet', label: 'Tablet', w: 768, h: 1024 }, { id: 'desktop', label: 'Desktop', w: 1280, h: 800 }] as const;

/** The live tool page at a real device size, scaled to fit, so you can check it scrolls and fits before visitors do. */
const DevicePreview: React.FC<{ tool: Tool }> = ({ tool }) => {
  const [device, setDevice] = useState<(typeof DEVICES)[number]['id'] | ''>('');
  const [width, setWidth] = useState(0);
  const box = useCallback((el: HTMLDivElement | null) => { if (el) setWidth(el.clientWidth); }, []);
  const d = DEVICES.find(x => x.id === device);
  const scale = d && width ? Math.min(1, width / d.w, 560 / d.h) : 1;
  const url = `${window.location.origin}${window.location.pathname}#/tool/${tool.slug}`;
  return (
    <div ref={box}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-gray-400">Preview</span>
        {DEVICES.map(x => (
          <button key={x.id} type="button" onClick={() => setDevice(device === x.id ? '' : x.id)} aria-pressed={device === x.id}
            className={`${btn} ${device === x.id ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-200'}`}>{x.label}</button>
        ))}
        {d && <span className="text-xs text-gray-500">Saved settings · {d.w}×{d.h}</span>}
      </div>
      {d && (
        <div className="mt-3 rounded-xl border border-gray-700 overflow-hidden bg-black" style={{ width: d.w * scale, height: d.h * scale }}>
          <iframe key={device} title={`${tool.title} on a ${d.label.toLowerCase()}`} src={url} className="border-0 origin-top-left"
            style={{ width: d.w, height: d.h, transform: `scale(${scale})` }} />
        </div>
      )}
    </div>
  );
};

const LeadsList: React.FC<{ leads: LeadRow[] }> = ({ leads }) => {
  if (!leads.length) return <p className="text-gray-500 text-sm">No leads yet. Leads from published tools and landing pages show up here.</p>;
  return (
    <ul className="divide-y divide-gray-800">
      {leads.map(l => (
        <li key={l.id} className="py-3 grid sm:grid-cols-[1fr_1fr_auto] gap-2 text-sm">
          <div>
            <p className="font-semibold text-white">{l.contact.name}</p>
            <p className="text-gray-400 break-all">{[l.contact.email, l.contact.phone].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="text-gray-300">
            <p>{PROJECT_TYPES.find(([id]) => id === l.projectType)?.[1] || l.projectType} · {[l.site.city, l.site.zip, l.site.state].filter(Boolean).join(', ')}</p>
            <p className="text-xs text-gray-500">From /{l.kind}/{l.slug}{l.utm && Object.keys(l.utm).length ? ` · ${Object.entries(l.utm).map(([k, v]) => `${k}=${v}`).join(' ')}` : ''}</p>
            {l.message && <p className="text-xs text-gray-400 mt-1 line-clamp-2">{l.message}</p>}
          </div>
          <div className="text-xs sm:text-right">
            <p className="text-gray-400">{date(l.at)}</p>
            <p className={l.scout ? 'text-emerald-300' : 'text-gray-500'}>{l.scout ? `Sent to firms · ${l.scout}` : l.signedIn ? 'Saved' : 'Saved (signed out)'}</p>
          </div>
        </li>
      ))}
    </ul>
  );
};
