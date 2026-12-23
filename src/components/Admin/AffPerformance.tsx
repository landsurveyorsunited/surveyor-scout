import React, { useEffect, useState } from 'react';
import { Notice, StatusChip, inputCls, fmtDate, LoadingBlock } from '../Org/ui.tsx';
import { CardField, CardFields, ScrollFade } from './ResponsiveTable.tsx';
import { affiliateService, AffProvider, AffSettings, PUBLISHING_LABEL, HEALTH_LABEL, pubTone, effectiveHealth } from '../../services/affiliateService.ts';

const money = (cents: number, currency: string) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100); } catch { return `${(cents / 100).toFixed(2)} ${currency}`; }
};
const PENDING = <span className="text-gray-400">Pending provider reporting</span>;

/** Pure computation, so it can be checked without a browser. */
export function performance(providers: AffProvider[], settings: AffSettings, jobs: any[], perf: { clicks: any[]; reports: any[]; sessions: number }, since: string) {
  const groupProviders = new Map<string, Set<string>>();
  const open = jobs.filter((j) => ['staged', 'approved'].includes(j.status) && !j.dup_of_direct);
  for (const j of open) { const g = j.dup_group || j.id; const s = groupProviders.get(g) || new Set(); s.add(j.provider_id); groupProviders.set(g, s); }
  const reportRows = perf.reports.flatMap((r) => (JSON.parse(r.rows || '[]') as any[]).filter((x) => x.day >= since).map((x) => ({ ...x, provider: r.provider_id, currency: r.currency })));
  const rows = providers.map((p) => {
    const mine = jobs.filter((j) => j.provider_id === p.id), c = perf.clicks.filter((x) => x.provider_id === p.id), rp = reportRows.filter((x) => x.provider === p.id);
    const currencies = [...new Set(rp.map((x) => x.currency))], cents = rp.reduce((a, x) => a + (x.cents || 0), 0);
    const dupGroups = new Set(mine.filter((j) => ['staged', 'approved'].includes(j.status) && (groupProviders.get(j.dup_group || j.id)?.size || 0) > 1).map((j) => j.dup_group));
    return {
      p, received: p.runs[0]?.counts?.received ?? 0, relevant: mine.filter((j) => j.relevance === 'relevant' && ['staged', 'approved'].includes(j.status)).length,
      imported: p.stats.stored || 0, approved: p.stats.available || 0, live: p.publishing === 'live' && settings.backfillEnabled ? p.stats.available || 0 : 0,
      duplicateGroups: dupGroups.size, directCopies: mine.filter((j) => j.dup_of_direct && ['staged', 'approved'].includes(j.status)).length, expired: p.stats.expired || 0,
      impressions: c.filter((x) => x.kind === 'impression').reduce((a, x) => a + x.n, 0), outbound: c.filter((x) => x.kind === 'outbound').reduce((a, x) => a + x.n, 0),
      reported: rp.length ? { clicks: rp.reduce((a, x) => a + (x.clicks || 0), 0), apps: rp.reduce((a, x) => a + (x.apps || 0), 0), cents, currency: currencies.join('/') } : null,
      rpmCents: rp.length && currencies.length === 1 && perf.sessions > 0 ? Math.round((cents / perf.sessions) * 1000) : null,
    };
  });
  // Coverage by market: relevant vacancies per provider, and how many no other provider supplies.
  const cov = new Map<string, { provider: string; market: string; relevant: number; unique: number; seen: Set<string> }>();
  for (const j of open) {
    if (j.relevance !== 'relevant') continue;
    const k = `${j.provider_id}|${j.region || '—'}`, c = cov.get(k) || { provider: j.provider_id, market: j.region || '—', relevant: 0, unique: 0, seen: new Set<string>() };
    const g = j.dup_group || j.id;
    if (!c.seen.has(g)) { c.seen.add(g); c.relevant++; if (groupProviders.get(g)?.size === 1) c.unique++; }
    cov.set(k, c);
  }
  const markets = [...cov.values()].map(({ seen: _s, ...c }) => {
    const ck = perf.clicks.filter((x) => x.provider_id === c.provider && (x.market || '—') === c.market), rk = reportRows.filter((x) => x.provider === c.provider && (x.market || '—') === c.market);
    return { ...c, impressions: ck.filter((x) => x.kind === 'impression').reduce((a, x) => a + x.n, 0), outbound: ck.filter((x) => x.kind === 'outbound').reduce((a, x) => a + x.n, 0), cents: rk.length ? rk.reduce((a, x) => a + (x.cents || 0), 0) : null };
  }).sort((a, b) => a.market.localeCompare(b.market) || b.unique - a.unique);
  return { rows, markets };
}

