import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { matching, explain, LABEL_TEXT, DIM_LABELS, SOURCE_LABELS, payLine, stateName, type Match } from '../../services/matching.ts';
import { ROLE_FAMILY_LABELS, WORK_STYLE_LABELS } from '../../services/jobsV2.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, inputCls, fmtDate } from '../Org/ui.tsx';

const DISCLOSURE = 'Surveyor Scout may earn a commission from this listing.';
const VIEWS = [['new', 'New matches'], ['saved', 'Saved'], ['applied', 'Application activity'], ['dismissed', 'Dismissed']] as const;
type View = typeof VIEWS[number][0];

/** My Jobs → Job Matches. `fallback` is the original Recommended list, shown while Job Matches is not switched on. */
export const JobMatches: React.FC<{ fallback: React.ReactNode }> = ({ fallback }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof matching.matches>> | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('new');
  const [f, setF] = useState({ role: '', state: '', source: '', days: '', ws: '' });
  const load = useCallback(() => { setError(''); matching.matches().then(setData).catch((e) => setError(e.message)); }, []);
  useEffect(load, [load]);

  const all = data?.matches || [];
  const inView = (m: Match) => (view === 'new' ? m.open && m.status === 'new' : m.status === view);
  const shown = useMemo(() => all.filter(inView).filter((m) => (!f.role || m.C.roles.includes(f.role)) && (!f.state || m.C.card.st === f.state) && (!f.source || m.C.card.src === f.source)
    && (!f.ws || m.C.ws === f.ws) && (!f.days || Date.now() - Date.parse(m.firstSeen) <= Number(f.days) * 864e5))
    // Best first, with a stable tie-break: score, evidence, newest posting, then id.
    .sort((a, b) => b.score - a.score || b.cov - a.cov || String(b.C.card.posted || '').localeCompare(String(a.C.card.posted || '')) || a.id.localeCompare(b.id)), [all, view, f]);
  const states = [...new Set(all.map((m) => m.C.card.st).filter(Boolean))].sort();

  const act = async (m: Match, action: Parameters<typeof matching.act>[1]) => {
    try { await matching.act(m.id, action); if (action !== 'outbound') load(); } catch (e: any) { setError(e.message); }
  };

  if (error && !data) return <Notice tone="error">Could not load matches: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!data) return <LoadingBlock label="Loading your matches" />;
  return (
    <div className="space-y-4">
      <ContactRequests />
      {!data.enabled ? fallback : !data.consent ? (
        <div className="p-5 rounded-xl border border-dashed border-gray-600">
          <p className="font-bold text-white">Job recommendations are off</p>
          <p className="text-sm text-gray-400 mt-1">Turn on “Recommend jobs to me” to see open roles that fit your role, skills, location and licenses, with the reasons for each. Your matches stay private.</p>
          <Link to="/my-jobs?tab=preferences" className={`${btnPrimary} mt-3`}>Set job preferences</Link>
        </div>
      ) : <>
        {error && <Notice tone="error">{error}</Notice>}
        <div role="tablist" aria-label="Match lists" className="flex flex-wrap gap-2">
          {VIEWS.map(([id, label]) => {
            const n = all.filter((m) => (id === 'new' ? m.open && m.status === 'new' : m.status === id)).length;
            return <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}
              className={`px-3 min-h-[36px] rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${view === id ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300'}`}>{label}{n ? ` (${n})` : ''}</button>;
          })}
          <Link to="/my-jobs?tab=preferences" className="ml-auto text-xs underline text-gray-400 self-center">Edit preferences</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" aria-label="Filter matches">
          <select className={inputCls} aria-label="Role" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="">Any role</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className={inputCls} aria-label="Location" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })}><option value="">Any location</option>{states.map((s) => <option key={s} value={s}>{stateName(s)}</option>)}</select>
          <select className={inputCls} aria-label="Source" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}><option value="">Any source</option>{Object.entries(SOURCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className={inputCls} aria-label="Date added" value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })}><option value="">Any date</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select>
          <select className={inputCls} aria-label="Work style" value={f.ws} onChange={(e) => setF({ ...f, ws: e.target.value })}><option value="">Any work style</option>{Object.entries(WORK_STYLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        {view === 'applied' && <p className="text-xs text-gray-400">Applications you sent through Surveyor Scout are under <Link to="/my-jobs?tab=applications" className="underline">Applications</Link>; partner and imported jobs you marked as applied are here.</p>}
        {!shown.length ? (
          <div className="p-5 rounded-xl border border-dashed border-gray-600 text-sm text-gray-400">
            <p className="font-bold text-white">{data.pending ? 'Updating your matches…' : view === 'new' ? 'No new matches right now' : 'Nothing here yet'}</p>
            {data.pending ? <button className={`${btnSecondary} mt-3`} onClick={load}>Refresh</button>
              : view === 'new' && <p className="mt-1">Widen your radius, add roles or places you'd work, or mark preferences as flexible. New matches also arrive as you get notified.</p>}
          </div>
        ) : <ul className="space-y-3">{shown.map((m) => <MatchCard key={m.id} m={m} onAct={act} />)}</ul>}
        <details className="text-xs text-gray-400">
          <summary className="cursor-pointer font-bold">How matches are labeled</summary>
          <p className="mt-1">Each match is scored only on the details a listing actually gives: {Object.entries(data.rules!.w).map(([k, w]) => `${DIM_LABELS[k]} ${w}%`).join(', ')}. Missing details count as unknown, not against you.
            “{LABEL_TEXT.strong}” needs a score of {data.rules!.strong}+, no known conflicts and at least {Math.round(data.rules!.minCov * 100)}% of those details present; “{LABEL_TEXT.review}” starts at {data.rules!.review}.
            Scores are private to you and never shared with employers. Rules version {data.rules!.v}.</p>
        </details>
      </>}
    </div>
  );
};

