import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { directoryV2, daysAgo } from '../../services/directoryV2.ts';
import { payText, ROLE_FAMILY_LABELS } from '../../services/jobsV2.ts';
import { Notice, StatusChip, btnPrimary, btnSecondary } from '../Org/ui.tsx';
import { orgService } from '../../services/orgService.ts';
import { QuoteRequestDialog } from './QuoteRequestDialog.tsx';

const coverageText = (c: any) => c.kind === 'zip' ? `ZIP ${c.zip}` : c.kind === 'county' ? `${c.county} County, ${c.state}` : c.kind === 'state' ? `All of ${c.state}` : `Within ${c.radiusMiles} mi of ${c.office || 'an office'}`;

/** Firm page sections: Survey services (coverage, availability, contact, credential sources) and Careers (native roles). */
export const FirmServicesCareers: React.FC<{ firmKey: string; firmName: string; onSignIn: () => void }> = ({ firmKey, firmName, onSignIn }) => {
  const [page, setPage] = useState<any>(null);
  const [error, setError] = useState('');
  const [quote, setQuote] = useState(false);
  const load = () => { setError(''); directoryV2.firmPage(firmKey).then(setPage).catch((e) => setError(e.message)); };
  useEffect(load, [firmKey]);
  useEffect(() => { if (page?.services.contact.canRequestQuote && new URLSearchParams(window.location.hash ? window.location.hash.split('?')[1] : window.location.search).get('quote') === '1') setQuote(true); }, [page]);
  if (error) return <Notice tone="error">Could not load survey services: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!page) return <div className="h-40 rounded-xl bg-gray-800/60 animate-pulse" role="status" aria-label="Loading survey services" />;
  const s = page.services, c = s.contact;
  const tel = c.phone && c.phone.replace(/\D/g, '').length >= 10 ? `tel:${c.phone.replace(/[^\d+]/g, '')}` : '';
  const site = c.website ? (/^https?:/i.test(c.website) ? c.website : `https://${c.website}`) : '';
  return (
    <>
      <section id="survey-services" aria-labelledby="svc-title" className="bg-brand-secondary border border-gray-800 rounded-xl p-5 sm:p-6 space-y-4">
        <h2 id="svc-title" className="text-lg font-bold text-white">Survey services</h2>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Where they work</h3>
          {s.coverage.length ? (
            <>
              <ul className="mt-1 flex flex-wrap gap-1.5">{s.coverage.map((x: any, i: number) => <li key={i} className="px-2.5 py-1 rounded-full bg-gray-800 text-sm text-gray-100">{coverageText(x)}</li>)}</ul>
              <p className="text-xs text-gray-400 mt-1">Stated by the firm{s.coverageUpdatedAt ? `, updated ${daysAgo(s.coverageUpdatedAt)}` : ''}.</p>
            </>
          ) : s.legacyServiceArea?.length ? (
            <p className="mt-1 text-sm text-gray-300">{s.legacyServiceArea.join(' · ')} <StatusChip tone="warn">Not confirmed by the firm</StatusChip></p>
          ) : <p className="mt-1 text-sm text-gray-400">The firm hasn't listed its service area. Call to check they cover your property.</p>}
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Availability</h3>
          <p className="mt-1 text-sm text-gray-200">{s.intake.label}{s.intake.leadTimeDays ? ` · about ${s.intake.leadTimeDays} days lead time` : ''}{s.intake.note ? ` · ${s.intake.note}` : ''}
            {s.intake.updatedAt && <span className={`text-xs ml-1 ${s.intake.stale ? 'text-amber-300' : 'text-gray-400'}`}>(updated {daysAgo(s.intake.updatedAt)}{s.intake.stale ? ', may be out of date' : ''})</span>}</p>
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">What they do</h3>
          {s.offered.length ? <ul className="mt-1 flex flex-wrap gap-1.5">{s.offered.map((x: string) => <li key={x} className="px-2.5 py-1 rounded-md border border-gray-700 text-sm text-gray-200">{x}</li>)}</ul>
            : <p className="mt-1 text-sm text-gray-400">Services not listed.</p>}
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Contact</h3>
          {page.responsiveness?.label && <p className="mt-1"><StatusChip tone="good">{page.responsiveness.label}</StatusChip></p>}
          {page.evidence?.contact?.stale && <p className="text-xs text-amber-300 mt-1">These contact details may be out of date; the firm has been asked to confirm them.</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {c.canRequestQuote && <button className={btnPrimary} onClick={() => setQuote(true)}>Request a quote</button>}
            {tel && <a className={btnSecondary} href={tel}>Call {c.phone}</a>}
            {site && <a className={btnSecondary} href={site} target="_blank" rel="noopener noreferrer">Website</a>}
            {c.email && <a className={btnSecondary} href={`mailto:${c.email}`}>Email</a>}
            {!c.canRequestQuote && !tel && !site && !c.email && <p className="text-sm text-gray-400">No contact details on file.</p>}
          </div>
          {!c.canRequestQuote && (tel || site || c.email) && <p className="text-xs text-gray-400 mt-1">This firm doesn't take requests through Surveyor Scout yet; contact them directly.</p>}
        </div>
        {s.offices?.length > 0 && (
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Offices</h3>
            <ul className="mt-1 text-sm text-gray-200 space-y-0.5">{s.offices.map((o: any, i: number) => <li key={i}>{o.label}{o.city ? ` · ${o.city}, ${o.state}` : ''}{o.precision !== 'address' && <span className="text-xs text-gray-400"> (map pin is approximate)</span>}</li>)}</ul>
          </div>
        )}
        <Evidence ev={page.evidence} fallback={s.credentials} />
        <ReportProblem firmKey={firmKey} onSignIn={onSignIn} />
      </section>

      <section id="careers" aria-labelledby="careers-title" className="bg-brand-secondary border border-gray-800 rounded-xl p-5 sm:p-6 space-y-3">
        <h2 id="careers-title" className="text-lg font-bold text-white">Careers</h2>
        {page.careers.jobs.length ? (
          <ul className="divide-y divide-gray-800">{page.careers.jobs.map((j: any) => (
            <li key={j.id} className="py-2.5">
              <Link to={`/jobs?job=${encodeURIComponent(j.slug || j.id)}`} className="font-bold text-white hover:underline">{j.title}</Link>
              <p className="text-xs text-gray-400">{[j.location, ROLE_FAMILY_LABELS[j.roleFamily], j.employmentType, j.compensation ? payText(j.compensation) : ''].filter(Boolean).join(' · ')}</p>
            </li>))}</ul>
        ) : <p className="text-sm text-gray-400">{firmName} has no open roles posted on Surveyor Scout right now.</p>}
      </section>
      {quote && <QuoteRequestDialog firm={{ id: page.id, name: page.name }} onClose={() => setQuote(false)} onSignIn={onSignIn} />}
    </>
  );
};

const evTone = (e: string) => (e === 'current' ? 'good' : e === 'unverified' ? 'neutral' : 'bad') as 'good' | 'neutral' | 'bad';
const CredLine: React.FC<{ x: any }> = ({ x }) => (
  <li className="text-sm text-gray-200">
    {x.jurisdiction} {x.identifier}{x.holderName ? ` · ${x.holderName}` : ''} <StatusChip tone={evTone(x.evidence)}>{x.evidenceLabel}</StatusChip>
    <span className="block text-xs text-gray-400">{x.lastCheckedAt ? `Last checked ${daysAgo(x.lastCheckedAt)}` : 'Not checked yet'} · Source: {x.sourceUrl ? <a className="underline" href={x.sourceUrl} target="_blank" rel="noopener noreferrer">{x.source}</a> : x.source}</span>
  </li>
);
// Ownership, firm registration and individual licenses are separate facts with separate evidence.
const Evidence: React.FC<{ ev: any; fallback: any[] }> = ({ ev, fallback }) => {
  if (!ev) return null;
  return (
    <div className="space-y-3">
      <div><h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Who manages this listing</h3>
        <p className="mt-1 text-sm text-gray-200">{ev.ownership.label}{ev.ownership.since ? ` (since ${daysAgo(ev.ownership.since)})` : ''}. <span className="text-gray-400">This says nothing about licensing.</span></p></div>
      <div><h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Firm registration</h3>
        {ev.firmRegistration.length ? <ul className="mt-1 space-y-1">{ev.firmRegistration.map((x: any) => <CredLine key={x.identifier} x={x} />)}</ul>
          : <p className="mt-1 text-sm text-gray-400">{ev.missing.find((m: any) => m.kind !== 'individual_license')?.note || 'No firm registration on file. Not every state requires one.'}</p>}</div>
      <div><h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Individual surveyor licenses</h3>
        {ev.individualLicenses.length ? <ul className="mt-1 space-y-1">{ev.individualLicenses.map((x: any) => <CredLine key={x.identifier} x={x} />)}</ul>
          : <p className="mt-1 text-sm text-gray-400">{ev.missing.find((m: any) => m.kind === 'individual_license')?.note}</p>}</div>
      {!ev.firmRegistration.length && !ev.individualLicenses.length && fallback.length === 0 && <p className="text-xs text-gray-400">Look up any surveyor on the state licensing board before hiring.</p>}
    </div>
  );
};
const ReportProblem: React.FC<{ firmKey: string; onSignIn: () => void }> = ({ firmKey, onSignIn }) => {
  const [msg, setMsg] = useState('');
  return (
    <p className="text-xs text-gray-400">
      Something wrong with this listing, or is it your firm?{' '}
      <button className="underline" onClick={async () => {
        const reason = prompt('What is wrong? (for example: this is my firm and I did not claim it)');
        if (!reason?.trim()) return;
        try { await orgService.dispute(firmKey, reason.trim()); setMsg('Thanks. A moderator will review it.'); }
        catch (e: any) { if (e.status === 401) onSignIn(); else setMsg(e.message); }
      }}>Report a problem</button>{msg && ` · ${msg}`}
    </p>
  );
};
