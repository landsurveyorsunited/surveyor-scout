import { ImportHealth } from './ImportHealth.tsx';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../services/api.ts';
import { loadCompanies } from '../../services/database.ts';
import { AdminPanel } from '../AdminDashboard.tsx';
import { useToast } from '../Toast.tsx';
import { tap, cardActions, CardFields, CardField } from './ResponsiveTable.tsx';

/** The OPML file of job feeds shipped with the project. */
const OPML_PATH = './uploads/Land-Surveying-Jobs-Expanded.opml';

interface Source {
  id: string; name: string; group: string; url: string; htmlUrl: string; note: string; kind: 'jobs' | 'articles' | 'link';
  enabled: boolean; status: string; lastFetchedAt: string | null; lastError: string | null; itemCount: number;
}
interface ReportItem {
  id: string; source: string; title: string; link: string; decision: string; reason: string | null; action?: string;
  company: string; city: string; state: string; matchWhy: string;
}
interface Report {
  batch: { id: string; dryRun: boolean; status: string; createdAt: string };
  counts: Record<string, number>;
  skippedReasons: Record<string, number>;
  items: ReportItem[];
}
interface Batch { id: string; dryRun: boolean; status: string; createdAt: string; committedAt?: string; undoneAt?: string; username: string; imported: number; total: number; undoReport: any }
interface QueueRow { id: string; jobTitle: string; link: string; source: string; extractedName: string; state: string; score: number; candidate: { id: string; name: string; city: string; state: string } | null }
interface Settings { usOnly: boolean; includeGis: boolean; includeCivil: boolean; includeGovernment: boolean; maxAgeDays: number; autoRefresh: boolean }

const ACTION_LABEL: Record<string, string> = { attach: 'Add to existing firm', create: 'New firm', unlisted: 'Unlisted employer', review: 'Needs review' };
const btn = 'h-9 max-md:h-11 px-3 rounded-lg text-xs max-md:text-sm font-bold disabled:opacity-50';
const linkTap = `${tap} max-md:inline-flex max-md:items-center`;
const where = (it: ReportItem) => [it.city, it.state].filter(Boolean).join(', ') || '—';
const resultCell = (it: ReportItem) => it.decision === 'skipped' ? <span className="text-gray-400">{it.reason}</span> : it.decision === 'review' ? <span className="text-amber-300">Needs review</span> : <span>{ACTION_LABEL[it.action || ''] || it.action}{it.matchWhy ? ` (${it.matchWhy})` : ''}</span>;

/** Parses the OPML in the browser (DOMParser) into the flat list the server stores. */
function parseOpml(text: string) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  const out: any[] = [];
  doc.querySelectorAll('body > outline').forEach((group) => {
    const kids = group.querySelectorAll(':scope > outline');
    kids.forEach((o) => out.push({
      name: o.getAttribute('text') || o.getAttribute('title') || '',
      group: group.getAttribute('text') || '',
      url: o.getAttribute('xmlUrl') || o.getAttribute('url') || '',
      type: o.getAttribute('type') || '',
      htmlUrl: o.getAttribute('htmlUrl') || '',
      description: o.getAttribute('description') || '',
    }));
  });
  return out;
}

