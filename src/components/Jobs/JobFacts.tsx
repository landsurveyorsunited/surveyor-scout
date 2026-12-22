import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { session } from '../../services/session.ts';
import { trackUsage } from '../../services/usage.ts';
import { jobsV2, ROLE_FAMILY_LABELS, SENIORITY_LABELS, PROJECT_LABELS, WORK_STYLE_LABELS, CRED_LABELS, CRED_REQ_LABELS, payText, travelText, relocationText } from '../../services/jobsV2.ts';

/** Structured job details, where the listing came from, and a private Save button. Unknown values are shown as not stated. */
export const JobFacts: React.FC<{ job: any; onSignIn?: () => void }> = ({ job, onSignIn }) => {
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async () => {
    if (!session.get().user) { onSignIn?.(); return; }
    setSaved('saving');
    try { await jobsV2.saveJob(job.id); setSaved('saved'); } catch { setSaved('error'); }
  };
  const creds: any[] | undefined = job.credentials;
  const rows: [string, React.ReactNode][] = [
    ['Role', ROLE_FAMILY_LABELS[job.roleFamily] || 'Not stated'],
    ['Seniority', SENIORITY_LABELS[job.seniority] || 'Not stated'],
    ['Work style', WORK_STYLE_LABELS[job.workStyle] || 'Not stated'],
    ['Pay', payText(job.compensation)],
    ['Travel', travelText(job.travel)],
    ['Relocation', relocationText(job.relocation)],
    ...(job.reportingOffice ? [['Reports to', `${job.reportingOffice.label} · ${job.reportingOffice.city}, ${job.reportingOffice.state}`] as [string, string]] : []),
    ...(job.workPlace || job.workLocation ? [['Works in', job.workPlace || `${job.workLocation.city}, ${job.workLocation.state}`] as [string, string]] : []),
    ...(job.workRegion?.states?.length || job.workRegion?.description ? [['Region', [job.workRegion.states?.join(', '), job.workRegion.description].filter(Boolean).join(' · ')] as [string, string]] : []),
    // Three separate values: what you need on day one, what helps, and what you can earn on the job.
    ...(['required_at_start', 'preferred', 'obtainable_after_hire'] as const).map((req) => [CRED_REQ_LABELS[req], creds === undefined ? 'Not stated'
      : (() => { const list = creds.filter((c) => c.requirement === req); return list.length ? list.map((c) => `${CRED_LABELS[c.kind] || c.kind}${c.jurisdiction && c.jurisdiction !== 'ANY' ? ` (${c.jurisdiction})` : ''}`).join(', ') : 'None'; })()] as [string, React.ReactNode]),
    ['Overnight work', job.travel?.overnight === true ? 'Yes' : job.travel?.overnight === false ? 'No' : 'Not stated'],
    ...(job.projectTypes?.length ? [['Projects', job.projectTypes.map((p: string) => PROJECT_LABELS[p] || p).join(', ')] as [string, string]] : []),
    ...(job.equipment?.length ? [['Equipment', job.equipment.join(', ')] as [string, string]] : []),
    ...(job.software?.length ? [['Software', job.software.join(', ')] as [string, string]] : []),
  ];
  const imported = job.sourcing?.kind === 'imported' || job.imported;
  return (
    <section className="mt-4 space-y-3" aria-label="Job details">
      <div className={`p-3 rounded-lg border text-xs ${imported ? 'border-amber-500/30 bg-amber-500/10 text-amber-100' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'}`}>
        <p className="font-bold">{imported ? `Imported listing · apply on ${job.sourcing?.applyOn || job.source?.sourceName || 'the original site'}` : 'Posted on Surveyor Scout · apply here'}</p>
        <p className="opacity-80">{job.sourcing?.label}{job.freshness ? ` · ${job.freshness.label}` : ''}{job.freshness?.stale ? ' · may be outdated' : ''}</p>
        {imported && job.applyDestination?.url && <a className="underline font-bold block" href={job.applyDestination.url} target="_blank" rel="noopener noreferrer" onClick={() => trackUsage('imported_apply', { jobId: job.id })}>Apply on {job.applyDestination.host} ↗</a>}
        {!imported && job.companySlug && !job.employerHidden && <Link to={`/?company=${encodeURIComponent(job.companySlug)}`} className="underline font-bold">See {job.companyName}'s profile and other jobs</Link>}
      </div>
      <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1.5 text-sm">
        {rows.map(([k, v]) => <React.Fragment key={k}><dt className="text-gray-400">{k}</dt><dd className="text-gray-100">{v}</dd></React.Fragment>)}
      </dl>
      <button type="button" onClick={save} disabled={saved === 'saving' || saved === 'saved'}
        className="min-h-[38px] px-3 rounded-lg border border-white/15 bg-white/5 text-white text-sm font-bold hover:bg-white/10 disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
        {saved === 'saved' ? 'Saved to My jobs' : saved === 'saving' ? 'Saving…' : saved === 'error' ? 'Could not save, try again' : 'Save job'}
      </button>
    </section>
  );
};
