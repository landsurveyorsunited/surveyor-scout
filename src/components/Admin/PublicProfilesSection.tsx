import React, { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';

interface Readiness {
  total: number;
  ready: number;
  gapCounts: Record<string, number>;
  notReady: { id: string; name: string; slug: string; gaps: string[] }[];
  profileBase: string;
  sample: string;
}

const input = 'w-full h-10 px-3 rounded-lg bg-gray-900 border border-gray-700 text-sm text-white placeholder-gray-500 focus:border-brand-accent outline-none';
const btn = 'h-9 px-3 rounded-lg text-xs font-bold disabled:opacity-50';

/** Admin → API keys: the domain that serves indexable firm profiles, and which profiles qualify. */
export const PublicProfilesSection: React.FC<{
  saved: string;
  busy: boolean;
  onSave: (profileBase: string) => void;
}> = ({ saved, busy, onSave }) => {
  const [domain, setDomain] = useState(saved);
  const [info, setInfo] = useState<Readiness | null>(null);
  const [showGaps, setShowGaps] = useState(false);

  useEffect(() => setDomain(saved), [saved]);
  useEffect(() => {
    api<Readiness>('/api/admin/profiles').then(setInfo).catch(() => setInfo(null));
  }, [saved]);

  const sample = info?.sample;
  return (
    <section className="mb-8 space-y-2">
      <h4 className="text-sm font-bold text-gray-200">Public profile domain (search)</h4>
      <p className="text-xs text-gray-400">
        Websim pages can't appear in search results. Deploy <code>ops/profiles-worker.js</code> on a domain you control, then save that domain here.
        Firm links, share links, canonical tags and the sitemap at <code>&lt;domain&gt;/sitemap.xml</code> switch to <code>&lt;domain&gt;/surveyor/&lt;slug&gt;</code>.
      </p>
      <input className={input} type="url" inputMode="url" value={domain} onChange={(e) => setDomain(e.target.value)}
        placeholder="https://surveyors.yourdomain.com" spellCheck={false} autoComplete="off" aria-label="Public profile domain" />
      <button className={`${btn} bg-brand-accent text-black`} disabled={busy || domain.trim().replace(/\/+$/, '') === saved}
        onClick={() => onSave(domain.trim())}>Save profile domain</button>
      {info && (
        <div className="text-xs text-gray-300 space-y-1 pt-1" role="status">
          <p>
            <span className="font-bold text-white tabular-nums">{info.ready}</span> of <span className="tabular-nums">{info.total}</span> firm profiles are complete enough for search.
            {' '}The rest stay reachable but carry <code>noindex</code> and are left out of the sitemap.
          </p>
          {Object.keys(info.gapCounts).length > 0 && (
            <button type="button" className="text-brand-accent hover:underline" onClick={() => setShowGaps((v) => !v)}>
              {showGaps ? 'Hide what is missing' : 'What is missing?'}
            </button>
          )}
          {showGaps && (
            <ul className="list-disc pl-5 space-y-0.5 text-gray-400">
              {Object.entries(info.gapCounts).sort((a, b) => b[1] - a[1]).map(([gap, n]) => (
                <li key={gap}><span className="tabular-nums text-gray-200">{n}</span> need {gap}</li>
              ))}
            </ul>
          )}
          {sample && (
            <p className="text-gray-400">
              Preview a page: <a className="text-brand-accent hover:underline" href={`/api/public/surveyor/${encodeURIComponent(sample)}`} target="_blank" rel="noopener">/api/public/surveyor/{sample}</a>
            </p>
          )}
        </div>
      )}
    </section>
  );
};