export const ImportsPanel: React.FC<{ confirmAction: (config: any) => void; onDataChange?: () => void }> = ({ confirmAction, onDataChange }) => {
  const { showToast } = useToast();
  const [sources, setSources] = useState<Source[] | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [showAllSources, setShowAllSources] = useState(false);
  const [itemFilter, setItemFilter] = useState<'publish' | 'skipped' | 'all'>('publish');

  const refresh = useCallback(async () => {
    const [s, b, q, st] = await Promise.all([
      api<{ sources: Source[] }>('/api/imports/sources'),
      api<{ batches: Batch[] }>('/api/imports/batches'),
      api<{ queue: QueueRow[] }>('/api/imports/review'),
      api<{ settings: Settings }>('/api/imports/settings'),
    ]);
    setSources(s.sources); setBatches(b.batches); setQueue(q.queue); setSettings(st.settings);
    return b.batches;
  }, []);

  useEffect(() => {
    refresh().then((b) => {
      // Re-open an unfinished preview so nothing gets lost when the panel is closed mid-way.
      const open = b.find((x) => x.status === 'preview');
      if (open) api<Report>(`/api/imports/batches/${open.id}`).then(setReport).catch(() => {});
    }).catch((e) => showToast(e.message || 'Could not load imports.', 'error'));
  }, [refresh, showToast]);

  const loadOpml = async () => {
    setBusy(true);
    try {
      const text = await (await fetch(OPML_PATH)).text();
      const list = parseOpml(text);
      const res = await api<{ added: number }>('/api/imports/sources', { body: { sources: list } });
      showToast(`${res.added} sources added from the OPML file (${list.length} entries).`, 'success');
      await refresh();
    } catch (e: any) {
      showToast(e.message || 'Could not read the OPML file.', 'error');
    } finally { setBusy(false); }
  };

  const toggleSource = async (s: Source) => {
    try {
      await api(`/api/imports/sources/${s.id}`, { method: 'PATCH', body: { enabled: !s.enabled } });
      setSources((prev) => prev?.map((x) => (x.id === s.id ? { ...x, enabled: !s.enabled, status: !s.enabled ? 'Ready' : 'Switched off' } : x)) || null);
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  /** Classifies every pending post of a batch, then shows its report. */
  const processBatch = async (batchId: string) => {
    let remaining = 1;
    let done = 0;
    while (remaining > 0) {
      const r = await api<{ processed: number; remaining: number }>('/api/imports/process', { body: { batchId, limit: 5 } });
      done += r.processed; remaining = r.remaining;
      setProgress(`Checking posts… ${done} done, ${remaining} to go`);
      if (!r.processed) break;
    }
    setReport(await api<Report>(`/api/imports/batches/${batchId}`));
  };

  const [links, setLinks] = useState('');
  const linkList = useMemo(() => [...new Set(links.split(/[\s,]+/).filter((u) => /^https?:\/\/\S+\.\S+/i.test(u)))], [links]);
  /** Single job pages (any site) go through the same preview → import; their employers are matched or added to the directory. */
  const runLinks = async () => {
    if (!linkList.length) return;
    setBusy(true); setReport(null);
    try {
      const { batchId } = await api<{ batchId: string }>('/api/imports/batches', { body: { dryRun: true } });
      const results: { url: string; status: string; error?: string }[] = [];
      for (let i = 0; i < linkList.length; i += 10) {
        setProgress(`Reading job pages ${i + 1}–${Math.min(i + 10, linkList.length)} of ${linkList.length}`);
        const r = await api<{ results: typeof results }>('/api/imports/links', { body: { batchId, urls: linkList.slice(i, i + 10) } });
        results.push(...r.results);
      }
      await processBatch(batchId);
      const failed = results.filter((r) => r.status === 'error');
      const dupes = results.filter((r) => r.status === 'duplicate').length;
      // Leave only the links that need another look in the box.
      setLinks(failed.map((r) => r.url).join('\n'));
      if (failed.length) showToast(`${failed.length} link${failed.length === 1 ? '' : 's'} couldn't be read (${failed[0].error}). Left in the box.`, 'info');
      if (dupes) showToast(`${dupes} link${dupes === 1 ? ' was' : 's were'} imported before and skipped.`, 'info');
      await refresh();
    } catch (e: any) {
      showToast(e.message || 'Could not read those links.', 'error');
    } finally { setBusy(false); setProgress(''); }
  };

  const runPreview = async () => {
    const active = (sources || []).filter((s) => s.enabled && s.kind === 'jobs');
    if (!active.length) { showToast('Switch on at least one feed first.', 'info'); return; }
    setBusy(true); setReport(null);
    try {
      const { batchId } = await api<{ batchId: string }>('/api/imports/batches', { body: { dryRun: true } });
      let failed = 0;
      for (let i = 0; i < active.length; i++) {
        setProgress(`Reading feed ${i + 1} of ${active.length}: ${active[i].name}`);
        const r = await api<{ error?: string }>('/api/imports/fetch', { body: { batchId, sourceId: active[i].id } }).catch(() => ({ error: 'failed' }));
        if (r.error) failed++;
      }
      await processBatch(batchId);
      if (failed) showToast(`${failed} feed(s) could not be read; see Sources.`, 'info');
      await refresh();
    } catch (e: any) {
      showToast(e.message || 'Preview failed.', 'error');
    } finally { setBusy(false); setProgress(''); }
  };

  const commit = async () => {
    if (!report) return;
    setBusy(true);
    try {
      let remaining = 1; let done = 0; let held = 0;
      while (remaining > 0) {
        const r = await api<{ committed: number; held?: number; remaining: number }>('/api/imports/commit', { body: { batchId: report.batch.id, limit: 5 } });
        done += r.committed; held += r.held || 0; remaining = r.remaining;
        setProgress(`Checking… ${done} published, ${held} sent to review, ${remaining} to go`);
        if (!r.committed && !r.held) break;
      }
      // Roles that don't meet the publication rules wait in Admin → Role review with their reasons.
      showToast(`Published ${done} role${done === 1 ? '' : 's'}; ${held} sent to Role review.`, 'success');
      onDataChange?.();
      setReport(null);
      await Promise.all([refresh(), loadCompanies(true)]);
    } catch (e: any) {
      showToast(e.message || 'Import failed.', 'error');
    } finally { setBusy(false); setProgress(''); }
  };

  const discard = async () => {
    if (!report) return;
    await api(`/api/imports/batches/${report.batch.id}/discard`, { method: 'POST' }).catch(() => {});
    setReport(null);
    await refresh();
  };

  const undo = (b: Batch) => confirmAction({
    title: 'Undo this import?',
    message: 'Removes the jobs and new firms this import added, except any that someone has since claimed, edited, applied to or reviewed. Existing firms are not touched.',
    isDestructive: true,
    onConfirm: async () => {
      try {
        const r = await api<any>(`/api/imports/batches/${b.id}/undo`, { method: 'POST' });
        showToast(`Removed ${r.jobsRemoved} jobs and ${r.firmsRemoved} firms. Kept ${r.jobsKept} jobs and ${r.firmsKept} firms that people had used.`, 'success');
        onDataChange?.();
        await Promise.all([refresh(), loadCompanies(true)]);
      } catch (e: any) { showToast(e.message, 'error'); }
    },
  });

  const decide = async (row: QueueRow, action: 'merge' | 'create' | 'skip') => {
    try {
      await api(`/api/imports/review/${row.id}`, { body: { action, companyId: row.candidate?.id } });
      setQueue((q) => q.filter((x) => x.id !== row.id));
      if (report) setReport(await api<Report>(`/api/imports/batches/${report.batch.id}`));
      loadCompanies(true);
      onDataChange?.();
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const saveSetting = async (patch: Partial<Settings>) => {
    try {
      const r = await api<{ settings: Settings }>('/api/imports/settings', { method: 'PUT', body: patch });
      setSettings(r.settings);
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const shownSources = useMemo(() => {
    const list = sources || [];
    return showAllSources ? list : list.filter((s) => s.enabled || s.lastError);
  }, [sources, showAllSources]);

  const shownItems = useMemo(() => {
    if (!report) return [];
    if (itemFilter === 'all') return report.items;
    if (itemFilter === 'skipped') return report.items.filter((i) => i.decision === 'skipped');
    return report.items.filter((i) => i.decision === 'ready' || i.decision === 'review' || i.decision === 'imported');
  }, [report, itemFilter]);

  if (!sources) return <AdminPanel title="Job imports"><p className="text-sm text-gray-400" role="status">Loading…</p></AdminPanel>;

  return (
    <AdminPanel title="Job imports">
      <ImportHealth />
      {progress && <p className="mb-4 text-sm text-brand-accent" role="status">{progress}</p>}

      {sources.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-300">Load the job feeds listed in <code className="text-gray-200">Land-Surveying-Jobs-Expanded.opml</code>. Nothing is imported until you preview and approve.</p>
          <button onClick={loadOpml} disabled={busy} className={`${btn} bg-brand-accent text-black`}>Load sources from the OPML file</button>
        </div>
      ) : (
        <>
          {/* 1. Preview & import */}
          <section className="mb-8">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <h4 className="text-sm font-bold text-gray-200 mr-auto">Preview & import</h4>
              {!report && <button onClick={runPreview} disabled={busy} className={`${btn} bg-brand-accent text-black`}>Run preview ({sources.filter((s) => s.enabled && s.kind === 'jobs').length} feeds)</button>}
            </div>
            {!report && <p className="text-xs text-gray-400">A preview reads every switched-on feed and shows exactly what would be added. The directory and Jobs Board don't change until you press Import.</p>}
            {!report && (
              <div className="mt-4 rounded-lg border border-gray-800 bg-gray-900/40 p-3 space-y-2">
                <label htmlFor="import-links" className="block text-xs font-bold text-gray-200">Import from job links</label>
                <textarea id="import-links" value={links} onChange={(e) => setLinks(e.target.value)} rows={3}
                  placeholder={'One job page per line, from any site:\nhttps://www.indeed.com/viewjob?jk=…\nhttps://firm.com/careers/party-chief'}
                  className="w-full bg-gray-950 border border-gray-700 rounded-lg p-2 text-base md:text-xs text-white focus:border-brand-accent outline-none resize-y" />
                <div className="flex flex-wrap md:flex-nowrap items-center gap-3">
                  <button onClick={runLinks} disabled={busy || !linkList.length} className={`${btn} bg-gray-200 text-black`}>
                    Preview {linkList.length || ''} link{linkList.length === 1 ? '' : 's'}
                  </button>
                  <p className="text-xs text-gray-400">The employer named in each post is matched to the directory or added as a new firm.</p>
                </div>
              </div>
            )}
            {report && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-2 text-center">
                  {[
                    ['Jobs to publish', (report.counts.ready || 0) + (report.counts.review || 0)],
                    ['Existing firms', report.counts.attach || 0],
                    ['New firms', report.counts.newFirms || 0],
                    ['Need review', report.counts.review || 0],
                    ['Skipped', report.counts.skipped || 0],
                  ].map(([label, n]) => (
                    <div key={label as string} className="rounded-lg border border-gray-800 bg-gray-900/60 p-2">
                      <p className="text-lg font-black text-white tabular-nums">{n as number}</p>
                      <p className="text-xs text-gray-400">{label}</p>
                    </div>
                  ))}
                </div>
                {Object.keys(report.skippedReasons).length > 0 && (
                  <p className="text-xs text-gray-400">Skipped: {Object.entries(report.skippedReasons).map(([r, n]) => `${r} (${n})`).join(' · ')}</p>
                )}
                <div className="flex gap-2 text-xs" role="tablist">
                  {(['publish', 'skipped', 'all'] as const).map((f) => (
                    <button key={f} onClick={() => setItemFilter(f)} aria-pressed={itemFilter === f} className={`px-2.5 py-1 ${tap} max-md:flex-1 rounded-md ${itemFilter === f ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
                      {f === 'publish' ? 'To publish' : f === 'skipped' ? 'Skipped' : 'Everything'}
                    </button>
                  ))}
                </div>
                <div className="max-h-80 overflow-y-auto rounded-lg border border-gray-800">
                  <table className="hidden md:table w-full text-xs text-left text-gray-300">
                    <thead className="bg-gray-900 text-gray-400 sticky top-0"><tr><th className="px-3 py-2">Job</th><th className="px-3 py-2">Employer</th><th className="px-3 py-2">Where</th><th className="px-3 py-2">Result</th></tr></thead>
                    <tbody>
                      {shownItems.map((it) => (
                        <tr key={it.id} className="border-t border-gray-800 align-top">
                          <td className="px-3 py-2"><a href={it.link} target="_blank" rel="noopener noreferrer" className="text-white hover:underline">{it.title}</a><p className="text-gray-400">{it.source}</p></td>
                          <td className="px-3 py-2">{it.company || <span className="text-gray-400">not named</span>}</td>
                          <td className="px-3 py-2 whitespace-nowrap">{where(it)}</td>
                          <td className="px-3 py-2">{resultCell(it)}</td>
                        </tr>
                      ))}
                      {!shownItems.length && <tr><td colSpan={4} className="px-3 py-4 text-gray-400">Nothing here.</td></tr>}
                    </tbody>
                  </table>
                  <ul className="md:hidden divide-y divide-gray-800 text-xs text-gray-300">
                    {shownItems.map((it) => (
                      <li key={it.id} className="p-3 space-y-1.5">
                        <a href={it.link} target="_blank" rel="noopener noreferrer" className="block text-sm font-semibold text-white hover:underline break-words">{it.title}</a>
                        <CardFields>
                          <CardField label="Source">{it.source}</CardField>
                          <CardField label="Employer">{it.company || <span className="text-gray-400">not named</span>}</CardField>
                          <CardField label="Where">{where(it)}</CardField>
                          <CardField label="Result">{resultCell(it)}</CardField>
                        </CardFields>
                      </li>
                    ))}
                    {!shownItems.length && <li className="px-3 py-4 text-gray-400">Nothing here.</li>}
                  </ul>
                </div>
                <div className={`flex flex-wrap gap-2 ${cardActions}`}>
                  <button onClick={commit} disabled={busy || !report.counts.ready} className={`${btn} bg-emerald-600 text-white`}>Import {report.counts.ready || 0} jobs</button>
                  <button onClick={discard} disabled={busy} className={`${btn} bg-gray-700 text-white`}>Discard preview</button>
                </div>
                {(report.counts.review || 0) > 0 && <p className="text-xs text-amber-300">Jobs that need review are published once you decide below.</p>}
              </div>
            )}
          </section>

          {/* 2. Review queue */}
          {queue.length > 0 && (
            <section className="mb-8">
              <h4 className="text-sm font-bold text-gray-200 mb-2">Possible matches to review ({queue.length})</h4>
              <ul className="space-y-2">
                {queue.map((q) => (
                  <li key={q.id} className="rounded-lg border border-gray-800 bg-gray-900/60 p-3 text-xs space-y-2">
                    <p className="text-gray-300"><a href={q.link} target="_blank" rel="noopener noreferrer" className="text-white font-semibold hover:underline">{q.jobTitle}</a> · {q.source}</p>
                    <div className="grid sm:grid-cols-2 gap-2">
                      <div><p className="text-gray-400">Employer in the post</p><p className="text-white">{q.extractedName} {q.state && `· ${q.state}`}</p></div>
                      <div><p className="text-gray-400">Closest firm in the directory ({Math.round(q.score * 100)}% name match)</p><p className="text-white">{q.candidate ? `${q.candidate.name} · ${[q.candidate.city, q.candidate.state].filter(Boolean).join(', ')}` : '—'}</p></div>
                    </div>
                    <div className={`flex flex-wrap gap-2 ${cardActions}`}>
                      {q.candidate && <button onClick={() => decide(q, 'merge')} className={`${btn} bg-blue-600 text-white`}>Same firm: add job to it</button>}
                      <button onClick={() => decide(q, 'create')} className={`${btn} bg-gray-700 text-white`}>Different firm: create new</button>
                      <button onClick={() => decide(q, 'skip')} className={`${btn} text-gray-400 hover:text-white`}>Skip job</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 3. History */}
          {batches.some((b) => b.status !== 'discarded') && (
            <section className="mb-8">
              <h4 className="text-sm font-bold text-gray-200 mb-2">Import history</h4>
              <ul className="divide-y divide-gray-800 text-xs">
                {batches.filter((b) => b.status !== 'discarded').map((b) => (
                  <li key={b.id} className="py-2 flex flex-wrap items-center gap-2">
                    <span className="text-gray-300 tabular-nums">{new Date(b.createdAt).toLocaleString()}</span>
                    <span className="text-gray-400">{b.status === 'auto' ? 'Automatic refresh' : b.status === 'preview' ? 'Preview (not imported)' : b.status === 'undone' ? 'Undone' : `By @${b.username}`}</span>
                    <span className="text-gray-300 tabular-nums">{b.imported} published of {b.total} read</span>
                    {b.undoneAt && <span className="text-gray-400">removed {b.undoReport?.jobsRemoved ?? 0} jobs, {b.undoReport?.firmsRemoved ?? 0} firms</span>}
                    {!b.undoneAt && b.imported > 0 && <button onClick={() => undo(b)} className={`ml-auto text-red-300 hover:underline ${linkTap} max-md:px-2`}>Undo</button>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 4. Sources */}
          <section className="mb-8">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <h4 className="text-sm font-bold text-gray-200 mr-auto max-md:basis-full">Sources ({sources.filter((s) => s.enabled).length} on, {sources.length} total)</h4>
              <button onClick={() => setShowAllSources((v) => !v)} className={`text-xs text-brand-accent hover:underline ${linkTap}`}>{showAllSources ? 'Show switched-on only' : 'Show all sources'}</button>
              <button onClick={loadOpml} disabled={busy} className={`text-xs text-gray-400 hover:text-white ${linkTap} max-md:px-2`}>Reload OPML</button>
            </div>
            <ul className="divide-y divide-gray-800 text-xs max-h-96 overflow-y-auto">
              {shownSources.map((s) => (
                <li key={s.id} className="py-2 flex items-start gap-3">
                  {s.kind === 'link' ? (
                    <span className="mt-0.5 w-9 text-center text-gray-400" title="Web page, no feed">—</span>
                  ) : (
                    <button onClick={() => toggleSource(s)} role="switch" aria-checked={s.enabled} aria-label={`${s.enabled ? 'Switch off' : 'Switch on'} ${s.name}`}
                      className={`mt-0.5 w-9 h-5 rounded-full relative shrink-0 transition-colors max-md:before:absolute max-md:before:-inset-3 max-md:before:content-[''] ${s.enabled ? 'bg-emerald-500' : 'bg-gray-600'}`}>
                      <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${s.enabled ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-gray-200 truncate">{s.name}</p>
                    <p className="text-gray-400 truncate">
                      {s.status}{s.lastError ? ` · ${s.lastError}` : ''}{s.lastFetchedAt ? ` · read ${new Date(s.lastFetchedAt).toLocaleDateString()} (${s.itemCount} posts)` : ''}
                    </p>
                    {s.kind === 'link' && s.note && <p className="text-gray-400">{s.note} {s.htmlUrl && <a href={s.htmlUrl} target="_blank" rel="noopener noreferrer" className={`text-blue-400 hover:underline ${linkTap}`}>Open site</a>}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 5. Settings */}
          {settings && (
            <section>
              <h4 className="text-sm font-bold text-gray-200 mb-2">Settings</h4>
              <div className="grid sm:grid-cols-2 gap-2 text-xs text-gray-300">
                {([
                  ['usOnly', 'US jobs only'],
                  ['includeGis', 'Include GIS, LiDAR and photogrammetry'],
                  ['includeCivil', 'Include civil engineering / quantity surveying'],
                  ['includeGovernment', 'Include government employers'],
                  ['autoRefresh', 'Stage refreshed feeds automatically (review and approve before publishing)'],
                ] as const).map(([k, label]) => (
                  <label key={k} className={`flex items-center gap-2 ${tap}`}>
                    <input type="checkbox" checked={!!settings[k]} onChange={(e) => saveSetting({ [k]: e.target.checked })} className="accent-amber-500" />
                    {label}
                  </label>
                ))}
                <label className={`flex items-center gap-2 ${tap}`}>
                  Skip posts older than
                  <input type="number" min={7} max={365} value={settings.maxAgeDays} onChange={(e) => setSettings({ ...settings, maxAgeDays: Number(e.target.value) })}
                    onBlur={() => saveSetting({ maxAgeDays: settings.maxAgeDays })} className="w-16 max-md:w-20 bg-gray-900 border border-gray-700 rounded px-2 py-1 max-md:py-2 text-base md:text-xs text-white" />
                  days
                </label>
              </div>
            </section>
          )}
        </>
      )}
    </AdminPanel>
  );
};
