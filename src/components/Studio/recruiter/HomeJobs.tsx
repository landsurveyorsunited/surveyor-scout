/** Recruiter Studio: Home (counts and "do next") and Jobs (list, post, import, duplicate, pause). */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { btnPrimary, btnSecondary, Notice, StatusChip, LoadingBlock, fmtDate, inputCls } from '../../Org/ui.tsx';
import { Stat } from '../StudioShell.tsx';
import type { StudioOverview } from '../studioApi.ts';
import { recruiterApi, openListJob, parseCsv, type AgencyJob } from './api.ts';

export const RecruiterHome: React.FC<{ ov: StudioOverview; go: (tab: string, job?: string) => void }> = ({ ov, go }) => {
  const h = ov.home || {};
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Stat label="Live jobs" value={`${h.liveJobs ?? 0}/${h.liveLimit ?? '–'}`} onClick={() => go('jobs')} />
        <Stat label="Strong matches" value={h.strongMatches ?? 0} onClick={() => go('matches')} />
        <Stat label="New applicants" value={h.applicantsWaiting ?? 0} onClick={() => go('pipeline')} />
        <Stat label="Awaiting reply" value={h.awaitingReply ?? 0} onClick={() => go('pipeline')} />
        <Stat label="Interested this week" value={h.interestedThisWeek ?? 0} onClick={() => go('pipeline')} />
        <Stat label="First contacts this week" value={`${h.outreachUsed ?? 0}/${h.outreachLimit ?? '–'}`} hint="Invitations and new conversations" />
      </div>
      <section aria-labelledby="rec-next">
        <h2 id="rec-next" className="text-sm font-bold text-white mb-2">Do next</h2>
        {!h.todo?.length ? <p className="text-sm text-gray-400">You're all caught up.</p> : (
          <ul className="space-y-2">
            {h.todo.map((t: any, i: number) => (
              <li key={i}>
                <button type="button" onClick={() => (t.kind === 'post' ? openListJob() : go(t.kind, t.jobId))}
                  className="w-full text-left rounded-lg border border-gray-700 bg-gray-900/50 px-3 py-2.5 text-sm text-gray-100 hover:border-brand-accent/60 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
                  {t.text} <span className="text-brand-accent font-bold">→</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

const statusTone = (j: AgencyJob) => (j.live ? 'good' : j.status === 'draft' ? 'neutral' : j.status === 'paused' ? 'warn' : 'neutral') as 'good' | 'neutral' | 'warn';

export const RecruiterJobs: React.FC<{ ov: StudioOverview; go: (tab: string, job?: string) => void }> = ({ ov, go }) => {
  const org = ov.org;
  const [data, setData] = useState<{ jobs: AgencyJob[]; limits: { liveJobs: number }; companyId: string } | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<'all' | 'live' | 'draft' | 'closed'>('all');
  const [busy, setBusy] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(() => recruiterApi.jobs(org.id).then(setData).catch((e) => setErr(e.message)), [org.id]);
  useEffect(() => { load(); }, [load]);
  // New jobs come from the "List a Job" dialog; refresh when the person returns to this tab.
  useEffect(() => { const f = () => document.visibilityState === 'visible' && load(); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f); }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key); setErr(''); setMsg('');
    try { await fn(); if (done) setMsg(done); await load(); } catch (e: any) { setErr(e.message); } finally { setBusy(''); }
  };
  const duplicate = (j: AgencyJob) => {
    const location = window.prompt('Location for the copy (City, ST)', j.location);
    if (location === null) return;
    run(`dup:${j.id}`, () => recruiterApi.createJob(data!.companyId, { ...clean(j.copy), title: j.title, location: location || j.location, status: 'draft',
      ...(j.confidential ? { confidentialClient: true } : { clientName: j.clientName, clientCompanyId: j.copy.clientCompanyId || undefined }) }), 'Copied as a draft. Edit it, then publish.');
  };
  const importCsv = async (file: File) => {
    const rows = parseCsv(await file.text()).slice(0, 50);
    if (!rows.length) { setErr('That file has no rows. The first line should be headings: title, location, description, client, employmentType, salaryRange.'); return; }
    let okN = 0; const fails: string[] = [];
    setBusy('csv'); setErr(''); setMsg('');
    for (const [i, r] of rows.entries()) {
      if (!r.title || !r.location) { fails.push(`Row ${i + 2}: title and location are required`); continue; }
      try {
        await recruiterApi.createJob(data!.companyId, { title: r.title, location: r.location, description: r.description || r.title, status: 'draft',
          ...(['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship'].includes(r.employmenttype) ? { employmentType: r.employmenttype } : {}),
          ...(r.salaryrange || r.salary ? { salaryRange: r.salaryrange || r.salary } : {}),
          ...(r.client ? { clientName: r.client, clientState: (r.clientstate || r.location.split(',').pop() || '').trim().slice(0, 2).toUpperCase() } : { confidentialClient: true }) });
        okN++;
      } catch (e: any) { fails.push(`Row ${i + 2}: ${e.message}`); }
    }
    setBusy('');
    setMsg(`Imported ${okN} job${okN === 1 ? '' : 's'} as drafts.`);
    if (fails.length) setErr(fails.slice(0, 5).join(' · ') + (fails.length > 5 ? ` · and ${fails.length - 5} more` : ''));
    load();
  };
  if (!data) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading jobs" />;
  const shown = data.jobs.filter((j) => filter === 'all' || (filter === 'live' ? j.live : filter === 'draft' ? j.status === 'draft' : !j.live && j.status !== 'draft'));
  const live = data.jobs.filter((j) => j.live).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={btnPrimary} onClick={openListJob}>Post a job</button>
        <button className={btnSecondary} disabled={busy === 'csv'} onClick={() => fileRef.current?.click()}>{busy === 'csv' ? 'Importing…' : 'Import CSV'}</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importCsv(f); }} />
        <button className={btnSecondary} onClick={load}>Refresh</button>
        <span className="text-xs text-gray-400 ml-auto">{live} of {data.limits.liveJobs} live jobs used</span>
      </div>
      <p className="text-xs text-gray-400">CSV headings: title, location, description, client (blank = confidential), employmentType, salaryRange. Rows come in as drafts.</p>
      <div className="flex gap-1" role="group" aria-label="Filter jobs">
        {(['all', 'live', 'draft', 'closed'] as const).map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`h-8 px-3 rounded-full text-xs font-bold capitalize ${filter === f ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-300 hover:text-white'}`}>{f === 'closed' ? 'Paused & closed' : f}</button>
        ))}
      </div>
      {msg && <Notice tone="success">{msg}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      {!shown.length ? <p className="text-sm text-gray-400">{data.jobs.length ? 'No jobs here.' : 'No jobs yet. Post one to start matching surveyors.'}</p> : (
        <ul className="space-y-2">
          {shown.map((j) => (
            <li key={j.id} className="rounded-xl border border-gray-700 bg-gray-900/50 p-3">
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-white">{j.title} <StatusChip tone={statusTone(j)}>{j.live ? 'Live' : j.status}</StatusChip>{j.relocation && <span className="ml-1"><StatusChip tone="good">Relocation</StatusChip></span>}</p>
                  <p className="text-xs text-gray-400">{[j.location, j.clientName, j.expiresAt ? `expires ${fmtDate(j.expiresAt)}` : ''].filter(Boolean).join(' · ')}</p>
                  <p className="text-xs text-gray-300 mt-1">{j.matches.strong} strong · {j.matches.good} good matches · {j.applicants} applicant{j.applicants === 1 ? '' : 's'}{j.newApplicants ? ` (${j.newApplicants} new)` : ''} · {j.inPipeline} in pipeline{j.placed ? ` · ${j.placed} placed` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button className={btnSecondary} onClick={() => go('matches', j.id)}>Matches</button>
                  <button className={btnSecondary} onClick={() => go('pipeline', j.id)}>Pipeline</button>
                  <Link className={btnSecondary} to={`/post-job?firm=${encodeURIComponent(data.companyId)}&job=${encodeURIComponent(j.id)}`}>Edit</Link>
                  <button className={btnSecondary} disabled={busy === `dup:${j.id}`} onClick={() => duplicate(j)}>Duplicate</button>
                  {j.status === 'draft' && <button className={btnSecondary} disabled={!!busy} onClick={() => run(j.id, () => recruiterApi.setJobStatus(j.id, 'active'), 'Published.')}>Publish</button>}
                  {j.live && <button className={btnSecondary} disabled={!!busy} onClick={() => run(j.id, () => recruiterApi.setJobStatus(j.id, 'paused'), 'Paused.')}>Pause</button>}
                  {j.status === 'paused' && <button className={btnSecondary} disabled={!!busy} onClick={() => run(j.id, () => recruiterApi.setJobStatus(j.id, 'active'), 'Live again.')}>Resume</button>}
                  {(j.live || j.status === 'paused') && <button className={btnSecondary} disabled={!!busy} onClick={() => run(j.id, () => recruiterApi.setJobStatus(j.id, 'filled'), 'Marked filled.')}>Filled</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const clean = (o: Record<string, any>) => Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && v !== '' && k !== 'clientCompanyId'));

export const inputClass = inputCls;