/** Coverage, Surveyor Scout's own counts, and provider-reported results, kept in separate columns. */
export const AffPerformance: React.FC<{ providers: AffProvider[]; settings: AffSettings }> = ({ providers, settings }) => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<{ jobs: any[]; perf: { clicks: any[]; reports: any[]; sessions: number } } | null>(null);
  const [error, setError] = useState('');
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  useEffect(() => {
    setData(null);
    Promise.all([affiliateService.jobs('', true), affiliateService.perf(since)]).then(([j, perf]) => setData({ jobs: j.jobs, perf })).catch((e) => setError(e.message));
  }, [since]);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <LoadingBlock />;
  const { rows, markets } = performance(providers, settings, data.jobs, data.perf, since);
  const active = rows.filter((r) => r.imported || r.p.publishing !== 'disabled' || r.impressions || r.reported || r.expired);
  const name = (id: string) => providers.find((p) => p.id === id)?.name || id;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs text-gray-300">Period<select className={`${inputCls} mt-1 w-40`} value={days} onChange={(e) => setDays(Number(e.target.value))}>
          {[7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} days</option>)}</select></label>
        <p className="text-xs text-gray-400">{data.perf.sessions.toLocaleString()} job-search sessions · pilot markets {settings.markets.join(', ')}</p>
      </div>
      <p className="text-xs text-gray-400">Impressions and outbound clicks are Surveyor Scout's own counts. Validated clicks, applications and revenue come only from provider reports.</p>
      {!active.length ? <p className="text-sm text-gray-400 p-4 border border-dashed border-gray-700 rounded-xl">No partner inventory or activity yet.</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {active.map((r) => {
            const h = effectiveHealth(r.p);
            return (
              <article key={r.p.id} className="p-3 rounded-xl border border-gray-800 bg-gray-900/40">
                <div className="flex items-center gap-2 mb-2"><h4 className="font-bold text-white flex-1">{r.p.name}</h4><StatusChip tone={pubTone(r.p.publishing)}>{PUBLISHING_LABEL[r.p.publishing]}</StatusChip></div>
                <CardFields cols="grid-cols-[minmax(9rem,auto)_1fr]">
                  <CardField label="Received (last sync)">{r.received}</CardField>
                  <CardField label="Relevant / imported">{r.relevant} / {r.imported}</CardField>
                  <CardField label="Approved / live now">{r.approved} / {r.live}</CardField>
                  <CardField label="Duplicate groups">{r.duplicateGroups} (+{r.directCopies} copies of direct postings)</CardField>
                  <CardField label="Expired or removed">{r.expired}</CardField>
                  <CardField label="Feed">{h === 'stale' ? <span className="text-red-300">Stale</span> : HEALTH_LABEL[h]}{r.p.lastSuccessAt ? ` · last success ${fmtDate(r.p.lastSuccessAt)}` : ''}{r.p.failures ? <span className="text-red-300"> · {r.p.failures} failures in a row</span> : ''}</CardField>
                  <CardField label="Impressions (ours)">{r.impressions}</CardField>
                  <CardField label="Outbound clicks (ours)">{r.outbound}</CardField>
                  <CardField label="Validated clicks">{r.reported ? r.reported.clicks : PENDING}</CardField>
                  <CardField label="Qualifying applications">{r.reported ? r.reported.apps : PENDING}</CardField>
                  <CardField label="Confirmed revenue">{r.reported ? money(r.reported.cents, r.reported.currency) : PENDING}</CardField>
                  <CardField label="Revenue / 1,000 searches">{r.rpmCents !== null && r.reported ? money(r.rpmCents, r.reported.currency) : PENDING}</CardField>
                </CardFields>
              </article>
            );
          })}
        </div>
      )}
      {markets.length > 0 && (
        <section>
          <h4 className="font-bold text-white mb-1">Coverage by market</h4>
          <p className="text-xs text-gray-400 mb-2">Unique = relevant vacancies no other provider supplies (copies of direct postings excluded). Use it to compare feeds before going live.</p>
          <ScrollFade fadeFrom="from-black">
            <table className="w-full text-sm min-w-[560px]">
              <thead className="text-xs text-gray-400 uppercase"><tr>{['Market', 'Provider', 'Relevant', 'Unique', 'Impressions', 'Outbound', 'Revenue'].map((h) => <th key={h} className="text-left px-2 py-1">{h}</th>)}</tr></thead>
              <tbody>
                {markets.map((m) => (
                  <tr key={m.provider + m.market} className="border-t border-gray-800">
                    <td className="px-2 py-1 font-bold text-white">{m.market}</td><td className="px-2 py-1 text-gray-300">{name(m.provider)}</td>
                    <td className="px-2 py-1 tabular-nums">{m.relevant}</td><td className="px-2 py-1 tabular-nums">{m.unique}</td>
                    <td className="px-2 py-1 tabular-nums">{m.impressions}</td><td className="px-2 py-1 tabular-nums">{m.outbound}</td>
                    <td className="px-2 py-1 tabular-nums">{m.cents === null ? <span className="text-gray-400">Pending</span> : (m.cents / 100).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollFade>
        </section>
      )}
    </div>
  );
};
