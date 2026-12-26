import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Workspace } from '../../services/orgService.ts';
import { STATES } from '../../services/orgService.ts';
import { matching, needFromJob, blankNeed, criterionText, TOOL_LABELS, SPEC_LABELS, SPEC_KEYS, EMPLOYMENT, START_LABELS, AVAILABILITY_LABELS, stateName, credName, payLine } from '../../services/matching.ts';
import { ROLE_FAMILY_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS, CRED_LABELS } from '../../services/jobsV2.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate } from './ui.tsx';

const ROLE_NAMES: Record<string, string> = { manager: 'Manager', recruiter: 'Recruiter', branch_recruiter: 'Branch recruiter' };

/** Company workspace → Talent Desk: verified owners and delegated managers search opted-in surveyors for a job or an internal hiring need. */
export const TalentDesk: React.FC<{ ws: Workspace }> = ({ ws }) => {
  const cid = ws.organization.id;
  const [desk, setDesk] = useState<any>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<{ id?: string; draft?: any } | null>(null);
  const load = useCallback(() => { setError(''); matching.desk(cid).then(setDesk).catch((e) => setError(e.message)); }, [cid]);
  useEffect(load, [load]);
  if (error && !desk) return <Notice tone="error">Could not load the Talent Desk: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!desk) return <LoadingBlock label="Loading Talent Desk" />;
  if (!desk.access.ok) return <Notice tone="info"><b>Talent Desk</b> · {desk.access.reason}</Notice>;
  if (open) return <NeedView cid={cid} start={open} onBack={() => { setOpen(null); load(); }} />;
  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-300">Find surveyors who chose to be discoverable. You see only what each person shares; names and contact details stay private until they accept your request.
        This is for human review: it never ranks, screens or changes anyone's job applications.</p>
      <div className="flex flex-wrap gap-2"><button className={btnPrimary} onClick={() => setOpen({ draft: blankNeed() })}>Create hiring need</button></div>
      {desk.needs.length > 0 && <section aria-labelledby="td-needs"><h3 id="td-needs" className="text-sm font-bold text-white mb-2">Saved hiring needs</h3>
        <ul className="space-y-2">{desk.needs.map((n: any) => (
          <li key={n.id} className="p-3 rounded-xl bg-gray-900/60 border border-gray-700 flex flex-wrap items-center gap-2">
            <span className="flex-1 min-w-0 font-bold text-white">{n.title}{n.jobId && <span className="text-xs text-gray-400 font-normal"> · from a posted job</span>}</span>
            <span className="text-xs text-gray-400">updated {fmtDate(n.updatedAt)}</span><button className={btnSecondary} onClick={() => setOpen({ id: n.id })}>Open</button>
          </li>))}</ul></section>}
      <section aria-labelledby="td-jobs"><h3 id="td-jobs" className="text-sm font-bold text-white mb-2">Your open jobs</h3>
        {!desk.jobs.length ? <p className="text-sm text-gray-400">No open jobs posted on Surveyor Scout. Create a hiring need to search before you publish.</p> :
          <ul className="space-y-2">{desk.jobs.map((j: any) => <JobRow key={j.id} cid={cid} job={j} canEdit={desk.canEditJobs} onFind={() => setOpen({ draft: needFromJob(j) })} onSaved={load} />)}</ul>}
      </section>
      {desk.access.owner && <AccessPanel cid={cid} ws={ws} grants={desk.grants || []} onChange={load} />}
    </div>
  );
};

