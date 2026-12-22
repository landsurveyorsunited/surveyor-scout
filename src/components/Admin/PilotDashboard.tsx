import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { Notice, StatusChip, LoadingBlock, btnSecondary, fmtDate } from '../Org/ui.tsx';
import { tap, ScrollFade } from './ResponsiveTable.tsx';

const Stat: React.FC<{ label: string; value: React.ReactNode; note?: string }> = ({ label, value, note }) => (
  <div className="p-3 rounded-xl bg-gray-900/60 border border-gray-800">
    <p className="text-xs uppercase tracking-wider text-gray-400">{label}</p>
    <p className="text-xl font-black text-white tabular-nums">{value}</p>
    {note && <p className="text-xs text-gray-400">{note}</p>}
  </div>
);
const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2"><h3 className="text-sm font-bold uppercase tracking-wider text-gray-400">{title}</h3>{children}</section>
);
const grid = 'grid grid-cols-2 md:grid-cols-4 gap-2';

/** Land Surveyors United pilot: aggregate health of supply, review, search demand, quotes and applications, plus release gates. */
export const PilotDashboard: React.FC = () => {
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); api('/api/admin/pilot').then(setD).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);
  if (error) return <Notice tone="error">Could not load the pilot dashboard: {error} <button className={`underline font-bold ${tap}`} onClick={load}>Retry</button></Notice>;
  if (!d) return <LoadingBlock label="Loading pilot dashboard" />;
  const r = d.review, s = d.supply, q = d.inquiries, a = d.applications, o = d.onboarding;
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1"><h2 className="text-xl font-bold text-white">Pilot operations</h2>
          <p className="text-sm text-gray-400">Counts only. No contact details, résumés or addresses are used. Updated {fmtDate(d.generatedAt)}.</p></div>
        <button className={`${btnSecondary} ${tap}`} onClick={load}>Refresh</button>
      </header>

      <Section title="Release gates">
        <Notice tone={d.pilotReady ? 'success' : 'warn'}>{d.pilotReady ? 'All required gates pass on production data.' : 'Publication of pilot features stays pending until every required gate passes on production data.'}</Notice>
        <ul className="space-y-1">{d.gates.map((g: any) => (
          <li key={g.key} className="flex flex-wrap items-center gap-2 text-sm"><StatusChip tone={g.ok ? 'good' : g.optional ? 'neutral' : 'bad'}>{g.ok ? 'pass' : g.optional ? 'optional' : 'pending'}</StatusChip>
            <span className="text-gray-200">{g.label}</span><span className="text-xs text-gray-400">({String(g.value)})</span></li>))}</ul>
      </Section>

      <Section title="Job review">
        <div className={grid}>
          <Stat label="Waiting" value={(r.byState.pending || 0) + (r.byState.held || 0)} note={`${r.byState.held || 0} held`} />
          <Stat label="Published" value={r.byState.published || 0} />
          <Stat label="Ready to publish" value={r.publishable} />
          <Stat label="Oldest waiting" value={r.oldestWaitingDays === null ? '—' : `${r.oldestWaitingDays}d`} note={`<7d ${r.waitingAgeDays.under7} · 7–30d ${r.waitingAgeDays.d7to30} · >30d ${r.waitingAgeDays.over30}`} />
          <Stat label="Needs operator" value={r.waitingOnOperator} />
          <Stat label="Needs outside evidence" value={r.waitingOnEvidence} />
          <Stat label="Closed / merged" value={`${r.byState.closed || 0} / ${r.byState.merged || 0}`} />
          <Stat label="Failed apply links" value={d.failedDestinations.reduce((n: number, x: any) => n + x.n, 0)} note={d.failedDestinations.map((x: any) => `${x.status} ${x.n}`).join(' · ') || 'none on published roles'} />
        </div>
      </Section>

      <Section title="Sources">
        <div className={grid}>
          <Stat label="Enabled" value={d.sourceHealth.enabled} /><Stat label="Listing permitted" value={d.sourceHealth.permitted} />
          <Stat label="Failing" value={d.sourceHealth.failing} /><Stat label="Not read in 2 days" value={d.sourceHealth.staleOver2Days} note={d.sourceHealth.lastSuccessfulItemSeen ? `last item seen ${fmtDate(d.sourceHealth.lastSuccessfulItemSeen)}` : 'no successful read'} />
        </div>
        {d.sourceHealth.failed.length > 0 && <details className="text-xs text-gray-400"><summary className={`cursor-pointer ${tap} max-md:flex max-md:items-center`}>Failed syncs ({d.sourceHealth.failed.length})</summary>
          <ul className="mt-1 space-y-0.5">{d.sourceHealth.failed.map((f: any) => <li key={f.name}>{f.name}: ×{f.failCount} · {f.lastError} · last tried {fmtDate(f.lastTried)}</li>)}</ul></details>}
      </Section>

      <Section title="Public jobs by market">
        {Object.keys(d.markets).length ? <ScrollFade><table className="text-xs text-left max-md:whitespace-nowrap"><thead className="text-gray-400"><tr><th className="pr-4">Market</th><th className="pr-4">Posted here</th><th>Imported</th></tr></thead>
          <tbody>{Object.entries(d.markets).map(([m, v]: any) => <tr key={m} className="text-gray-300 border-t border-gray-800"><td className="pr-4 py-1">{m}</td><td className="pr-4 tabular-nums">{v.native}</td><td className="tabular-nums">{v.imported}</td></tr>)}</tbody></table></ScrollFade>
          : <p className="text-sm text-gray-400">No public jobs.</p>}
      </Section>

      <Section title="Firms and quote intake">
        <div className={grid}>
          <Stat label="Listed firms" value={s.listedFirms} note={`${s.managedFirms} managed`} />
          <Stat label="With stated coverage" value={s.withStatedCoverage} />
          <Stat label="Quote requests enabled" value={s.quoteEnabled} />
          <Stat label="Availability stated" value={s.intakeStated} note={`${s.intakeStale} older than 60 days`} />
        </div>
      </Section>

      <Section title="Listing onboarding (30 days)">
        <div className={grid}>
          {[['onboard_start', 'Opened'], ['onboard_search', 'Searched'], ['onboard_details', 'Reached details'], ['onboard_signin', 'Asked to sign in'], ['onboard_submit', 'Submitted']].map(([k, l]) => (
            <Stat key={k} label={l} value={o.steps[k]} note={o.stepsFromAcademy ? `${o.stepsFromAcademy[k] || 0} from Survey Academy` : undefined} />))}
          <Stat label="Claims / new listings" value={`${o.claimsFiled} / ${o.newListings}`} note={`${o.approved} approved · ${o.waiting} waiting`} />
        </div>
      </Section>

      <Section title="Quote requests (30 days)">
        <div className={grid}>
          <Stat label="Submitted" value={q.submitted} /><Stat label="Delivered to firm" value={q.delivered} note={`${q.deliveryFailed} failed`} />
          <Stat label="Receipts sent" value={q.receiptsSent} /><Stat label="Acknowledged by firm" value={q.acknowledged} note={q.medianHoursToAcknowledge === null ? 'no acknowledgments yet' : `median ${q.medianHoursToAcknowledge} h`} />
        </div>
      </Section>

      <Section title="Applications (30 days)">
        <div className={grid}>
          <Stat label="Native applications" value={a.nativeSubmitted} /><Stat label="Native form opened" value={a.nativeFormOpened} />
          <Stat label="External apply clicks" value={a.externalClicks} note="Counted separately; not applications" />
        </div>
      </Section>

      <Section title="Searches with no stated coverage (30 days)">
        {d.demand.byZip.length ? <ScrollFade><table className="text-xs text-left max-md:whitespace-nowrap"><thead className="text-gray-400"><tr><th className="pr-4">ZIP</th><th className="pr-4">Project</th><th className="pr-4">Searches</th><th>No coverage</th></tr></thead>
          <tbody>{d.demand.byZip.map((x: any, i: number) => <tr key={i} className="text-gray-300 border-t border-gray-800"><td className="pr-4 py-1">{x.zip}</td><td className="pr-4">{x.project}</td><td className="pr-4 tabular-nums">{x.searches}</td><td className="tabular-nums">{x.noCoverage}</td></tr>)}</tbody></table></ScrollFade>
          : <p className="text-sm text-gray-400">No ZIP searches without coverage yet.</p>}
      </Section>
    </div>
  );
};
