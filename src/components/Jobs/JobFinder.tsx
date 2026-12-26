import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../services/api.ts';
import { session } from '../../services/session.ts';
import { jobsV2, ROLE_FAMILY_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS, SENIORITY_LABELS, PROJECT_LABELS, payText, travelText, relocationBadge, type SearchQuery } from '../../services/jobsV2.ts';
import { Notice, btnPrimary, btnSecondary, inputCls } from '../Org/ui.tsx';
import { PartnerGroup } from './PartnerJobs.tsx';
import type { PartnerJob } from '../../services/affiliateService.ts';

const empty: SearchQuery = { q: '', near: '', radius: 50, minPay: '', payType: 'hourly', maxTravel: '', workStyle: '', roleFamily: '', source: '', seniority: '', payBasis: '', noOvernight: '', projectType: '', skill: '', noLicenseAtStart: '', relocation: '' };
const KEYS = Object.keys(empty) as (keyof SearchQuery)[];
// The search lives in the URL so it can be shared, bookmarked and restored with Back.
const fromUrl = (search: string): SearchQuery | null => {
  const p = new URLSearchParams(search);
  if (!KEYS.some((k) => p.get(k))) return null;
  const q: any = { ...empty };
  for (const k of KEYS) if (p.get(k) !== null) q[k] = k === 'radius' ? Number(p.get(k)) || 50 : p.get(k);
  return q;
};

