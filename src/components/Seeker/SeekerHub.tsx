import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { User } from '../../types.ts';
import { STATES } from '../../services/orgService.ts';
import { jobsV2, ROLE_FAMILY_LABELS, SENIORITY_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS, PROJECT_LABELS, CRED_LABELS, STATE_CREDS, REASON_TEXT, type Reason } from '../../services/jobsV2.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate } from '../Org/ui.tsx';
import { JobResult } from '../Jobs/JobFinder.tsx';
import { recordPartnerClick } from '../../services/affiliateService.ts';
import { JobMatches } from './JobMatches.tsx';
import { directoryV2 } from '../../services/directoryV2.ts';
import { MatchConsent, MatchSettings, DiscoverySettings, matchFormFrom, matchBody } from './MatchSettings.tsx';

const TABS = [['matches', 'Job Matches'], ['saved', 'Saved jobs'], ['searches', 'Searches & alerts'], ['applications', 'Applications'], ['preferences', 'Preferences']] as const;
type Tab = typeof TABS[number][0];

export const SeekerHub: React.FC<{ user: User | null; authLoading: boolean; onSignIn: () => void }> = ({ user, authLoading, onSignIn }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.hash ? location.search : window.location.search);
  const asked = params.get('tab') === 'recommended' ? 'matches' : params.get('tab');
  const tab = (TABS.some(([t]) => t === asked) ? asked : 'matches') as Tab;
  if (!user) {
    if (authLoading) return <div className="m-auto p-8 w-full max-w-3xl"><LoadingBlock label="Checking your account" /></div>;
    return (
      <div className="m-auto p-8 text-center max-w-sm">
        <h1 className="text-xl font-bold text-white mb-2">My jobs</h1>
        <p className="text-sm text-gray-300 mb-4">Sign in to save jobs and searches, track applications and get matches. Everything here is private to you.</p>
        <button onClick={onSignIn} className={btnPrimary}>Sign in</button>
      </div>
    );
  }
  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex(([t]) => t === tab);
    const next = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i - 1 + TABS.length) % TABS.length] : null;
    if (next) { e.preventDefault(); navigate(`/my-jobs?tab=${next[0]}`, { replace: true }); document.getElementById(`seeker-tab-${next[0]}`)?.focus(); }
  };
  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 py-6 pb-28">
        <h1 className="text-2xl font-black text-white">My jobs</h1>
        <p className="text-xs text-gray-400 mt-1">Private to you. Employers never see your preferences, saved jobs or match scores.</p>
        <div role="tablist" aria-label="My jobs" className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-700" onKeyDown={onKey}>
          {TABS.map(([id, label]) => (
            <button key={id} id={`seeker-tab-${id}`} role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} aria-controls="seeker-panel"
              onClick={() => navigate(`/my-jobs?tab=${id}`, { replace: true })}
              className={`shrink-0 px-3 py-2 text-sm font-bold border-b-2 -mb-px focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${tab === id ? 'border-brand-accent text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>{label}</button>
          ))}
        </div>
        <div id="seeker-panel" role="tabpanel" aria-labelledby={`seeker-tab-${tab}`} className="pt-5">
          {tab === 'matches' && <JobMatches fallback={<Recommended />} />}
          {tab === 'saved' && <SavedJobs />}
          {tab === 'searches' && <Searches />}
          {tab === 'applications' && <><InterviewCalendar /><Applications /></>}
          {tab === 'preferences' && <Preferences />}
        </div>
      </div>
    </div>
  );
};

function useLoad<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { setError(''); fn().then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);
  const view = error ? <Notice tone="error">Could not load: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice> : !data ? <LoadingBlock /> : null;
  return { data, view, reload: load, setData };
}

const reasonLine = (r: Reason) => `${REASON_TEXT[r.code] || r.code.toLowerCase().replace(/_/g, ' ')}${r.detail ? ` (${ROLE_FAMILY_LABELS[r.detail] || r.detail})` : ''}`;
const Recommended: React.FC = () => {
  const { data, view, reload } = useLoad(jobsV2.recommendations);
  if (view) return view;
  if (!data!.consent) return (
    <div className="p-5 rounded-xl border border-dashed border-gray-600">
      <p className="font-bold text-white">Matches are off</p>
      <p className="text-sm text-gray-400 mt-1">Turn on matching in Preferences to see open roles that fit your location, role and credentials, with the reasons for each.</p>
      <Link to="/my-jobs?tab=preferences" className={`${btnPrimary} mt-3`}>Set preferences</Link>
    </div>
  );
  if (!data!.recommendations.length) return (
    <div className="p-5 rounded-xl border border-dashed border-gray-600 text-sm text-gray-300">
      <p className="font-bold text-white">{data!.pending ? 'Finding matches…' : 'No matching open roles right now'}</p>
      <p className="mt-1 text-gray-400">{data!.pending ? 'This takes a moment after you change preferences.' : 'Try a wider radius or more role families. We will alert you when a match opens if alerts are on.'}</p>
      <div className="mt-3 flex gap-2">{data!.pending && <button className={btnSecondary} onClick={reload}>Refresh</button>}<Link to="/my-jobs?tab=preferences" className={btnSecondary}>Adjust preferences</Link></div>
    </div>
  );
  return (
    <div className="space-y-3">
      {data!.recommendations.map((r) => (
        <JobResult key={r.job.id} job={r.job} extra={
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-bold text-brand-accent">Why this matches</summary>
            <ul className="mt-1 text-xs text-gray-200 space-y-0.5">{(r.why || r.reasons.filter((x) => (x.points || 0) > 0).slice(0, 3)).map((x) => <li key={x.code}>✓ {reasonLine(x)}</li>)}</ul>
            {(r.unknowns || []).length > 0 && <ul className="mt-1 text-xs text-amber-200 space-y-0.5" aria-label="Unknowns to check">{r.unknowns!.map((x) => <li key={x.code}>? {reasonLine(x)}</li>)}</ul>}
            <details className="mt-1"><summary className="cursor-pointer text-xs text-gray-400">All signals · score {r.score}</summary>
              <ul className="text-xs text-gray-400">{r.reasons.map((x) => <li key={x.code}>{reasonLine(x)}{x.points ? ` +${x.points}` : ''}</li>)}</ul></details>
            <p className="text-xs text-gray-600 mt-1">Model {r.version} · computed {fmtDate(r.computedAt)}. Matches are for you only and are not shared with employers.</p>
          </details>
        } />
      ))}
    </div>
  );
};

const SAVED_LABEL: Record<string, string> = { saved: 'Saved', applied_external: 'Applied on their site', interviewing: 'Interviewing', offer: 'Offer', not_selected: 'Not selected', archived: 'Archived' };
const SavedJobs: React.FC = () => {
  const { data, view, reload } = useLoad(jobsV2.savedJobs);
  const [err, setErr] = useState('');
  if (view) return view;
  if (!data!.saved.length) return <p className="text-sm text-gray-400">No saved jobs yet. Use “Save” on any job. <Link to="/jobs" className="underline text-brand-accent">Browse jobs</Link></p>;
  const update = async (jobId: string, status: string) => { setErr(''); try { await jobsV2.saveJob(jobId, status); reload(); } catch (e: any) { setErr(e.message); } };
  return (
    <div className="space-y-2">
      {err && <Notice tone="error">{err}</Notice>}
      {data!.saved.map((s) => (
        <div key={s.jobId} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-0">
            {s.job?.partner ? <span className="font-bold text-white">{s.job.title}</span>
              : s.job ? <Link to={`/jobs?job=${encodeURIComponent(s.job.slug || s.jobId)}`} className="font-bold text-white hover:underline">{s.job.title}</Link> : <span className="font-bold text-gray-400">Removed job</span>}
            <p className="text-xs text-gray-400">{s.job?.companyName} · {s.job?.location}{s.job?.partner ? ` · via ${s.job.providerName}` : ''} · saved {fmtDate(s.savedAt)} {s.job && !s.job.open && <StatusChip tone="bad">{s.job.partner ? 'No longer available' : 'No longer open'}</StatusChip>}</p>
            {s.job?.imported && s.job.applyUrl && <a href={s.job.applyUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-amber-200 underline">Apply on the original site ↗</a>}
            {s.job?.partner && s.job.open && s.job.applyUrl && <p className="text-xs"><a href={s.job.applyUrl} target="_blank" rel="noopener noreferrer sponsored" onClick={() => recordPartnerClick(s.jobId)} className="text-amber-200 underline">Apply on partner site ↗</a> <span className="text-gray-400">{s.job.disclosure}</span></p>}
            {s.job?.partner && !s.job.open && <Link to={s.job.searchUrl} className="text-xs text-brand-accent underline">Search for similar jobs</Link>}
          </div>
          <label className="text-xs text-gray-400">Status
            <select className={`${inputCls} mt-1`} value={s.status} onChange={(e) => update(s.jobId, e.target.value)}>{Object.entries(SAVED_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <button className={btnDanger} onClick={async () => { await jobsV2.unsaveJob(s.jobId).catch((e) => setErr(e.message)); reload(); }}>Remove</button>
        </div>
      ))}
    </div>
  );
};

const Searches: React.FC = () => {
  const { data, view, reload } = useLoad(jobsV2.searches);
  const [err, setErr] = useState('');
  if (view) return view;
  if (!data!.searches.length) return <p className="text-sm text-gray-400">No saved searches. Run a search on the <Link to="/jobs" className="underline text-brand-accent">Jobs board</Link> (“Search near a place”) and choose “Save search + alert”.</p>;
  return (
    <div className="space-y-2">
      {err && <Notice tone="error">{err}</Notice>}
      <p className="text-xs text-gray-400">Alerts also need “Alert me about matches” turned on in Preferences.</p>
      {data!.searches.map((s) => (
        <div key={s.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-0"><p className="font-bold text-white">{s.name}</p>
            <p className="text-xs text-gray-400">{[s.query.near && `${s.query.radius || ''} mi of ${s.query.near}`, s.query.q, s.query.roleFamily && ROLE_FAMILY_LABELS[s.query.roleFamily], s.query.minPay && `≥ $${s.query.minPay}${s.query.payType === 'hourly' ? '/hr' : '/yr'}`].filter(Boolean).join(' · ') || 'All jobs'}</p></div>
          <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={s.alert}
            onChange={async (e) => { try { await jobsV2.setSearchAlert(s.id, e.target.checked); reload(); } catch (x: any) { setErr(x.message); } }} />Alert</label>
          <button className={btnDanger} onClick={async () => { await jobsV2.deleteSearch(s.id).catch((x) => setErr(x.message)); reload(); }}>Delete</button>
        </div>
      ))}
    </div>
  );
};

/** Private .ics feed of the user's interviews, for subscribing from a phone or Google Calendar. */
const InterviewCalendar: React.FC = () => {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const run = async (reset: boolean) => {
    if (reset && !confirm('Reset your calendar link? The old link stops working, so any calendar using it stops updating until you add the new one.')) return;
    setBusy(true); setMsg(null);
    try {
      const r = reset ? await directoryV2.resetCalendar() : await directoryV2.calendarUrl();
      setUrl(r.url);
      if (reset) setMsg({ tone: 'success', text: 'New link ready. Add it to your calendar again.' });
    } catch (e: any) { setMsg({ tone: 'error', text: e.message || 'Could not get your calendar link.' }); }
    setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg({ tone: 'success', text: 'Link copied.' }); } catch { setMsg({ tone: 'info', text: 'Select the link and copy it.' }); }
  };
  return (
    <section className="mb-4 p-4 rounded-xl bg-gray-900/60 border border-gray-700" aria-labelledby="cal-h">
      <h2 id="cal-h" className="font-bold text-white">Interview calendar</h2>
      <p className="text-sm text-gray-300 mt-1">Add your interviews to your phone's calendar.</p>
      {!url ? <button className={`${btnSecondary} mt-3`} disabled={busy} onClick={() => run(false)}>{busy ? 'Getting link…' : 'Get calendar link'}</button> : <>
        <input readOnly aria-label="Calendar link" className={`${inputCls} mt-3 font-mono text-xs`} value={url} onFocus={(e) => e.currentTarget.select()} />
        <div className="mt-2 flex flex-wrap gap-2">
          <button className={btnPrimary} onClick={copy}>Copy</button>
          <a className={btnSecondary} href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https:/, 'webcal:'))}`} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
          <button className={btnDanger} disabled={busy} onClick={() => run(true)}>Reset link</button>
        </div>
      </>}
      {msg && <div className="mt-2"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </section>
  );
};