const JobRow: React.FC<{ cid: string; job: any; canEdit: boolean; onFind: () => void; onSaved: () => void }> = ({ cid, job, canEdit, onFind, onSaved }) => {
  const C = { ...(job.criteria?.criteria || {}), ...(job.criteria?.edits || {}) };
  const [edit, setEdit] = useState(false);
  const [e, setE] = useState<any>(null);
  const [msg, setMsg] = useState('');
  const req = (C.creds || []).filter((c: any) => c.req !== 'p');
  const start = () => { setE({ role: C.roles?.[0] || '', kind: req[0]?.kind || '', jur: req[0]?.jur || '', creq: req[0]?.req || 'r', payType: C.pay?.type || 'hourly', min: C.pay?.min ?? '', max: C.pay?.max ?? '' }); setEdit(true); };
  const save = async () => {
    try {
      await matching.correct(cid, job.id, { roles: e.role ? [e.role] : [], creds: e.kind ? [{ kind: e.kind, jur: e.jur || 'ANY', req: e.creq }] : [], pay: e.max || e.min ? { type: e.payType, min: Number(e.min) || undefined, max: Number(e.max) || undefined } : null });
      setEdit(false); setMsg('Saved. Matches update shortly.'); onSaved();
    } catch (x: any) { setMsg(x.message); }
  };
  return (
    <li className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex-1 min-w-0 font-bold text-white">{job.title}</span>
        <button className={btnPrimary} onClick={onFind}>Find matching surveyors</button>
      </div>
      <p className="text-xs text-gray-400 mt-1">{job.criteria ? `Read as: ${[C.roles?.map((r: string) => ROLE_FAMILY_LABELS[r]).join(' / ') || 'role unclear', ...req.map((c: any) => `${c.jur === 'ANY' ? '' : `${c.jur} `}${credName(c.kind)} ${c.req === 'path' ? 'can be earned after hire' : 'required'}`), payLine(C.pay)].join(' · ')}` : 'Match details are being prepared.'}
        {canEdit && job.criteria && !edit && <button className="ml-2 underline" onClick={start}>Correct</button>}</p>
      {edit && e && <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
        <select className={inputCls} aria-label="Role" value={e.role} onChange={(x) => setE({ ...e, role: x.target.value })}><option value="">Role not set</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className={inputCls} aria-label="License" value={e.kind} onChange={(x) => setE({ ...e, kind: x.target.value })}><option value="">No license required</option>{['PLS', 'SIT', 'CST', 'FAA_PART_107'].map((k) => <option key={k} value={k}>{CRED_LABELS[k]}</option>)}</select>
        <select className={inputCls} aria-label="License state" value={e.jur} onChange={(x) => setE({ ...e, jur: x.target.value })}><option value="">Any state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className={inputCls} aria-label="Requirement" value={e.creq} onChange={(x) => setE({ ...e, creq: x.target.value })}><option value="r">Required at start</option><option value="path">Can be earned after hire</option><option value="p">Preferred</option></select>
        <select className={inputCls} aria-label="Pay basis" value={e.payType} onChange={(x) => setE({ ...e, payType: x.target.value })}><option value="hourly">Hourly</option><option value="annual">Annual</option></select>
        <input className={inputCls} type="number" aria-label="Pay from" placeholder="Pay from" value={e.min} onChange={(x) => setE({ ...e, min: x.target.value })} />
        <input className={inputCls} type="number" aria-label="Pay to" placeholder="Pay to" value={e.max} onChange={(x) => setE({ ...e, max: x.target.value })} />
        <div className="flex gap-2"><button className={btnPrimary} onClick={save}>Save</button><button className={btnSecondary} onClick={() => setEdit(false)}>Cancel</button></div>
      </div>}
      {msg && <p className="text-xs text-gray-300 mt-1" aria-live="polite">{msg}</p>}
    </li>
  );
};

const AccessPanel: React.FC<{ cid: string; ws: Workspace; grants: string[]; onChange: () => void }> = ({ cid, ws, grants, onChange }) => {
  const [err, setErr] = useState('');
  const staff = ws.team.members.filter((m) => ROLE_NAMES[m.role]);
  return (
    <section aria-labelledby="td-access" className="p-4 rounded-xl border border-gray-700">
      <h3 id="td-access" className="text-sm font-bold text-white">Who can use the Talent Desk</h3>
      <p className="text-xs text-gray-400 mt-1">You (the verified owner) always can. Give access to individual managers or recruiters; removing it takes effect immediately.</p>
      {err && <Notice tone="error">{err}</Notice>}
      {!staff.length ? <p className="text-sm text-gray-400 mt-2">No managers or recruiters on your team yet. Invite them under Team &amp; crew.</p> :
        <ul className="mt-2 space-y-1">{staff.map((m) => (
          <li key={m.userId}><label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={grants.includes(m.userId)}
            onChange={async (e) => { setErr(''); try { await matching.grant(cid, m.userId, e.target.checked); onChange(); } catch (x: any) { setErr(x.message); } }} />@{m.username} <span className="text-gray-400">· {ROLE_NAMES[m.role]}</span></label></li>))}</ul>}
    </section>
  );
};

const ReqToggle: React.FC<{ value: string; onChange: (v: string) => void; label: string }> = ({ value, onChange, label }) => (
  <select className={`${inputCls} w-36`} aria-label={`${label}: required or preferred`} value={value} onChange={(e) => onChange(e.target.value)}><option value="required">Required</option><option value="preferred">Preferred</option></select>
);
const Multi: React.FC<{ value: string[]; labels: Record<string, string>; keys?: string[]; onChange: (v: string[]) => void; label: string }> = ({ value, labels, keys, onChange, label }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{(keys || Object.keys(labels)).map((k) => (
    <button key={k} type="button" aria-pressed={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}
      className={`px-2.5 min-h-[32px] rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${value.includes(k) ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300'}`}>{labels[k] || k}</button>))}</div>
);

