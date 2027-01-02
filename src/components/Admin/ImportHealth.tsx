import React, { useEffect, useState } from 'react';
import { jobsV2 } from '../../services/jobsV2.ts';
import { Notice, StatusChip, fmtDate } from '../Org/ui.tsx';
import { tap, CardFields, CardField } from './ResponsiveTable.tsx';

/** Per-source freshness, closures and failures, plus the alert outbox and event queue. */
export const ImportHealth: React.FC = () => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const load = () => { setError(''); jobsV2.importHealth().then(setData).catch((e) => setError(e.message)); };
  useEffect(load, []);
  if (error) return <Notice tone="error">Could not load source health: {error} <button className={`underline font-bold ${tap}`} onClick={load}>Retry</button></Notice>;
  if (!data) return <div className="h-24 rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading source health" />;
  const tone = (h: string) => (h === 'ok' ? 'good' : h === 'disabled' ? 'neutral' : 'bad') as any;
  const enabled = data.sources.filter((s: any) => s.enabled);
  const health = (s: any) => <StatusChip tone={tone(s.health)}>{s.health.replace('_', ' ')}</StatusChip>;
  const lastError = (s: any) => (s.lastError ? `${s.lastError}${s.failCount ? ` (×${s.failCount})` : ''}` : '');
  return (
    <details className="mb-6 p-4 rounded-xl border border-gray-800 bg-gray-900/40" open={enabled.some((s: any) => s.health !== 'ok')}>
      <summary className={`cursor-pointer text-sm font-bold text-white ${tap}`}>
        Source health · {enabled.filter((s: any) => s.health === 'ok').length}/{enabled.length} healthy · alerts sent {data.outbox.sent || 0}, queued {data.outbox.pending || 0}, failed {data.outbox.failed || 0} · events waiting {data.events.pending}
      </summary>
      <p className="mt-2 text-xs text-gray-400">{data.lsu.note}</p>
      <div className="mt-3 overflow-x-auto">
        <table className="hidden md:table w-full text-xs text-left">
          <thead className="text-gray-400"><tr><th className="py-1 pr-3">Source</th><th className="pr-3">Health</th><th className="pr-3">Last fetched</th><th className="pr-3">Last item seen</th><th className="pr-3">Open</th><th className="pr-3">Closed</th><th>Last error</th></tr></thead>
          <tbody>{data.sources.map((s: any) => (
            <tr key={s.id} className="border-t border-gray-800 text-gray-300">
              <td className="py-1.5 pr-3">{s.name}<p className="text-gray-400">{s.rights || "unverified"}{s.duplicateUrlCount > 1 ? ` · ${s.duplicateUrlCount} matching URLs` : ""}</p><p className="text-gray-400">{s.recommendation}</p></td><td className="pr-3">{health(s)}</td>
              <td className="pr-3">{fmtDate(s.lastFetchedAt) || '—'}</td><td className="pr-3">{fmtDate(s.lastSeenAt) || '—'}</td>
              <td className="pr-3 tabular-nums">{s.openJobs}</td><td className="pr-3 tabular-nums">{s.closedJobs}</td>
              <td className="text-red-300">{lastError(s)}</td>
            </tr>))}</tbody>
        </table>
        <ul className="md:hidden space-y-2">{data.sources.map((s: any) => (
          <li key={s.id} className="p-3 rounded-lg border border-gray-800 bg-gray-900/60 space-y-2">
            <div className="flex flex-wrap items-start gap-2"><p className="flex-1 min-w-0 text-sm font-bold text-white break-words">{s.name}</p>{health(s)}</div>
            <CardFields>
              <CardField label="Source rights">{s.rights || "unverified"}{s.duplicateUrlCount > 1 ? ` · ${s.duplicateUrlCount} matching URLs` : ""}</CardField><CardField label="Review">{s.recommendation || "Review source"}</CardField>
              <CardField label="Last fetched">{fmtDate(s.lastFetchedAt) || '—'}</CardField>
              <CardField label="Last item seen">{fmtDate(s.lastSeenAt) || '—'}</CardField>
              <CardField label="Open · Closed"><span className="tabular-nums">{s.openJobs} · {s.closedJobs}</span></CardField>
              {s.lastError && <CardField label="Last error"><span className="text-red-300">{lastError(s)}</span></CardField>}
            </CardFields>
          </li>))}</ul>
      </div>
    </details>
  );
};