const Applications: React.FC = () => {
  const { data, view } = useLoad(jobsV2.myApplications);
  if (view) return view;
  if (!data!.applications.length) return <p className="text-sm text-gray-400">No applications on Surveyor Scout yet. Jobs you apply to on other sites can be tracked from Saved jobs.</p>;
  return (
    <ul className="space-y-2">
      {data!.applications.map((a) => (
        <li key={a.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
          <div className="flex flex-wrap items-center gap-2"><p className="font-bold text-white flex-1">{a.jobTitle} <span className="text-gray-400 font-normal">· {a.companyName}</span></p>
            <StatusChip tone={a.status === 'Rejected' || a.status === 'Withdrawn' ? 'bad' : a.status === 'Hired' || a.status === 'Offer' ? 'good' : 'warn'}>{a.status}</StatusChip></div>
          <p className="text-xs text-gray-400 mt-1">Applied {fmtDate(a.date)}{a.receipt ? ` · Receipt ${a.receipt.number}` : ''}{a.updatedAt && a.updatedAt !== a.date ? ` · updated ${fmtDate(a.updatedAt)}` : ''}</p>
          {(a.resumeDataUrl || a.attachments?.length) && <p className="text-xs text-gray-400 mt-1">Private files: {a.resumeDataUrl && <a className="underline" href={a.resumeDataUrl} target="_blank" rel="noopener noreferrer">{a.resumeFileName || 'résumé'}</a>}
            {(a.attachments || []).map((f: any) => <a key={f.url} className="underline ml-2" href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a>)}</p>}
        </li>
      ))}
    </ul>
  );
};

const Preferences: React.FC = () => {
  const { data, view, setData } = useLoad(jobsV2.prefs);
  const [f, setF] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  useEffect(() => {
    if (!data || f) return;
    const p = data.preferences || {};
    setF({ home: p.home?.label || '', radius: p.radius || 50, roleFamilies: p.roleFamilies || [], seniority: p.seniority || '', workStyles: p.workStyles || [], projectTypes: p.projectTypes || [],
      minPayAmount: p.minPay?.amount || '', minPayType: p.minPay?.type || 'hourly', maxTravel: p.maxTravel || '',
      credsKnown: Array.isArray(p.credentials), credentials: p.credentials || [], recommend: data.consent.recommendations, alerts: data.consent.alerts,
      skills: (p.skills || []).join(', '), noOvernight: !!p.dealBreakers?.noOvernight, onlyMyWorkStyles: !!p.dealBreakers?.onlyMyWorkStyles, alertFrequency: p.alertFrequency || 'instant', ...matchFormFrom(p) });
  }, [data]);
  if (view) return view;
  if (!f) return <LoadingBlock />;
  const toggle = (k: string, v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x: string) => x !== v) : [...f[k], v] });
  const chips = (k: string, labels: Record<string, string>) => (
    <div className="flex flex-wrap gap-2">{Object.entries(labels).map(([v, l]) => (
      <button key={v} type="button" aria-pressed={f[k].includes(v)} onClick={() => toggle(k, v)}
        className={`px-3 min-h-[34px] rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${f[k].includes(v) ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300'}`}>{l}</button>
    ))}</div>
  );
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const r = await jobsV2.savePrefs({
        preferences: { home: f.home ? { label: f.home } : null, radius: Number(f.radius), roleFamilies: f.roleFamilies, seniority: f.seniority || null, workStyles: f.workStyles,
          projectTypes: f.projectTypes, minPay: f.minPayAmount ? { type: f.minPayType, amount: Number(f.minPayAmount) } : null, maxTravel: f.maxTravel || null,
          credentials: f.credsKnown ? f.credentials.filter((c: any) => c.kind && c.jurisdiction) : null,
          skills: f.skills, dealBreakers: { noOvernight: f.noOvernight, onlyMyWorkStyles: f.strict.ws }, alertFrequency: f.alertFrequency, ...matchBody(f) },
        consent: { recommendations: f.recommend, alerts: f.recommend && f.alerts },
      });
      setData({ ...data!, ...r, updatedAt: new Date().toISOString() } as any);
      setMsg({ tone: 'success', text: f.recommend ? 'Saved. Matches are being updated.' : 'Saved. Matching and alerts are off and your matches were removed.' });
    } catch (x: any) { setMsg({ tone: 'error', text: x.message }); } finally { setBusy(false); }
  };
  return (
    <form className="space-y-5" onSubmit={save}>
      <fieldset className="p-4 rounded-xl border border-gray-700 space-y-2">
        <legend className="px-1 text-sm font-bold text-white">Consent</legend>
        <MatchConsent f={f} setF={setF} />
        <button type="button" className="ml-6 text-xs underline text-gray-400" onClick={async () => { await jobsV2.unsubscribe().catch(() => {}); setF({ ...f, alerts: false }); setMsg({ tone: 'success', text: 'Unsubscribed from all job alerts, including saved searches.' }); }}>Unsubscribe from all job alerts</button>
        <p className="text-xs text-gray-400">These preferences are private. Employer discovery and the talent visibility on your <Link to="/resume" className="underline">résumé page</Link> are separate settings.</p>
      </fieldset>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Home (City, ST)" className="sm:col-span-2"><input className={inputCls} value={f.home} onChange={(e) => setF({ ...f, home: e.target.value })} placeholder="Charlotte, NC" /></Field>
        <Field label="Radius"><select className={inputCls} value={f.radius} onChange={(e) => setF({ ...f, radius: e.target.value })}>{[10, 25, 50, 75, 100, 200].map((r) => <option key={r} value={r}>{r} mi</option>)}</select></Field>
      </div>
      <div><p className="text-xs font-semibold text-gray-300 mb-2">Target roles</p>{chips('roleFamilies', ROLE_FAMILY_LABELS)}</div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Seniority"><select className={inputCls} value={f.seniority} onChange={(e) => setF({ ...f, seniority: e.target.value })}><option value="">Any</option>{Object.entries(SENIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Minimum pay"><div className="flex gap-1"><input className={inputCls} type="number" min={0} value={f.minPayAmount} onChange={(e) => setF({ ...f, minPayAmount: e.target.value })} />
          <select className={`${inputCls} w-20`} aria-label="Pay basis" value={f.minPayType} onChange={(e) => setF({ ...f, minPayType: e.target.value })}><option value="hourly">/hr</option><option value="annual">/yr</option></select></div></Field>
        <Field label="Travel up to"><select className={inputCls} value={f.maxTravel} onChange={(e) => setF({ ...f, maxTravel: e.target.value })}><option value="">Any</option>{Object.entries(TRAVEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      </div>
      <div><p className="text-xs font-semibold text-gray-300 mb-2">Work styles</p>{chips('workStyles', WORK_STYLE_LABELS)}</div>
      <Field label="Equipment and software you know" hint="Comma separated, e.g. Trimble S7, Civil 3D"><input className={inputCls} value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} /></Field>
      <fieldset className="space-y-1"><legend className="text-xs font-semibold text-gray-300 mb-1">Deal-breakers (never show these)</legend>
        <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={f.noOvernight} onChange={(e) => setF({ ...f, noOvernight: e.target.checked })} />Jobs that say they need overnight travel</label>
        <p className="text-xs text-gray-400">Jobs that don't say are still shown, flagged as unknown.</p>
      </fieldset>
      <div><p className="text-xs font-semibold text-gray-300 mb-2">Specialties and project types</p>{chips('projectTypes', PROJECT_LABELS)}</div>
      <MatchSettings f={f} setF={setF} />
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-gray-300 mb-1">Licenses and certifications</legend>
        <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={f.credsKnown} onChange={(e) => setF({ ...f, credsKnown: e.target.checked })} />
          I'll list what I hold (leave unchecked to skip; we then won't rule jobs out for credentials)</label>
        {f.credsKnown && <>
          {f.credentials.length === 0 && <p className="text-xs text-gray-400">None listed: jobs that require a license at start will be left out.</p>}
          {f.credentials.map((c: any, i: number) => (
            <div key={i} className="flex flex-wrap gap-2 items-end">
              <select className={`${inputCls} flex-1 min-w-[12rem]`} aria-label="Credential" value={c.kind} onChange={(e) => setF({ ...f, credentials: f.credentials.map((x: any, j: number) => (j === i ? { ...x, kind: e.target.value } : x)) })}>
                {Object.entries(CRED_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <select className={`${inputCls} w-24`} aria-label="State" value={c.jurisdiction} onChange={(e) => setF({ ...f, credentials: f.credentials.map((x: any, j: number) => (j === i ? { ...x, jurisdiction: e.target.value } : x)) })}>
                <option value="">State</option>{!STATE_CREDS.has(c.kind) && <option value="ANY">National</option>}{STATES.map((s) => <option key={s}>{s}</option>)}</select>
              <button type="button" className={btnDanger} onClick={() => setF({ ...f, credentials: f.credentials.filter((_: any, j: number) => j !== i) })}>Remove</button>
            </div>
          ))}
          <button type="button" className={btnSecondary} onClick={() => setF({ ...f, credentials: [...f.credentials, { kind: 'SIT', jurisdiction: '' }] })}>+ Add credential</button>
        </>}
      </fieldset>
      <DiscoverySettings f={f} setF={setF} savedAt={data?.updatedAt} />
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      <button className={btnPrimary} disabled={busy}>{busy ? 'Saving…' : 'Save preferences'}</button>
    </form>
  );
};