const NeedView: React.FC<{ cid: string; start: { id?: string; draft?: any }; onBack: () => void }> = ({ cid, start, onBack }) => {
  const [n, setN] = useState<any>(start.draft || null);
  const [out, setOut] = useState<any>(null);
  const [sort, setSort] = useState('neutral');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [editing, setEditing] = useState(!start.id);
  const apply = (r: any) => { setOut(r); setN(r.need); };
  useEffect(() => { if (start.id) matching.need(cid, start.id).then(apply).catch((e) => setErr(e.message)); }, [cid, start.id]);
  const reload = async (s = sort) => { if (out?.need?.id) apply(await matching.need(cid, out.need.id, s)); };
  const save = async (ev: React.FormEvent) => {
    ev.preventDefault(); setBusy(true); setErr('');
    try { apply(out?.need?.id ? await matching.saveNeed(cid, out.need.id, n, sort) : await matching.createNeed(cid, n, sort)); setEditing(false); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  if (!n) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock />;
  const set = (k: string, v: any) => setN({ ...n, [k]: v });
  return (
    <div className="space-y-4">
      <button className="text-sm text-gray-400 underline" onClick={onBack}>← Talent Desk</button>
      {editing ? (
        <form onSubmit={save} className="space-y-3 p-4 rounded-xl border border-gray-700">
          <h3 className="text-sm font-bold text-white">{out?.need?.id ? 'Edit hiring need' : n.jobId ? 'Confirm what this job needs' : 'Create hiring need'}</h3>
          <p className="text-xs text-gray-400">Mark only real job requirements as Required; a required item hides people whose own profile clearly conflicts with it. Everything else is a preference.</p>
          <Field label="Name for this search"><input className={inputCls} required value={n.title} onChange={(e) => set('title', e.target.value)} placeholder="Party chief, Tampa crew" /></Field>
          <div className="flex flex-wrap gap-2 items-end"><Field label="Role" className="flex-1 min-w-[12rem]"><select className={inputCls} value={n.role.v} onChange={(e) => set('role', { ...n.role, v: e.target.value })}><option value="">Any role</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><ReqToggle label="Role" value={n.role.req} onChange={(req) => set('role', { ...n.role, req })} /></div>
          <div><div className="flex items-center gap-2 mb-1"><p className="text-xs font-semibold text-gray-300 flex-1">Specialties</p><ReqToggle label="Specialties" value={n.spec.req} onChange={(req) => set('spec', { ...n.spec, req })} /></div><Multi label="Specialties" value={n.spec.v} labels={SPEC_LABELS} keys={SPEC_KEYS} onChange={(v) => set('spec', { ...n.spec, v })} /></div>
          <div><div className="flex items-center gap-2 mb-1"><p className="text-xs font-semibold text-gray-300 flex-1">Software and equipment</p><ReqToggle label="Software and equipment" value={n.tools.req} onChange={(req) => set('tools', { ...n.tools, req })} /></div><Multi label="Software and equipment" value={n.tools.v} labels={TOOL_LABELS} onChange={(v) => set('tools', { ...n.tools, v })} /></div>
          <div className="flex flex-wrap gap-2 items-end">
            <Field label="License" className="flex-1 min-w-[12rem]"><select className={inputCls} value={n.lic.kind} onChange={(e) => set('lic', { ...n.lic, kind: e.target.value })}><option value="">None needed</option>{['PLS', 'SIT', 'CST', 'FAA_PART_107'].map((k) => <option key={k} value={k}>{CRED_LABELS[k]}</option>)}</select></Field>
            <Field label="License state"><select className={inputCls} value={n.lic.jur} onChange={(e) => set('lic', { ...n.lic, jur: e.target.value })}><option value="">Any</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <ReqToggle label="License" value={n.lic.req} onChange={(req) => set('lic', { ...n.lic, req })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={n.remote} onChange={(e) => set('remote', e.target.checked)} />Remote role</label>
          {!n.remote && <Field label="Work location (City, ST)"><input className={inputCls} required value={n.loc?.label || ''} onChange={(e) => set('loc', { label: e.target.value })} placeholder="Tampa, FL" /></Field>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([['ws', 'Work style', WORK_STYLE_LABELS], ['travel', 'Travel', TRAVEL_LABELS], ['emp', 'Employment type', Object.fromEntries(EMPLOYMENT.map((x) => [x, x]))], ['start', 'Start window', START_LABELS]] as const).map(([k, l, labels]) => (
              <div key={k} className="flex gap-2 items-end"><Field label={l} className="flex-1"><select className={inputCls} value={n[k].v} onChange={(e) => set(k, { ...n[k], v: e.target.value })}><option value="">Not set</option>{Object.entries(labels).filter(([x]) => k !== 'ws' || x !== 'remote').map(([x, y]) => <option key={x} value={x}>{y as string}</option>)}</select></Field><ReqToggle label={l} value={n[k].req} onChange={(req) => set(k, { ...n[k], req })} /></div>))}
          </div>
          <div className="flex flex-wrap gap-2 items-end">
            <Field label="Pay from"><input className={inputCls} type="number" min={0} value={n.pay?.min ?? ''} onChange={(e) => set('pay', { type: n.pay?.type || 'hourly', ...n.pay, min: e.target.value })} /></Field>
            <Field label="Pay to"><input className={inputCls} type="number" min={0} value={n.pay?.max ?? ''} onChange={(e) => set('pay', { type: n.pay?.type || 'hourly', ...n.pay, max: e.target.value })} /></Field>
            <Field label="Basis"><select className={inputCls} value={n.pay?.type || 'hourly'} onChange={(e) => set('pay', { ...n.pay, type: e.target.value })}><option value="hourly">Hourly</option><option value="annual">Annual</option></select></Field>
          </div>
          <p className="text-xs text-gray-400">Pay you enter is shown to surveyors with any request you send, before they decide.</p>
          {err && <Notice tone="error">{err}</Notice>}
          <div className="flex gap-2"><button className={btnPrimary} disabled={busy}>{busy ? 'Searching…' : out?.need?.id ? 'Save and update results' : 'Save and find surveyors'}</button>{out && <button type="button" className={btnSecondary} onClick={() => setEditing(false)}>Cancel</button>}</div>
        </form>
      ) : out && <>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-lg font-bold text-white flex-1 min-w-0">{out.need.title}</h3>
          <button className={btnSecondary} onClick={() => setEditing(true)}>Adjust filters</button>
          <button className={btnDanger} onClick={async () => { await matching.closeNeed(cid, out.need.id).catch(() => {}); onBack(); }}>Close need</button>
        </div>
        <p className="text-xs text-gray-400">{[out.need.role.v && `${ROLE_FAMILY_LABELS[out.need.role.v]} (${out.need.role.req})`, out.need.remote ? 'Remote' : out.need.loc?.label, out.need.lic.kind && `${out.need.lic.jur || ''} ${credName(out.need.lic.kind)} (${out.need.lic.req})`].filter(Boolean).join(' · ')}</p>
        <Results cid={cid} out={out} sort={sort} setSort={(s) => { setSort(s); reload(s); }} reload={() => reload()} />
      </>}
    </div>
  );
};

const Results: React.FC<{ cid: string; out: any; sort: string; setSort: (s: string) => void; reload: () => void }> = ({ cid, out, sort, setSort, reload }) => {
  const contactOf = (ref: string) => out.contacts.find((c: any) => c.ref === ref);
  const short = new Set(out.shortlist.map((s: any) => s.ref));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-gray-300 flex-1">{out.total} opted-in surveyor{out.total === 1 ? '' : 's'}{out.pending ? ' · profiles are still updating, check back shortly' : ''}</p>
        <label className="text-xs text-gray-400">Order <select className={`${inputCls} w-auto inline-block ml-1`} value={sort} onChange={(e) => setSort(e.target.value)}><option value="neutral">Recently active</option><option value="criteria">Most criteria met</option></select></label>
      </div>
      {out.shortlist.length > 0 && <section aria-labelledby="td-short"><h4 id="td-short" className="text-sm font-bold text-white mb-2">Shortlist (private to your company)</h4>
        <ul className="space-y-2">{out.shortlist.map((c: any) => <Candidate key={c.ref} cid={cid} needId={out.need.id} c={c} contact={contactOf(c.ref)} listed onChange={reload} />)}</ul></section>}
      <ul className="space-y-2" aria-label="Matching surveyors">{out.results.filter((c: any) => !short.has(c.ref)).map((c: any) => <Candidate key={c.ref} cid={cid} needId={out.need.id} c={c} contact={contactOf(c.ref)} onChange={reload} />)}</ul>
      {!out.results.length && <p className="text-sm text-gray-400">No opted-in surveyors fit yet. Loosen a Required item or widen the location; new people appear as they opt in.</p>}
      {out.contacts.some((c: any) => c.revealed) && <section aria-labelledby="td-accepted"><h4 id="td-accepted" className="text-sm font-bold text-white mb-2">Accepted requests</h4>
        <ul className="space-y-1">{out.contacts.filter((c: any) => c.revealed).map((c: any) => <li key={c.ref} className="text-sm text-gray-200">{c.revealed.name} · <Link className="underline" to={`/?profile=${encodeURIComponent(c.revealed.username)}`}>@{c.revealed.username}</Link> · <Link className="underline text-brand-accent" to="/inbox">Open conversation</Link></li>)}</ul></section>}
    </div>
  );
};

const Candidate: React.FC<{ cid: string; needId: string; c: any; contact?: any; listed?: boolean; onChange: () => void }> = ({ cid, needId, c, contact, listed, onChange }) => {
  const [note, setNote] = useState(c.note || '');
  const [writing, setWriting] = useState(false);
  const [message, setMessage] = useState('');
  const [err, setErr] = useState('');
  const met = c.criteria.filter((x: any) => x.s === 'met'), check = c.criteria.filter((x: any) => x.s !== 'met');
  const run = async (fn: () => Promise<any>) => { setErr(''); try { await fn(); onChange(); } catch (x: any) { setErr(x.message); } };
  return (
    <li className="p-3 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex flex-wrap items-center gap-2"><p className="font-bold text-white flex-1">{c.alias}</p>{contact && <StatusChip tone={contact.status === 'accepted' ? 'good' : contact.status === 'pending' ? 'warn' : 'neutral'}>Request {contact.status}</StatusChip>}</div>
      <p className="text-xs text-gray-400">{[c.roles?.map((r: string) => ROLE_FAMILY_LABELS[r]).join(', '), c.market, c.relocate && 'open to relocating', c.availability && AVAILABILITY_LABELS[c.availability]].filter(Boolean).join(' · ') || 'Shares limited details'}</p>
      {(c.spec?.length > 0 || c.tools?.length > 0) && <p className="text-xs text-gray-300 mt-1">{[...c.spec.map((s: string) => SPEC_LABELS[s] || s), ...c.tools.map((t: string) => TOOL_LABELS[t] || t)].join(', ')}</p>}
      {c.licenses?.length > 0 && <p className="text-xs text-gray-300">{c.licenses.map((l: any) => `${l.jur === 'ANY' ? '' : `${stateName(l.jur)} `}${credName(l.kind)} (${l.verified ? 'verified' : 'self-reported'})`).join(' · ')}</p>}
      <div className="mt-2 grid sm:grid-cols-2 gap-2 text-xs">
        <div><p className="font-bold text-gray-300">Matches</p><ul className="text-gray-200">{met.length ? met.map((x: any, i: number) => <li key={i}>✓ {criterionText(x)}</li>) : <li className="text-gray-500">None of your filters confirmed yet</li>}</ul></div>
        {check.length > 0 && <div><p className="font-bold text-gray-300">Details to confirm</p><ul className="text-amber-200">{check.map((x: any, i: number) => <li key={i}>? {criterionText(x)}</li>)}</ul></div>}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input className={`${inputCls} flex-1 min-w-[10rem]`} aria-label="Private note" placeholder="Private note for your team" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className={btnSecondary} onClick={() => run(() => matching.shortlist(cid, needId, c.ref, note))}>{listed ? 'Save note' : 'Add to shortlist'}</button>
        {listed && <button className={btnDanger} onClick={() => run(() => matching.shortlist(cid, needId, c.ref, '', true))}>Remove</button>}
        {!contact && <button className={btnPrimary} onClick={() => setWriting(!writing)}>Send request</button>}
      </div>
      {writing && !contact && <div className="mt-2 space-y-2">
        <textarea className={inputCls} rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Introduce the role. They'll see your company name, this need, its location and any pay you entered." aria-label="Message" />
        <button className={btnPrimary} onClick={() => run(async () => { await matching.contact(cid, needId, c.ref, message); setWriting(false); })}>Send request</button>
        <p className="text-xs text-gray-400">One request per person per hiring need. Their name and contact details are shared only if they accept.</p>
      </div>}
      {err && <p className="text-xs text-red-300 mt-1">{err}</p>}
    </li>
  );
};
