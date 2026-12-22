import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { download } from '../../services/readerService.ts';
import { useToast } from '../Toast.tsx';

interface Source { id: string; category: string; name: string; url: string; lastTry: string | null; lastOk: string | null; lastError: string | null; items: number }
interface Health { sources: Source[]; published: { id: string; title: string; url: string; followers: number }[]; outside: { feeds: number; failing: number; follows: number } }

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const btn = 'h-8 px-3 rounded-lg text-xs font-bold disabled:opacity-50';

/** Marketplace sources (last fetch, items, errors), published feeds with follower counts, and outside feeds. */
export const FeedHealthSection: React.FC = () => {
  const { showToast } = useToast();
  const [h, setH] = useState<Health | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [onlyFailing, setOnlyFailing] = useState(false);
  useEffect(() => { api<Health>('/api/admin/feeds').then(setH).catch((e) => showToast(e.message, 'error')); }, [showToast]);
  if (!h) return null;

  const refresh = async (id: string) => {
    setBusy(id);
    try {
      const r = await api<{ items: number; lastTry: string; lastOk: string | null; lastError: string | null }>(`/api/admin/feeds/${id}/refresh`, { body: {} });
      setH((x) => x && { ...x, sources: x.sources.map((s) => (s.id === id ? { ...s, lastTry: r.lastTry, lastOk: r.lastOk, lastError: r.lastError, items: r.lastError ? s.items : r.items } : s)) });
      showToast(r.lastError ? `Failed: ${r.lastError}` : `${r.items} items fetched`, r.lastError ? 'error' : 'success');
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(null); }
  };
  const sourcesOpml = async () => {
    const res = await fetch('/api/feeds/marketplace.opml?source=1', { cache: 'no-store' });
    if (!res.ok) { showToast('Could not export the sources.', 'error'); return; }
    download(await res.blob(), 'surveyor-scout-sources.opml');
  };
  const failing = h.sources.filter((s) => s.lastError).length;
  const shown = onlyFailing ? h.sources.filter((s) => s.lastError) : h.sources;
  const followers = h.published.reduce((n, p) => n + p.followers, 0);

  return (
    <section className="mt-8 pt-6 border-t border-gray-800 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-bold text-gray-200 flex-1">RSS feeds</h4>
        <a href="/api/feeds/marketplace.xml" target="_blank" rel="noopener" className={`${btn} bg-gray-800 text-gray-200 inline-flex items-center`}>Master feed</a>
        <a href="/api/feeds/marketplace.opml" download className={`${btn} bg-gray-800 text-gray-200 inline-flex items-center`}>Public OPML</a>
        <button type="button" onClick={sourcesOpml} className={`${btn} bg-gray-800 text-gray-200`}>Sources OPML (admins)</button>
      </div>
      <p className="text-xs text-gray-400">
        {h.published.length} published feeds · {followers} follow{followers === 1 ? '' : 's'} by members · {h.outside.feeds} outside feed{h.outside.feeds === 1 ? '' : 's'} followed
        ({h.outside.follows} follows{h.outside.failing ? `, ${h.outside.failing} failing` : ''}). Sources refresh on the scheduled maintenance pass, six at a time.
      </p>
      {h.published.some((p) => p.followers) && (
        <ul className="flex flex-wrap gap-1.5">
          {h.published.filter((p) => p.followers).sort((a, b) => b.followers - a.followers).map((p) => (
            <li key={p.id} className="text-xs px-2 py-1 rounded-full bg-gray-800 text-gray-300">{p.title.replace(/^Surveyor Scout · /, '')} <b className="text-[#e8c766]">{p.followers}</b></li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-3 text-xs">
        <span className="text-gray-400">{h.sources.length} sources{failing ? <> · <b className="text-red-300">{failing} failing</b></> : ''}</span>
        {failing > 0 && <label className="flex items-center gap-1.5 text-gray-300"><input type="checkbox" checked={onlyFailing} onChange={(e) => setOnlyFailing(e.target.checked)} /> Only failing</label>}
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full text-xs">
          <thead className="bg-gray-900 text-gray-400 text-left">
            <tr><th className="p-2">Source</th><th className="p-2">Last fetched</th><th className="p-2 text-right">Items</th><th className="p-2">Status</th><th className="p-2" /></tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <tr key={s.id} className="border-t border-gray-800">
                <td className="p-2 max-w-[16rem]"><p className="text-gray-200 truncate" title={s.url}>{s.name}</p><p className="text-gray-400 truncate">{s.category}</p></td>
                <td className="p-2 text-gray-300 whitespace-nowrap">{when(s.lastOk)}</td>
                <td className="p-2 text-right tabular-nums text-gray-300">{s.items}</td>
                <td className="p-2">{s.lastError ? <span className="text-red-300" title={`Tried ${when(s.lastTry)}`}>{s.lastError}</span> : s.lastOk ? <span className="text-emerald-300">OK</span> : <span className="text-gray-400">Not yet</span>}</td>
                <td className="p-2 text-right"><button type="button" disabled={!!busy} onClick={() => refresh(s.id)} className={`${btn} bg-gray-800 text-gray-200 hover:bg-gray-700`}>{busy === s.id ? 'Refreshing…' : 'Refresh now'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
