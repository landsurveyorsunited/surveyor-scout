/** Recruiter Studio → Matches: surveyors ranked for one job, with reasons, gaps and one-tap actions. */
import React, { useCallback, useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { btnPrimary, btnSecondary, Notice, LoadingBlock, inputCls } from '../../Org/ui.tsx';
import { messageService } from '../../../services/messageService.ts';
import { recruiterApi, BAND_LABEL, STAGE_LABEL, type AgencyJob, type Match } from './api.ts';

const BAND_CLS: Record<string, string> = { strong: 'bg-emerald-500/20 text-emerald-300', good: 'bg-sky-500/20 text-sky-300', stretch: 'bg-gray-700 text-gray-300' };

export const JobPicker: React.FC<{ jobs: AgencyJob[]; value: string; onChange: (id: string) => void; all?: boolean }> = ({ jobs, value, onChange, all }) => (
  <label className="flex items-center gap-2 text-sm text-gray-300">
    <span className="shrink-0">Job</span>
    <select className={`${inputCls} max-w-md`} value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">All jobs</option>}
      {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}{j.location ? ` – ${j.location}` : ''}{j.live ? '' : ` (${j.status})`}</option>)}
    </select>
  </label>
);

export const RecruiterMatches: React.FC<{ orgId: string; jobs: AgencyJob[] | null; jobId: string | null; setJob: (id: string) => void }> = ({ orgId, jobs, jobId, setJob }) => {
  const job = jobId || jobs?.find((j) => j.live)?.id || jobs?.[0]?.id || '';
  const [data, setData] = useState<Awaited<ReturnType<typeof recruiterApi.matches>> | null>(null);
  const [band, setBand] = useState<'all' | 'strong' | 'good' | 'stretch'>('all');
  const [hidden, setHidden] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback((refresh = false) => {
    if (!job) return;
    setErr('');
    recruiterApi.matches(orgId, job, { hidden, refresh }).then(setData).catch((e) => setErr(e.message));
  }, [orgId, job, hidden]);
  useEffect(() => { setData(null); load(); }, [load]);
  if (!jobs) return <LoadingBlock label="Loading jobs" />;
  if (!jobs.length) return <p className="text-sm text-gray-400">Post a job first. Matches appear as soon as it's saved.</p>;
  const list = (data?.matches || []).filter((m) => band === 'all' || m.band === band);
  const count = (b: string) => (data?.matches || []).filter((m) => m.band === b).length;
  const update = (userId: string, pipeline: any) => setData((d) => d && { ...d, matches: d.matches.map((m) => (m.userId === userId ? { ...m, pipeline: { ...m.pipeline, ...pipeline } } : m)) });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <JobPicker jobs={jobs} value={job} onChange={setJob} />
        <button className={btnSecondary} onClick={() => { setData(null); load(true); }}>Recheck matches</button>
        {data && <span className="text-xs text-gray-400 ml-auto">First contacts this week: {data.outreach.used}/{data.outreach.limit}</span>}
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Match strength">
        {(['all', 'strong', 'good', 'stretch'] as const).map((b) => (
          <button key={b} aria-pressed={band === b} onClick={() => setBand(b)}
            className={`h-8 px-3 rounded-full text-xs font-bold ${band === b ? 'bg-brand-accent text-black' : 'bg-gray-800 text-gray-300 hover:text-white'}`}>
            {b === 'all' ? 'All' : BAND_LABEL[b]}{data && b !== 'all' ? ` ${count(b)}` : ''}
          </button>
        ))}
        <label className="ml-2 inline-flex items-center gap-1.5 text-xs text-gray-400"><input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} /> Show "Not a fit"</label>
      </div>
      {data && !data.job.live && <Notice tone="warn">This job isn't live, so you can shortlist people but not invite them yet.</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      {!data ? <LoadingBlock label="Finding matches" /> : !list.length ? (
        <p className="text-sm text-gray-400">{data.matches.length ? 'Nobody in this group.' : 'No surveyors match yet. Matches only include people who let recruiters contact them; check back as résumés are added.'}</p>
      ) : (
        <ul className="grid lg:grid-cols-2 gap-3">
          {list.map((m) => <MatchCard key={m.userId} m={m} orgId={orgId} jobId={job} live={data.job.live} onChange={(p) => update(m.userId, p)} onError={setErr} />)}
        </ul>
      )}
    </div>
  );
};

