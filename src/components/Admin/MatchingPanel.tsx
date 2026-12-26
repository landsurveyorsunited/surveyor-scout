import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AdminPanel, ConfirmAction } from '../AdminDashboard.tsx';
import { Notice, StatusChip, btnPrimary, btnSecondary, inputCls, fmtDate, LoadingBlock } from '../Org/ui.tsx';
import { api } from '../../services/api.ts';
import { matching, labelFor, explain, MX_PERM_LABELS, DIM_LABELS, credName, payLine, type MatchRules } from '../../services/matching.ts';
import { ROLE_FAMILY_LABELS, CRED_LABELS } from '../../services/jobsV2.ts';
import { STATES } from '../../services/orgService.ts';

type View = 'overview' | 'sources' | 'review' | 'rules' | 'dryrun' | 'audit';
const VIEWS: [View, string][] = [['overview', 'Overview'], ['sources', 'Source readiness'], ['review', 'Review queue'], ['rules', 'Weights & taxonomy'], ['dryrun', 'Dry run'], ['audit', 'Audit']];
const PERMS = Object.keys(MX_PERM_LABELS);
const SKIP_LABEL: Record<string, string> = { eligible: 'In matching', not_published: 'Not published / preview only', expired: 'Expired', duplicate: 'Duplicate of another vacancy', paused: 'Source paused', perm_recommend: 'Recommendation permission pending', perm_retain: 'Criteria retention permission pending', not_found: 'Removed' };