/** Location + radius search across state lines, with pay and travel filters. Replaces the board list while active. */
export const JobFinder: React.FC<{ onActiveChange: (active: boolean) => void }> = ({ onActiveChange }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const urlSearch = window.location.hash ? location.search : window.location.search;
  // Phones start collapsed to a one-line summary so the first job is on screen; wider screens start open.
  const [open, setOpen] = useState(() => window.innerWidth >= 768 || !!fromUrl(urlSearch));
  const [query, setQuery] = useState<SearchQuery>(() => fromUrl(urlSearch) || empty);
  const [more, setMore] = useState(false);
  const writeUrl = (q: SearchQuery) => {
    const p = new URLSearchParams(urlSearch);
    for (const k of KEYS) { const v = (q as any)[k]; if (v !== '' && v !== undefined && v !== null && !(k === 'radius' && !q.near) && !(k === 'payType' && !q.minPay)) p.set(k, String(v)); else p.delete(k); }
    navigate(`/jobs?${p.toString()}`, { replace: true });
  };
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'error' | 'done'; jobs: any[]; error?: string; field?: string; origin?: string | null; partners?: PartnerJob[]; partnerNext?: number | null; partnerLabel?: string }>({ status: 'idle', jobs: [] });
  const [moreBusy, setMoreBusy] = useState(false);
  const [saved, setSaved] = useState<'no' | 'saving' | 'yes'>('no');
  const set = (k: keyof SearchQuery) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setQuery({ ...query, [k]: e.target.value });
  const submit = async (e?: React.FormEvent, q: SearchQuery = query) => {
    e?.preventDefault();
    setState((s) => ({ ...s, status: 'loading' })); setSaved('no'); onActiveChange(true); writeUrl(q);
    try {
      const r = await jobsV2.search({ ...q, radius: q.near ? q.radius : '' });
      setState({ status: 'done', jobs: r.jobs, origin: r.origin?.label || null, partners: r.partnerJobs || [], partnerNext: r.partnerNext ?? null, partnerLabel: r.partnerLabel });
    } catch (err: any) {
      setState({ status: 'error', jobs: [], error: err.message, field: err instanceof ApiError ? err.details?.field : undefined });
    }
  };
  // Next page of partner listings for the same search (stable order on the server, no repeats).
  const morePartners = async () => {
    setMoreBusy(true);
    try {
      const r = await jobsV2.search({ ...query, radius: query.near ? query.radius : '', partnerOffset: state.partnerNext } as any);
      setState((s) => ({ ...s, partners: [...(s.partners || []), ...(r.partnerJobs || []).filter((j) => !(s.partners || []).some((k) => k.id === j.id))], partnerNext: r.partnerNext ?? null }));
    } catch { /* keep what is shown */ } finally { setMoreBusy(false); }
  };
  const partnerGroup = state.status === 'done' && state.partners?.length
    ? <PartnerGroup jobs={state.partners} label={state.partnerLabel} onMore={state.partnerNext != null ? morePartners : null} loadingMore={moreBusy} /> : null;
  const clear = () => { setQuery(empty); setState({ status: 'idle', jobs: [] }); onActiveChange(false); writeUrl(empty); };
  // Opening a shared link runs its search.
  React.useEffect(() => { if (fromUrl(urlSearch)) submit(); }, []);
  const saveSearch = async () => {
    if (!session.get().user) { setState((s) => ({ ...s, error: 'Sign in to save searches and get alerts.' })); return; }
    setSaved('saving');
    try { await jobsV2.saveSearch(query.q || query.near || 'Job search', query, true); setSaved('yes'); }
    catch (err: any) { setSaved('no'); setState((s) => ({ ...s, error: err.message })); }
  };

  return (
    <section aria-label="Search jobs by location" className="mb-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`${btnSecondary} min-h-[44px] flex-1 md:flex-none justify-start md:justify-center gap-2 font-semibold`}>
          {open ? 'Hide location search' : query.near
            ? <><span className="truncate">Near {query.near} · {query.radius} mi{query.roleFamily ? ` · ${ROLE_FAMILY_LABELS[query.roleFamily as keyof typeof ROLE_FAMILY_LABELS] || ''}` : ''}</span><span className="ml-auto text-brand-accent" aria-hidden="true">Edit</span></>
            : 'Search near a place'}
        </button>
        <Link to="/post-job" className={`${btnPrimary} hidden md:inline-flex`}>Post a job</Link>
        {session.get().user ? <Link to="/my-jobs?tab=matches" className={`${btnSecondary} min-h-[44px]`}>See my matches</Link>
          : <Link to="/my-jobs" className={`${btnSecondary} hidden md:inline-flex`}>My jobs</Link>}
      </div>
      {open && (
        <form onSubmit={submit} className="mt-3 p-3 rounded-xl bg-gray-900/60 border border-gray-700 grid grid-cols-2 sm:grid-cols-4 gap-2" role="search">
          <label className="col-span-2"><span className="text-xs font-semibold text-gray-400">Near (City, ST)</span>
            <input className={inputCls} value={query.near as string} onChange={set('near')} placeholder="Charlotte, NC" aria-invalid={state.field === 'near'} /></label>
          <label><span className="text-xs font-semibold text-gray-400">Radius</span>
            <select className={inputCls} value={String(query.radius)} onChange={set('radius')}>{[10, 25, 50, 100, 200].map((r) => <option key={r} value={r}>{r} mi</option>)}</select></label>
          <label><span className="text-xs font-semibold text-gray-400">Keywords</span><input className={inputCls} value={query.q} onChange={set('q')} placeholder="Civil 3D" /></label>
          <label><span className="text-xs font-semibold text-gray-400">Role</span>
            <select className={inputCls} value={query.roleFamily} onChange={set('roleFamily')}><option value="">Any role</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className="text-xs font-semibold text-gray-400">Minimum pay</span>
            <div className="flex gap-1"><input className={inputCls} type="number" min={0} value={query.minPay as string} onChange={set('minPay')} placeholder={query.payType === 'hourly' ? '25' : '55000'} />
              <select className={`${inputCls} w-20`} value={query.payType} onChange={set('payType')} aria-label="Pay basis"><option value="hourly">/hr</option><option value="annual">/yr</option></select></div></label>
          <label><span className="text-xs font-semibold text-gray-400">Travel up to</span>
            <select className={inputCls} value={query.maxTravel} onChange={set('maxTravel')}><option value="">Any</option>{Object.entries(TRAVEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label><span className="text-xs font-semibold text-gray-400">Work style</span>
            <select className={inputCls} value={query.workStyle} onChange={set('workStyle')}><option value="">Any</option>{Object.entries(WORK_STYLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          {more && <>
            <label><span className="text-xs font-semibold text-gray-400">Level</span>
              <select className={inputCls} value={query.seniority} onChange={set('seniority')}><option value="">Any</option>{Object.entries(SENIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label><span className="text-xs font-semibold text-gray-400">Pay basis</span>
              <select className={inputCls} value={query.payBasis} onChange={set('payBasis')}><option value="">Hourly or annual</option><option value="hourly">Hourly only</option><option value="annual">Annual salary only</option></select></label>
            <label><span className="text-xs font-semibold text-gray-400">Project type</span>
              <select className={inputCls} value={query.projectType} onChange={set('projectType')}><option value="">Any</option>{Object.entries(PROJECT_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label><span className="text-xs font-semibold text-gray-400">Equipment or software</span><input className={inputCls} value={query.skill} onChange={set('skill')} placeholder="Trimble, Civil 3D" /></label>
            <label className="flex items-center gap-2 text-xs text-gray-300 col-span-2"><input type="checkbox" className="accent-[#ff9900]" checked={query.noOvernight === '1'} onChange={(e) => setQuery({ ...query, noOvernight: e.target.checked ? '1' : '' })} />No overnight travel (jobs that don't say stay in)</label>
            <label className="flex items-center gap-2 text-xs text-gray-300 col-span-2"><input type="checkbox" className="accent-[#ff9900]" checked={query.noLicenseAtStart === '1'} onChange={(e) => setQuery({ ...query, noLicenseAtStart: e.target.checked ? '1' : '' })} />No license required to start</label>
          </>}
          <label><span className="text-xs font-semibold text-gray-400">Source</span>
            <select className={inputCls} value={query.source} onChange={set('source')}><option value="">All jobs</option><option value="native">Posted here</option><option value="imported">Imported</option></select></label>
          <label className="flex items-center gap-2 text-xs text-gray-300 col-span-2 sm:col-span-4"><input type="checkbox" className="accent-[#ff9900]" checked={query.relocation === '1'} onChange={(e) => setQuery({ ...query, relocation: e.target.checked ? '1' : '' })} />Relocation offered (includes jobs outside your radius that pay to move you)</label>
          <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-2">
            <button className={btnPrimary} disabled={state.status === 'loading'}>{state.status === 'loading' ? 'Searching…' : 'Search'}</button>
            <button type="button" className={btnSecondary} aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer filters' : 'More filters'}</button>
            {state.status !== 'idle' && <button type="button" className={btnSecondary} onClick={clear}>Clear</button>}
            {state.status === 'done' && <button type="button" className={btnSecondary} disabled={saved !== 'no'} onClick={saveSearch}>{saved === 'yes' ? 'Saved with alerts' : saved === 'saving' ? 'Saving…' : 'Save search + alert'}</button>}
          </div>
        </form>
      )}
      {state.status !== 'idle' && (
        <div className="mt-3 space-y-2" aria-live="polite" aria-busy={state.status === 'loading'}>
          {state.status === 'loading' && [0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-gray-800/70 animate-pulse" />)}
          {state.status === 'error' && <Notice tone="error">{state.error} {state.field !== 'near' && <button className="underline font-bold" onClick={() => submit()}>Try again</button>}</Notice>}
          {state.status === 'done' && state.error && <Notice tone="warn">{state.error}</Notice>}
          {!state.jobs.length && partnerGroup}
          {state.status === 'done' && !state.jobs.length && (
            <div className="p-4 rounded-xl border border-dashed border-gray-700 text-sm text-gray-300">
              <p className="font-bold text-white">No open roles match{state.origin ? ` within ${query.radius} mi of ${state.origin}` : ''}.</p>
              {query.minPay && <p className="mt-1 text-xs text-gray-400">A minimum pay filter leaves out jobs that don't state pay.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {query.near && Number(query.radius) < 200 && <button type="button" className={btnSecondary} onClick={() => { const wider = { ...query, radius: 200 }; setQuery(wider); submit(undefined, wider); }}>Expand radius to 200 mi</button>}
                <button type="button" className={btnSecondary} onClick={() => { const keep = { ...empty, near: query.near, radius: query.radius }; setQuery(keep); submit(undefined, keep); }}>Clear filters</button>
                <button type="button" className={btnPrimary} disabled={saved !== 'no'} onClick={saveSearch}>{saved === 'yes' ? 'Saved with alerts' : 'Save search + alert'}</button>
              </div>
            </div>
          )}
          {state.status === 'done' && state.jobs.length > 0 && <p className="text-xs text-gray-400">{state.jobs.length} open role{state.jobs.length > 1 ? 's' : ''}{state.origin ? ` near ${state.origin}` : ''}</p>}
          {state.status === 'done' && state.jobs.map((j) => <JobResult key={j.id} job={j} />)}
          {state.jobs.length > 0 && partnerGroup}
        </div>
      )}
    </section>
  );
};

export const JobResult: React.FC<{ job: any; extra?: React.ReactNode }> = ({ job, extra }) => (
  <article className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
    <div className="flex flex-wrap items-start gap-2">
      <div className="flex-1 min-w-0">
        <Link to={`/jobs?job=${encodeURIComponent(job.slug || job.id)}`} className="font-bold text-white hover:underline focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">{job.title}</Link>
        <p className="text-xs text-gray-300">
          {job.employerHidden ? job.companyName : <Link to={`/?company=${encodeURIComponent(job.companySlug || job.companyId)}`} className="text-brand-accent hover:underline">{job.companyName}</Link>}
          {' · '}{job.workPlace || job.location || 'Location not stated'}
          {job.distanceMiles !== null && job.distanceMiles !== undefined && ` · ${job.distanceMiles} mi`}
          {job.crossState && <span className="ml-1 text-sky-300">· across state line</span>}
        </p>
      </div>
      {relocationBadge(job.relocation) && <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-sky-500/15 text-sky-200">{relocationBadge(job.relocation)}</span>}
      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${job.sourcing?.kind === 'imported' ? 'bg-amber-500/15 text-amber-200' : 'bg-emerald-500/15 text-emerald-300'}`}>{job.sourcing?.kind === 'imported' ? 'Imported' : 'Posted here'}</span>
    </div>
    <p className="text-xs text-gray-400 mt-1">{payText(job.compensation)} · {travelText(job.travel)}{job.roleFamily && ROLE_FAMILY_LABELS[job.roleFamily] ? ` · ${ROLE_FAMILY_LABELS[job.roleFamily]}` : ''}</p>
    <p className={`text-xs mt-1 ${job.freshness?.stale ? 'text-amber-300' : 'text-gray-400'}`}>{job.sourcing?.label}{job.freshness ? ` · ${job.freshness.label}` : ''}{job.freshness?.stale ? ' · may be outdated' : ''}</p>
    {extra}
  </article>
);