const MatchCard: React.FC<{ m: Match; orgId: string; jobId: string; live: boolean; onChange: (p: any) => void; onError: (e: string) => void }> = ({ m, orgId, jobId, live, onChange, onError }) => {
  const [mode, setMode] = useState<'' | 'invite' | 'message'>('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState('');
  const [done, setDone] = useState('');
  // Pipeline refusals (e.g. 403/409 from the server) show on the card the recruiter acted on.
  const [actErr, setActErr] = useState('');
  const p = m.pipeline;
  const act = async (action: string, extra: Record<string, any> = {}) => {
    setBusy(true); onError(''); setActErr('');
    try { const r = await recruiterApi.act(orgId, { jobId, userId: m.userId, action, ...extra }); onChange({ ...r.pipeline, shortlisted: !!r.pipeline.shortlisted, hidden: !!r.pipeline.hidden, invitedAt: r.pipeline.invited_at }); return true; }
    catch (e: any) { setActErr(e?.message || 'Could not update the pipeline'); return false; } finally { setBusy(false); }
  };
  const send = async () => {
    if (mode === 'invite') { if (await act('invite', { message: text })) { setMode(''); setDone('Invitation sent.'); } return; }
    setBusy(true);
    try { await messageService.start(m.userId, text, 'From a recruiter'); setMode(''); setDone('Message sent. Replies arrive in your inbox.'); }
    catch (e: any) { onError(e.message); } finally { setBusy(false); }
  };
  return (
    <li className={`rounded-xl border bg-gray-900/50 p-3 ${p?.hidden ? 'border-gray-800 opacity-60' : 'border-gray-700'}`}>
      <div className="flex items-start gap-3">
        <img src={m.avatarUrl} alt="" className="w-10 h-10 rounded-full bg-gray-800 shrink-0" loading="lazy" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-white leading-tight">
            <a href={`/?profile=${encodeURIComponent(m.username)}`} target="_blank" rel="noreferrer" className="hover:underline">{m.name}</a>
            <span className={`ml-2 align-middle text-xs font-bold px-2 py-0.5 rounded-full ${BAND_CLS[m.band]}`}>{BAND_LABEL[m.band]} · {m.score}</span>
          </p>
          <p className="text-xs text-gray-400 truncate">{[m.headline, [m.city, m.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Why they match">
        {m.reasons.map((r) => <li key={r} className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-200 border border-emerald-500/20">{r}</li>)}
        {m.gaps.map((g) => <li key={g} className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-200 border border-amber-500/20">{g}</li>)}
      </ul>
      {summary && <p className="mt-2 text-xs text-gray-200 bg-white/5 rounded-lg p-2">{summary}</p>}
      {p && (p.invitedAt || p.stage !== 'matched') && <p className="mt-2 text-xs text-gray-300">{STAGE_LABEL[p.stage] || p.stage}{p.response === 'interested' ? ' · said Interested' : p.response === 'declined' ? ' · passed' : p.invitedAt ? ' · waiting for a reply' : ''}</p>}
      {done && <p className="mt-2 text-xs text-emerald-300" role="status">{done}</p>}
      {actErr && <div className="mt-2"><Notice tone="error">{actErr}</Notice></div>}
      {mode ? (
        <div className="mt-2 space-y-2">
          <textarea className={`${inputCls} h-auto`} rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={mode === 'invite' ? 'Optional note, e.g. what makes the role a good fit' : `Hi ${m.name.split(' ')[0]}, …`} aria-label={mode === 'invite' ? 'Invitation note' : 'Message'} />
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={busy || (mode === 'message' && !text.trim())} onClick={send}>{busy ? 'Sending…' : mode === 'invite' ? 'Send invitation' : 'Send message'}</button>
            <button className={btnSecondary} onClick={() => setMode('')}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {!p?.invitedAt && <button className={btnPrimary} disabled={busy || !live} title={live ? '' : 'Publish the job first'} onClick={() => { setText(''); setMode('invite'); }}>Invite to apply</button>}
          <button className={btnSecondary} disabled={busy} onClick={() => { setText(''); setMode('message'); }}>Message</button>
          <button className={btnSecondary} disabled={busy} onClick={() => act(p?.shortlisted ? 'unshortlist' : 'shortlist')} aria-pressed={!!p?.shortlisted}><Star size={14} className="mr-1" fill={p?.shortlisted ? 'currentColor' : 'none'} aria-hidden />{p?.shortlisted ? 'Shortlisted' : 'Shortlist'}</button>
          {!summary && <button className={btnSecondary} disabled={busy} onClick={async () => { try { setSummary((await recruiterApi.summary(orgId, jobId, m.userId)).summary); } catch (e: any) { onError(e.message); } }}>Why this match</button>}
          <button className="text-xs text-gray-400 hover:text-white underline px-2" disabled={busy} onClick={() => act(p?.hidden ? 'unhide' : 'hide')}>{p?.hidden ? 'Show again' : 'Not a fit'}</button>
        </div>
      )}
    </li>
  );
};