/** Admin → Jobs → Matching: controls, source readiness, review queue, versioned rules, dry runs and audit. */
export const MatchingPanel: React.FC<{ confirmAction: ConfirmAction }> = ({ confirmAction }) => {
  const [view, setView] = useState<View>('overview');
  const [data, setData] = useState<any>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setData(await matching.admin()); setProviders((await api<any>('/api/admin/aff')).providers || []); } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: () => Promise<any>, ok: string | ((r: any) => string)) => { setMsg(''); setError(''); try { const r = await fn(); setMsg(typeof ok === 'string' ? ok : ok(r)); await load(); } catch (e: any) { setError(e.message); } };
  return (
    <AdminPanel title="Job matching" actions={<button className={btnSecondary} onClick={load}><RefreshCw className="w-4 h-4 mr-1.5" />Refresh</button>}>
      <div role="tablist" aria-label="Matching views" className="flex gap-1 overflow-x-auto border-b border-gray-700 mb-4">
        {VIEWS.map(([id, l]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}
          className={`shrink-0 px-3 py-2 text-sm font-bold border-b-2 -mb-px focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${view === id ? 'border-brand-accent text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>{l}</button>)}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {msg && <div aria-live="polite" className="mb-3"><Notice tone="success">{msg}</Notice></div>}
      {!data ? <LoadingBlock /> : <>
        {view === 'overview' && <Overview data={data} run={run} confirmAction={confirmAction} />}
        {view === 'sources' && <Sources data={data} providers={providers} run={run} confirmAction={confirmAction} />}
        {view === 'review' && <Review data={data} run={run} />}
        {view === 'rules' && <Rules data={data} run={run} confirmAction={confirmAction} />}
        {view === 'dryrun' && <DryRun />}
        {view === 'audit' && <Audit />}
      </>}
    </AdminPanel>
  );
};

type Run = (fn: () => Promise<any>, ok: string | ((r: any) => string)) => Promise<void>;
const Stat: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => <div className="p-3 rounded-lg bg-gray-900/60 border border-gray-800"><p className="text-xs text-gray-400">{label}</p><p className="text-lg font-black text-white">{value}</p></div>;

const Overview: React.FC<{ data: any; run: Run; confirmAction: ConfirmAction }> = ({ data, run, confirmAction }) => {
  const f = data.flags, c = data.counts, [pilot, setPilot] = useState((f.pilot || []).join(', '));
  const toggle = (k: string, label: string, impact: string) => (
    <label key={k} className="flex items-start gap-2 text-sm text-gray-200"><input type="checkbox" className="mt-1 accent-[#ff9900] w-4 h-4" checked={!!f[k]}
      onChange={(e) => confirmAction({ title: `${e.target.checked ? 'Turn on' : 'Turn off'}: ${label}`, message: impact, confirmLabel: e.target.checked ? 'Turn on' : 'Turn off', isDestructive: !e.target.checked,
        onConfirm: () => run(() => matching.flags({ [k]: !f[k] }), `${label} ${f[k] ? 'off' : 'on'}.`) })} />
      <span>{label}<span className="block text-xs text-gray-400">{impact}</span></span></label>
  );
  const sum = (o: Record<string, number> = {}) => Object.values(o).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-5">
      <section className="space-y-2"><h4 className="text-sm font-bold text-white">Controls</h4>
        {toggle('seeker', 'Seeker recommendations (Jobs Desk)', 'Members who opted in get private Job Matches in My Jobs. Off: My Jobs shows the original Recommended list.')}
        {toggle('notify', 'Match notifications', 'Sends “new job match” notices. Each seeker gets at most one per vacancy, checked again just before sending.')}
        {toggle('digests', 'Daily and weekly digests', 'Seekers who chose a digest get one summary instead of instant notices. Requires match notifications.')}
        {toggle('ai', 'AI-assisted criteria extraction', 'Only for sources whose extraction and external-AI permissions are both allowed. Proposals need an exact quote and go to review; rules keep working if the model fails.')}
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm text-gray-200">Company discovery (Talent Desk)
            <select className={`${inputCls} mt-1 w-48`} value={f.discovery} onChange={(e) => run(() => matching.flags({ discovery: e.target.value }), 'Talent Desk setting saved.')}>
              <option value="off">Off</option><option value="pilot">Pilot companies only</option><option value="on">All verified companies</option></select></label>
          {f.discovery === 'pilot' && <><label className="text-sm text-gray-200 flex-1 min-w-[14rem]">Pilot company IDs<input className={`${inputCls} mt-1`} value={pilot} onChange={(e) => setPilot(e.target.value)} placeholder="company-id, company-id" /></label>
            <button className={btnSecondary} onClick={() => run(() => matching.flags({ pilot: pilot.split(/[\s,]+/).filter(Boolean) }), 'Pilot list saved.')}>Save pilot list</button></>}
        </div>
      </section>
      <section><h4 className="text-sm font-bold text-white mb-2">Pipeline</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <Stat label="Vacancies processed" value={sum(c.criteria)} />
          <Stat label="In matching" value={c.criteria?.eligible || 0} />
          <Stat label="Events queued" value={c.events?.queued || 0} />
          <Stat label="Events failed" value={c.events?.failed || 0} />
          <Stat label="Avg. event latency" value={`${c.latencySec || 0}s`} />
          <Stat label="Active matches" value={`${c.matches?.strong || 0} strong · ${c.matches?.review || 0} review`} />
          <Stat label="Expired recommendations" value={c.matches?.expired || 0} />
          <Stat label="Notices delivered" value={(c.notices?.['mx:sent'] || 0) + (c.notices?.['mx_contact:sent'] || 0)} />
        </div>
        <div className="mt-2 text-xs text-gray-400 space-y-1">
          <p>Skipped by reason: {Object.entries(c.criteria || {}).filter(([k]) => k !== 'eligible').map(([k, n]) => `${SKIP_LABEL[k] || k} ${n}`).join(' · ') || 'none'}</p>
          <p>Notices: {Object.entries(c.notices || {}).map(([k, n]) => `${k.replace(':', ' ')} ${n}`).join(' · ') || 'none'} · Contact requests: {Object.entries(c.contacts || {}).map(([k, n]) => `${k} ${n}`).join(' · ') || 'none'}</p>
          <p>Worker runs (7 days): {(data.runs || []).map((r: any) => `${r.worker} ${r.ok}/${r.n} ok, ~${r.ms} ms`).join(' · ') || 'none yet'}</p>
          <p>Click counts here are Surveyor Scout's own. Provider-validated conversions and payments stay in Affiliate connections → Performance, and revenue never affects match scores.</p>
        </div>
      </section>
      <section className="space-y-2"><h4 className="text-sm font-bold text-white">Operations</h4>
        <div className="flex flex-wrap gap-2">
          <button className={btnSecondary} onClick={() => confirmAction({ title: 'Recompute matches', message: 'Queues up to 200 vacancies for eligibility, criteria and matching. It runs in bounded batches and never re-sends a notice already delivered.', confirmLabel: 'Queue recompute', onConfirm: () => run(() => matching.recompute(200), (r) => `Queued ${r.queued} vacancies.`) })}>Recompute (bounded)</button>
          <button className={btnSecondary} disabled={!data.failed?.length} onClick={() => run(() => matching.replay(), (r) => `Replayed ${r.events} events and ${r.notices} notices.`)}>Replay all failed</button>
        </div>
        {data.failed?.length > 0 && <ul className="text-xs text-gray-300 space-y-1">{data.failed.map((x: any) => <li key={x.id}>{x.kind} · {x.subject_id} · {x.last_error} · {fmtDate(x.created_at)} <button className="underline" onClick={() => run(() => matching.replay([x.id]), 'Replayed.')}>Replay</button></li>)}</ul>}
        <p className="text-xs text-gray-400">Replays only retry failed work. Delivered notices are never sent again; each one carries an idempotency key.</p>
      </section>
    </div>
  );
};

const Sources: React.FC<{ data: any; providers: any[]; run: Run; confirmAction: ConfirmAction }> = ({ data, providers, run, confirmAction }) => {
  const src = data.src || {};
  const perm = (key: string, k: string, aff?: any) => (aff ? aff.permissions?.[k] : src[key]?.[k]) || (key === 'direct' && k !== 'matchExternalAI' ? 'allowed' : 'pending');
  const rows = [{ key: 'direct', name: 'Direct employer postings', kind: 'Direct', live: true },
    ...(data.feeds || []).map((s: any) => ({ key: `feed:${s.id}`, name: s.name, kind: 'Imported feed', live: !!s.enabled })),
    ...providers.map((p: any) => ({ key: `aff:${p.id}`, name: p.name, kind: `Partner · ${p.publishing}`, live: p.publishing === 'live', aff: p }))];
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-400">A source enters persistent matching only when it is live, not paused, and both “private recommendations” and “keep derived criteria” are allowed. Unrecorded permissions stay pending. Partner permissions are the same fields as on each provider's page.</p>
      {rows.map((r) => {
        const ps = Object.fromEntries(PERMS.map((k) => [k, perm(r.key, k, r.aff)])), paused = !!src[r.key]?.paused;
        const eligible = r.live && !paused && ps.matchRecommend === 'allowed' && ps.matchRetain === 'allowed', pending = PERMS.filter((k) => ps[k] === 'pending');
        return (
          <details key={r.key} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
            <summary className="cursor-pointer flex flex-wrap items-center gap-2"><span className="font-bold text-white flex-1 min-w-0">{r.name}</span><span className="text-xs text-gray-400">{r.kind}</span>
              <StatusChip tone={eligible ? 'good' : paused ? 'bad' : 'warn'}>{eligible ? 'Eligible for Jobs Desk' : paused ? 'Paused' : 'Not eligible'}</StatusChip>{pending.length > 0 && <span className="text-xs text-amber-200">{pending.length} pending</span>}</summary>
            <div className="mt-3 grid sm:grid-cols-2 gap-2">
              {PERMS.map((k) => <label key={k} className="text-xs text-gray-300">{MX_PERM_LABELS[k]}
                <select className={`${inputCls} mt-1`} value={ps[k]} onChange={(e) => run(() => matching.source(r.key, { perms: { [k]: e.target.value } }), 'Permission saved and audited.')}><option value="pending">Pending</option><option value="allowed">Allowed</option><option value="denied">Denied</option></select></label>)}
            </div>
            <button className={`${btnSecondary} mt-3`} onClick={() => confirmAction({ title: `${paused ? 'Resume' : 'Pause'} ${r.name} in matching`, message: paused ? 'Its vacancies are re-checked and can match again.' : 'Its matches disappear from Job Matches immediately and queued notices for it are cancelled before sending. Public search is not affected.',
              confirmLabel: paused ? 'Resume' : 'Pause', isDestructive: !paused, onConfirm: () => run(() => matching.source(r.key, { paused: !paused }), paused ? 'Resumed.' : 'Paused.') })}>{paused ? 'Resume in matching' : 'Pause in matching'}</button>
          </details>
        );
      })}
    </div>
  );
};

const Review: React.FC<{ data: any; run: Run }> = ({ data, run }) => (
  <div className="space-y-3">
    <p className="text-xs text-gray-400">Vacancies whose role, license requirement, pay or location could not be read with confidence. Source text is never changed; corrections are stored separately and audited.</p>
    {!data.review.length && <p className="text-sm text-gray-400">Nothing to review.</p>}
    {data.review.map((r: any) => <ReviewItem key={r.id} r={r} run={run} />)}
    {data.duplicates?.length > 0 && <details className="text-xs text-gray-300"><summary className="cursor-pointer font-bold">Suspected duplicates folded into another vacancy ({data.duplicates.length})</summary>
      <ul className="mt-1 space-y-0.5">{data.duplicates.map((d: any) => <li key={d.id}>{d.id} → {d.canon}</li>)}</ul></details>}
  </div>
);
const ReviewItem: React.FC<{ r: any; run: Run }> = ({ r, run }) => {
  const C = { ...r.criteria, ...r.edits }, l = (C.creds || []).find((c: any) => c.req !== 'p');
  const [e, setE] = useState({ role: C.roles?.[0] || '', kind: l?.kind || '', jur: l?.jur || '', req: l?.req || 'r', payType: C.pay?.type || 'hourly', min: C.pay?.min ?? '', max: C.pay?.max ?? '' });
  return (
    <div className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 text-sm">
      <p className="font-bold text-white">{C.card?.t} <span className="text-xs text-gray-400 font-normal">· {C.card?.co} · {C.card?.loc || 'location unknown'} · {C.card?.sn}</span></p>
      <p className="text-xs text-amber-200">Needs review: {String(r.why || '').split(',').join(', ')}</p>
      <ul className="text-xs text-gray-300 mt-1 space-y-0.5">
        <li>Role: {C.roles?.map((x: string) => ROLE_FAMILY_LABELS[x]).join(', ') || 'unclear'} {C.ev?.role && <span className="text-gray-500">— “{C.ev.role}”</span>}</li>
        {(C.creds || []).map((c: any, i: number) => <li key={i}>{c.jur === 'ANY' ? '' : `${c.jur} `}{credName(c.kind)} · {c.req === 'r' ? 'required' : c.req === 'path' ? 'pathway' : 'preferred'} · {c.conf} confidence <span className="text-gray-500">— “{c.ev}”</span></li>)}
        <li>Pay: {payLine(C.pay)} {C.ev?.pay && <span className="text-gray-500">— “{C.ev.pay}”</span>}</li>
      </ul>
      <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select className={inputCls} aria-label="Role" value={e.role} onChange={(x) => setE({ ...e, role: x.target.value })}><option value="">Role unclear</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className={inputCls} aria-label="License" value={e.kind} onChange={(x) => setE({ ...e, kind: x.target.value })}><option value="">No license requirement</option>{['PLS', 'SIT', 'CST', 'FAA_PART_107'].map((k) => <option key={k} value={k}>{CRED_LABELS[k]}</option>)}</select>
        <select className={inputCls} aria-label="License state" value={e.jur} onChange={(x) => setE({ ...e, jur: x.target.value })}><option value="">Any state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className={inputCls} aria-label="Requirement" value={e.req} onChange={(x) => setE({ ...e, req: x.target.value })}><option value="r">Required</option><option value="path">Pathway accepted by employer</option><option value="p">Preferred</option></select>
        <select className={inputCls} aria-label="Pay basis" value={e.payType} onChange={(x) => setE({ ...e, payType: x.target.value })}><option value="hourly">Hourly</option><option value="annual">Annual</option></select>
        <input className={inputCls} type="number" aria-label="Pay from" placeholder="Pay from" value={e.min} onChange={(x) => setE({ ...e, min: x.target.value })} />
        <input className={inputCls} type="number" aria-label="Pay to" placeholder="Pay to" value={e.max} onChange={(x) => setE({ ...e, max: x.target.value })} />
        <button className={btnPrimary} onClick={() => run(() => matching.review(r.id, { roles: e.role ? [e.role] : [], creds: e.kind ? [{ kind: e.kind, jur: e.jur || 'ANY', req: e.req }] : null, pay: e.max || e.min ? { type: e.payType, min: Number(e.min) || undefined, max: Number(e.max) || undefined } : null }, true), 'Saved and resolved. The vacancy is being re-matched.')}>Save &amp; resolve</button>
      </div>
      <p className="text-xs text-gray-500 mt-1">Choose “No license requirement” to mark the license as not stated. Reciprocity or waivers only count when the employer confirms a pathway.</p>
    </div>
  );
};

const Rules: React.FC<{ data: any; run: Run; confirmAction: ConfirmAction }> = ({ data, run, confirmAction }) => {
  const cur: MatchRules = data.rules.cur;
  const [r, setR] = useState<MatchRules>({ ...cur, w: { ...cur.w }, syn: { ...(cur.syn || {}) } });
  const total = Object.values(r.w).reduce((a, b) => a + Number(b || 0), 0);
  const preview = useMemo(() => {
    const before: Record<string, number> = {}, after: Record<string, number> = {}; let changed = 0;
    for (const [label, dims, nc] of data.sample || []) { const l = labelFor(dims, nc, { ...r, w: Object.fromEntries(Object.entries(r.w).map(([k, v]) => [k, Number(v)])) }); before[label] = (before[label] || 0) + 1; after[l] = (after[l] || 0) + 1; if (l !== label) changed++; }
    return { before, after, changed, n: (data.sample || []).length };
  }, [r, data.sample]);
  const fmt = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(' · ') || 'none';
  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-400">Current rules {cur.v}. Weights must total 100. Changes apply as a new version and trigger a bounded recompute; you can roll back to the previous version.</p>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">{Object.keys(cur.w).map((k) => <label key={k} className="text-xs text-gray-300">{DIM_LABELS[k]}<input className={`${inputCls} mt-1`} type="number" min={0} max={100} value={r.w[k]} onChange={(e) => setR({ ...r, w: { ...r.w, [k]: Number(e.target.value) } })} /></label>)}</div>
      <p className={`text-xs ${total === 100 ? 'text-gray-400' : 'text-red-300'}`}>Total {total}</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs text-gray-300">“Strong match” from<input className={`${inputCls} mt-1`} type="number" value={r.strong} onChange={(e) => setR({ ...r, strong: Number(e.target.value) })} /></label>
        <label className="text-xs text-gray-300">“Worth reviewing” from<input className={`${inputCls} mt-1`} type="number" value={r.review} onChange={(e) => setR({ ...r, review: Number(e.target.value) })} /></label>
        <label className="text-xs text-gray-300">Min. evidence for strong (0–1)<input className={`${inputCls} mt-1`} type="number" step="0.05" value={r.minCov} onChange={(e) => setR({ ...r, minCov: Number(e.target.value) })} /></label>
      </div>
      <details><summary className="cursor-pointer text-sm font-bold text-white">Taxonomy: extra job-title patterns per role</summary>
        <p className="text-xs text-gray-400 mt-1">Added to the built-in title rules (regular expressions, case-insensitive). Changing them re-reads job criteria on recompute.</p>
        <div className="mt-2 grid sm:grid-cols-2 gap-2">{Object.entries(ROLE_FAMILY_LABELS).filter(([k]) => k !== 'other').map(([k, l]) => <label key={k} className="text-xs text-gray-300">{l}<input className={`${inputCls} mt-1`} value={r.syn[k] || ''} placeholder="e.g. field lead|crew supervisor" onChange={(e) => setR({ ...r, syn: { ...r.syn, [k]: e.target.value } })} /></label>)}</div>
      </details>
      <div className="p-3 rounded-lg bg-gray-900/60 border border-gray-800 text-xs text-gray-300">
        <p className="font-bold text-white">Preview on {preview.n} active matches (anonymous)</p>
        <p>Now: {fmt(preview.before)}</p><p>With these rules: {fmt(preview.after)}</p><p>{preview.changed} would change label. Taxonomy changes are not previewed; they apply when criteria are re-read.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={total !== 100} onClick={() => confirmAction({ title: 'Apply new matching rules', message: `Creates a new rules version and recomputes up to 200 vacancies now (the rest on the next maintenance runs). ${preview.changed} active matches would change label.`, confirmLabel: 'Apply',
          onConfirm: () => run(() => matching.rules('apply', r), (x) => `Applied ${x.rules.cur.v}.`) })}>Apply as new version</button>
        <button className={btnSecondary} disabled={!data.rules.prev} onClick={() => confirmAction({ title: `Roll back to ${data.rules.prev?.v}`, message: 'Restores the previous rules and re-scores matches on the next runs.', confirmLabel: 'Roll back', isDestructive: true, onConfirm: () => run(() => matching.rules('rollback'), 'Rolled back.') })}>Roll back{data.rules.prev ? ` to ${data.rules.prev.v}` : ''}</button>
      </div>
      {data.rules.hist?.length > 0 && <ul className="text-xs text-gray-400">{data.rules.hist.map((h: any, i: number) => <li key={i}>{h.v} · {h.op} by {h.by} · {fmtDate(h.at)}</li>)}</ul>}
    </div>
  );
};

const SAMPLE = JSON.stringify([{ prefs: { home: { label: 'Tampa, FL', state: 'FL' }, radius: 50, roleFamilies: ['party_chief'], workStyles: ['field'], projectTypes: ['boundary'], tools: ['gnss'], credentials: [{ kind: 'PLS', jurisdiction: 'GA' }] }, lat: 27.95, lng: -82.46 }], null, 1);
const DryRun: React.FC = () => {
  const [id, setId] = useState(''), [profiles, setProfiles] = useState(SAMPLE), [out, setOut] = useState<any>(null), [err, setErr] = useState('');
  const go = async (e: React.FormEvent) => { e.preventDefault(); setErr(''); try { setOut(await matching.dryrun(id.trim(), JSON.parse(profiles || '[]'))); } catch (x: any) { setErr(x.message); } };
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-400">Runs eligibility, criteria and scoring for one vacancy against test profiles you paste here. Nothing is stored or sent, and real members are never shown.</p>
      <form onSubmit={go} className="space-y-2">
        <label className="block text-xs text-gray-300">Vacancy ID (direct job id or aff:… partner id)<input className={`${inputCls} mt-1`} value={id} onChange={(e) => setId(e.target.value)} required /></label>
        <label className="block text-xs text-gray-300">Test profiles (JSON: prefs, lat, lng, verified, licenseState)<textarea className={`${inputCls} mt-1 font-mono text-xs`} rows={6} value={profiles} onChange={(e) => setProfiles(e.target.value)} /></label>
        <button className={btnPrimary}>Run dry run</button>
      </form>
      {err && <Notice tone="error">{err}</Notice>}
      {out && <div className="space-y-2 text-xs text-gray-300">
        <p><b className="text-white">{out.vacancy.source}</b> · {out.vacancy.kind} · eligibility: <b>{SKIP_LABEL[out.vacancy.eligibility] || out.vacancy.eligibility}</b>{out.vacancy.canon !== out.vacancy.id ? ` · canonical ${out.vacancy.canon}` : ''}</p>
        <p>Permissions: {PERMS.map((k) => `${MX_PERM_LABELS[k]} ${out.vacancy.perms[k]}`).join(' · ')}</p>
        <ul className="space-y-0.5">
          <li>Role: {out.criteria.roles?.map((x: string) => ROLE_FAMILY_LABELS[x]).join(', ') || 'unclear'} ({out.criteria.rc || 'n/a'}) {out.criteria.ev?.role && `— “${out.criteria.ev.role}”`}</li>
          <li>Specialties/tools: {[...(out.criteria.spec || []), ...(out.criteria.tools || [])].map((x: any) => `${x.k}${x.req === 'r' ? ' (required)' : ''}`).join(', ') || 'none stated'}</li>
          {(out.criteria.creds || []).map((c: any, i: number) => <li key={i}>License: {c.jur} {credName(c.kind)} · {c.req} · {c.conf} — “{c.ev}”</li>)}
          <li>Location: {out.criteria.loc?.city || ''} {out.criteria.loc?.state || 'unknown'} ({out.criteria.loc?.precision}) · work style {out.criteria.ws || 'unknown'} · pay {payLine(out.criteria.pay)}</li>
          <li>Needs review: {out.criteria.review?.join(', ') || 'no'} · index keys {out.keys.join(', ')} · weights {Object.entries(out.rules.w).map(([k, w]) => `${k} ${w}`).join(', ')}</li>
        </ul>
        {out.results.map((r: any) => <div key={r.profile} className="p-2 rounded bg-gray-900/60 border border-gray-800">
          <p className="font-bold text-white">{r.profile}: {r.passed ? `passes as ${r.label}` : r.ex ? `excluded (${r.ex.toLowerCase()})` : 'below the “worth reviewing” threshold'} · score {r.score} · evidence {Math.round(r.cov * 100)}%{!r.candidate && ' · would not be selected as a candidate pair'}</p>
          <p>{Object.entries(r.dims).map(([k, v]: any) => `${DIM_LABELS[k]}: ${v === null ? 'unknown' : Math.round(v * 100) + '%'}`).join(' · ')}</p>
          <p>✓ {r.why.map(explain).join(' · ') || '—'}</p><p className="text-amber-200">? {[...r.cx, ...r.cf].map(explain).join(' · ') || '—'}</p>
        </div>)}
      </div>}
    </div>
  );
};

const Audit: React.FC = () => {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { Promise.all(['matching', 'affiliate'].map((t) => api<any>(`/api/admin/log?type=${t}&limit=100`))).then(([a, b]) => setRows([...a.entries, ...b.entries.filter((x: any) => x.action === 'affiliate.update' && /permissions/.test(JSON.stringify(x.detail)) || x.action === 'affiliate.publishing')].sort((x, y) => y.createdAt.localeCompare(x.createdAt)))).catch(() => setRows([])); }, []);
  if (!rows) return <LoadingBlock />;
  return !rows.length ? <p className="text-sm text-gray-400">No matching, talent-access or publisher-permission changes yet.</p> : (
    <ul className="space-y-1 text-xs text-gray-300">{rows.map((r) => <li key={r.id} className="p-2 rounded bg-gray-900/60 border border-gray-800"><b className="text-white">{r.action}</b> · {r.label} · by {r.admin || 'member'} · {fmtDate(r.createdAt)}
      {r.detail && Object.keys(r.detail).length > 0 && <details><summary className="cursor-pointer text-gray-500">Details</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify(r.detail, null, 1)}</pre></details>}</li>)}</ul>
  );
};