const MatchCard: React.FC<{ m: Match; onAct: (m: Match, a: Parameters<typeof matching.act>[1]) => void }> = ({ m, onAct }) => {
  const c = m.C.card, confirm = [...m.d.cx, ...m.d.cf], external = c.src !== 'direct';
  return (
    <li className="p-4 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-0">
          {c.src === 'direct' && c.slug ? <Link to={`/jobs?job=${encodeURIComponent(c.slug)}`} className="font-bold text-white hover:underline">{c.t}</Link> : <p className="font-bold text-white">{c.t}</p>}
          <p className="text-xs text-gray-400">{[c.co, c.loc, m.C.ws && WORK_STYLE_LABELS[m.C.ws], payLine(m.C.pay)].filter(Boolean).join(' · ')}</p>
          <p className="text-xs text-gray-500">{c.src === 'partner' ? `Via ${c.sn}` : c.src === 'imported' ? `Imported from ${c.sn}` : 'Posted on Surveyor Scout'} · added {fmtDate(m.firstSeen)}</p>
        </div>
        {m.open ? <StatusChip tone={m.label === 'strong' ? 'good' : 'warn'}>{LABEL_TEXT[m.label]}</StatusChip> : <StatusChip tone="bad">No longer available</StatusChip>}
      </div>
      {m.open && <>
        <ul className="mt-2 text-sm text-gray-200 space-y-0.5" aria-label="Why it surfaced">{m.d.why.slice(0, 3).map((w, i) => <li key={i}>✓ {explain(w)}</li>)}</ul>
        {confirm.length > 0 && <ul className="mt-2 text-xs text-amber-200 space-y-0.5" aria-label="Details to confirm">{confirm.slice(0, 4).map((w, i) => <li key={i}>? {explain(w)}</li>)}</ul>}
        {m.d.capped && <p className="mt-1 text-xs text-gray-400">Limited details in this listing, so it can't be labeled a strong match.</p>}
      </>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {m.open && c.src === 'direct' && c.slug && <Link to={`/jobs?job=${encodeURIComponent(c.slug)}`} className={btnPrimary}>View and apply</Link>}
        {m.open && external && c.url && <a href={c.url} target="_blank" rel={`noopener noreferrer${c.src === 'partner' ? ' sponsored' : ''}`} onClick={() => onAct(m, 'outbound')} className={btnPrimary}>{c.src === 'partner' ? `Apply on ${c.sn}` : 'Apply on the original site'} ↗</a>}
        {m.open && external && m.status !== 'applied' && <button className={btnSecondary} onClick={() => onAct(m, 'applied')}>Mark as applied</button>}
        {m.status === 'saved' ? <button className={btnSecondary} onClick={() => onAct(m, 'restore')}>Unsave</button> : m.status !== 'applied' && m.open && <button className={btnSecondary} onClick={() => onAct(m, 'save')}>Save</button>}
        {m.status === 'dismissed' ? <button className={btnSecondary} onClick={() => onAct(m, 'restore')}>Restore</button> : m.status === 'new' && <button className="text-xs underline text-gray-400 min-h-[36px]" onClick={() => onAct(m, 'dismiss')}>Dismiss</button>}
        {!m.open && <Link to={`/jobs?q=${encodeURIComponent(c.t || '')}`} className="text-xs underline text-brand-accent">Search similar jobs</Link>}
      </div>
      {m.open && c.src === 'partner' && <p className="mt-2 text-xs text-gray-400">{DISCLOSURE} Opening it is not an application; use “Mark as applied” if you apply.</p>}
      {m.open && <details className="mt-2 text-xs text-gray-400">
        <summary className="cursor-pointer">Score breakdown</summary>
        <ul className="mt-1">{Object.entries(DIM_LABELS).map(([k, l]) => <li key={k}>{l}: {m.d.dims[k] === null || m.d.dims[k] === undefined ? 'unknown' : `${Math.round((m.d.dims[k] as number) * 100)}%`}</li>)}</ul>
        <p className="mt-1">Score {m.score} · {Math.round(m.cov * 100)}% of details known · rules {m.rules}</p>
      </details>}
    </li>
  );
};

/** Requests from verified companies that found the seeker through employer discovery. Nothing is shared until accepted. */
const ContactRequests: React.FC = () => {
  const [list, setList] = useState<any[] | null>(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => { matching.requests().then((r) => setList(r.requests)).catch(() => setList([])); }, []);
  useEffect(load, [load]);
  const pending = (list || []).filter((r) => r.status === 'pending'), accepted = (list || []).filter((r) => r.status === 'accepted').slice(0, 3);
  if (!pending.length && !accepted.length) return null;
  const respond = async (r: any, action: 'accept' | 'decline' | 'block' | 'report') => {
    const reason = action === 'report' ? window.prompt('What was wrong with this request? (optional)') ?? undefined : undefined;
    try { await matching.respond(r.id, action, reason); setMsg(action === 'accept' ? `Accepted. ${r.company.name} can now see your name and message you in your inbox.` : action === 'block' ? `${r.company.name} is blocked and can no longer find your profile.` : action === 'report' ? 'Reported to Surveyor Scout. Thank you.' : 'Declined.'); load(); }
    catch (e: any) { setMsg(e.message); }
  };
  return (
    <section aria-labelledby="mx-requests" className="p-4 rounded-xl border border-brand-accent/40 bg-brand-accent/5 space-y-3">
      <h2 id="mx-requests" className="text-sm font-bold text-white">Employers who'd like to connect</h2>
      {msg && <div aria-live="polite"><Notice tone="success">{msg}</Notice></div>}
      {pending.map((r) => (
        <div key={r.id} className="p-3 rounded-lg bg-gray-900/70 border border-gray-700">
          <p className="font-bold text-white">{r.company.name} {r.company.verified && <StatusChip tone="good">Verified</StatusChip>}</p>
          <p className="text-xs text-gray-400">{[r.company.place, `about “${r.need.title}”`, r.need.role && ROLE_FAMILY_LABELS[r.need.role], r.need.location, r.need.pay ? payLine(r.need.pay) : 'Pay not stated', r.need.ws && WORK_STYLE_LABELS[r.need.ws], r.need.emp].filter(Boolean).join(' · ')}</p>
          {r.message && <p className="text-sm text-gray-200 mt-2 whitespace-pre-line">{r.message}</p>}
          <p className="text-xs text-gray-500 mt-2">They saw only what your discovery settings share, not your name or contact details. Accepting opens a conversation with them.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className={btnPrimary} onClick={() => respond(r, 'accept')}>Accept</button>
            <button className={btnSecondary} onClick={() => respond(r, 'decline')}>Decline</button>
            <button className={btnSecondary} onClick={() => respond(r, 'block')}>Block company</button>
            <button className="text-xs underline text-gray-400" onClick={() => respond(r, 'report')}>Report</button>
          </div>
        </div>
      ))}
      {accepted.map((r) => <p key={r.id} className="text-xs text-gray-300">You accepted {r.company.name} about “{r.need.title}”. <Link to="/inbox" className="underline text-brand-accent">Open messages</Link></p>)}
    </section>
  );
};
