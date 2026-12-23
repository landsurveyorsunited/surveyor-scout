import React, { useEffect, useState } from 'react';
import { session } from '../../services/session.ts';
import { jobsV2 } from '../../services/jobsV2.ts';
import { partnerJobs, recordPartnerClick, type PartnerJob } from '../../services/affiliateService.ts';

const DISCLOSURE = 'Surveyor Scout may earn a commission from this listing.';
const posted = (iso: string | null) => {
  if (!iso) return '';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  return days <= 0 ? 'Posted today' : days === 1 ? 'Posted yesterday' : days < 30 ? `Posted ${days} days ago` : `Posted ${new Date(iso).toLocaleDateString()}`;
};

/** A job from an approved publisher partner. The apply link is the provider's original tracked URL, untouched. */
export const PartnerJobCard: React.FC<{ job: PartnerJob }> = ({ job }) => {
  const [saved, setSaved] = useState<'' | 'saving' | 'saved' | 'error' | 'signin'>('');
  const save = async () => {
    if (!session.get().user) { setSaved('signin'); return; }
    setSaved('saving');
    try { await jobsV2.saveJob(job.id); setSaved('saved'); } catch { setSaved('error'); }
  };
  return (
    <article data-scout-card className="p-3 sm:p-4 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-0">
          <h4 className="font-bold text-white">{job.title}</h4>
          <p className="text-xs text-gray-300">
            {job.companyName} · {job.location}
            {job.approximate && <span className="ml-1 text-amber-300">· approximate location</span>}
          </p>
        </div>
        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-sky-500/15 text-sky-200">via {job.attribution || job.provider.name}</span>
      </div>
      {job.excerpt && <p className="text-xs text-gray-400 mt-1 line-clamp-2">{job.excerpt}</p>}
      {job.postedAt && <p className="text-xs text-gray-400 mt-1">{posted(job.postedAt)}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a href={job.applyUrl} target="_blank" rel="noopener noreferrer sponsored" onClick={() => recordPartnerClick(job.id)}
          className="min-h-[40px] inline-flex items-center btn-gold-shimmer py-1.5 px-4 rounded-lg text-xs sm:text-sm font-extrabold whitespace-nowrap">Apply on partner site ↗</a>
        {job.canSave && (
          <button type="button" onClick={save} disabled={saved === 'saving' || saved === 'saved'}
            className="min-h-[40px] px-3 rounded-lg bg-gray-800 border border-gray-700 text-white font-bold text-xs disabled:opacity-60">
            {saved === 'saved' ? 'Saved' : saved === 'saving' ? 'Saving…' : 'Save'}</button>
        )}
        <p className="basis-full text-[11px] text-gray-400">{job.disclosure || DISCLOSURE}{saved === 'signin' ? ' · Sign in to save jobs.' : saved === 'error' ? ' · Could not save this job.' : ''}</p>
      </div>
    </article>
  );
};

export const PartnerGroup: React.FC<{ jobs: PartnerJob[]; label?: string; onMore?: (() => void) | null; loadingMore?: boolean }> = ({ jobs, label, onMore, loadingMore }) => (
  <section aria-label="Jobs from partner sites" className="space-y-3">
    <h3 className="pt-2 text-xs font-bold uppercase tracking-wide text-gray-400">{label || 'More jobs from partner sites'}</h3>
    {jobs.map((j) => <PartnerJobCard key={j.id} job={j} />)}
    {onMore && <button type="button" onClick={onMore} disabled={loadingMore} className="min-h-[40px] px-4 rounded-lg bg-gray-800 border border-gray-700 text-white font-bold text-xs">{loadingMore ? 'Loading…' : 'More partner jobs'}</button>}
  </section>
);

/** Fills a thin job-board result with matching partner listings. Renders nothing unless an admin has published a provider. */
export const BoardBackfill: React.FC<{ searchTerm: string; directCount: number; disabled?: boolean }> = ({ searchTerm, directCount, disabled }) => {
  const [state, setState] = useState<{ jobs: PartnerJob[]; next: number | null; label?: string }>({ jobs: [], next: null });
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    if (disabled) { setState({ jobs: [], next: null }); return; }
    let live = true;
    const t = setTimeout(() => {
      partnerJobs(searchTerm.trim(), directCount).then((r) => { if (live) setState({ jobs: r.jobs, next: r.next, label: r.label }); }).catch(() => live && setState({ jobs: [], next: null }));
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [searchTerm, directCount, disabled]);
  if (!state.jobs.length) return null;
  const more = state.next === null ? null : async () => {
    setLoadingMore(true);
    try {
      const r = await partnerJobs(searchTerm.trim(), directCount, state.next!);
      setState((s) => ({ ...s, jobs: [...s.jobs, ...r.jobs.filter((j) => !s.jobs.some((k) => k.id === j.id))], next: r.next }));
    } catch { /* keep what is shown */ } finally { setLoadingMore(false); }
  };
  return <PartnerGroup jobs={state.jobs} label={state.label} onMore={more} loadingMore={loadingMore} />;
};
