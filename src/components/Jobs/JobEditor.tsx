import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { takeHandoff } from '../marvin/handoff.ts';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { User } from '../../types.ts';
import { ApiError } from '../../services/api.ts';
import { orgService, STATES, type Office } from '../../services/orgService.ts';
import { jobsV2, ROLE_FAMILY_LABELS, SENIORITY_LABELS, PROJECT_LABELS, WORK_STYLE_LABELS, TRAVEL_LABELS, RELOCATION_LABELS, relocationText, relocationOffered, CRED_LABELS, CRED_REQ_LABELS, STATE_CREDS, payText, travelText } from '../../services/jobsV2.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate } from '../Org/ui.tsx';

interface Props { user: User | null; authLoading: boolean; onSignIn: () => void }
type Cred = { kind: string; jurisdiction: string; requirement: string };
interface Form {
  title: string; description: string; roleFamily: string; seniority: string; employmentType: string; workStyle: string;
  reportingOfficeId: string; workCity: string; workState: string; regionStates: string; regionDescription: string;
  travelLevel: string; travelPercent: string; relocLevel: string; relocAmount: string; relocNote: string; payType: string; payMin: string; payMax: string;
  credsMode: 'unanswered' | 'none' | 'list'; creds: Cred[]; projectTypes: string[]; equipment: string; software: string;
}
const blank: Form = { title: '', description: '', roleFamily: '', seniority: 'unknown', employmentType: 'Full-time', workStyle: '', reportingOfficeId: '', workCity: '', workState: '',
  regionStates: '', regionDescription: '', travelLevel: 'unknown', travelPercent: '', relocLevel: 'unknown', relocAmount: '', relocNote: '', payType: '', payMin: '', payMax: '', credsMode: 'unanswered', creds: [], projectTypes: [], equipment: '', software: '' };
const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

function fromJob(j: any): Form {
  return { ...blank, title: j.title || '', description: j.description || '', roleFamily: j.roleFamily || '', seniority: j.seniority || 'unknown',
    employmentType: j.employmentType || 'Full-time', workStyle: j.workStyle || '', reportingOfficeId: j.reportingOfficeId || '',
    workCity: j.workLocation?.city || '', workState: j.workLocation?.state || '', regionStates: (j.workRegion?.states || []).join(', '), regionDescription: j.workRegion?.description || '',
    travelLevel: j.travel?.level || 'unknown', travelPercent: j.travel?.percent !== undefined ? String(j.travel.percent) : '',
    relocLevel: j.relocation?.level || 'unknown', relocAmount: j.relocation?.amount ? String(j.relocation.amount) : '', relocNote: j.relocation?.note || '',
    payType: j.compensation?.type || '', payMin: j.compensation?.min !== undefined ? String(j.compensation.min) : '', payMax: j.compensation?.max !== undefined ? String(j.compensation.max) : '',
    credsMode: Array.isArray(j.credentials) ? (j.credentials.length ? 'list' : 'none') : 'unanswered', creds: j.credentials || [], projectTypes: j.projectTypes || [],
    equipment: (j.equipment || []).join(', '), software: (j.software || []).join(', ') };
}
function toBody(f: Form) {
  const body: any = {
    title: f.title.trim(), description: f.description.trim(), employmentType: f.employmentType,
    roleFamily: f.roleFamily || 'unknown', seniority: f.seniority || 'unknown', workStyle: f.workStyle || 'unknown',
    reportingOfficeId: f.reportingOfficeId || null, workLocation: f.workCity && f.workState ? { city: f.workCity, state: f.workState } : null,
    workRegion: { states: splitList(f.regionStates).map((s) => s.toUpperCase()), description: f.regionDescription },
    travel: { level: f.travelLevel || 'unknown', ...(f.travelPercent !== '' ? { percent: Number(f.travelPercent) } : {}) },
    relocation: { level: f.relocLevel || 'unknown', ...(relocationOffered({ level: f.relocLevel }) && f.relocAmount !== '' ? { amount: Number(f.relocAmount) } : {}),
      ...(relocationOffered({ level: f.relocLevel }) && f.relocNote.trim() ? { note: f.relocNote.trim() } : {}) },
    projectTypes: f.projectTypes, equipment: splitList(f.equipment), software: splitList(f.software),
  };
  if (f.payType) body.compensation = f.payType === 'unknown' ? { type: 'unknown' } : { type: f.payType, ...(f.payMin ? { min: Number(f.payMin) } : {}), ...(f.payMax ? { max: Number(f.payMax) } : {}) };
  if (f.credsMode === 'none') body.credentials = [];
  if (f.credsMode === 'list') body.credentials = f.creds;
  if (!body.description) delete body.description;
  return body;
}

export const JobEditor: React.FC<Props> = ({ user, authLoading, onSignIn }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.hash ? location.search : window.location.search);
  const firmId = params.get('firm') || '';
  const jobId = params.get('job') || '';
  const setParams = (next: Record<string, string>) => navigate(`/post-job?${new URLSearchParams({ ...(firmId ? { firm: firmId } : {}), ...(jobId ? { job: jobId } : {}), ...next }).toString()}`, { replace: true });

  if (!user) {
    if (authLoading) return <div className="m-auto p-8 w-full max-w-3xl"><LoadingBlock label="Checking your account" /></div>;
    return (
      <div className="m-auto p-8 text-center max-w-sm">
        <h1 className="text-xl font-bold text-white mb-2">Post a job</h1>
        <p className="text-sm text-gray-300 mb-4">Sign in to post a job for your company. You'll come right back here.</p>
        <button onClick={onSignIn} className={btnPrimary}>Sign in</button>
      </div>
    );
  }
  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto px-4 py-6 pb-28">
        {firmId ? <Editor key={`${firmId}:${jobId}`} firmId={firmId} jobId={jobId} officeParam={params.get('office') || ''} onCreated={(id) => setParams({ job: id })} />
          : <FirmChooser onPick={(id) => navigate(`/post-job?firm=${encodeURIComponent(id)}`)} />}
      </div>
    </div>
  );
};

const FirmChooser: React.FC<{ onPick: (id: string) => void }> = ({ onPick }) => {
  const [orgs, setOrgs] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { orgService.status().then((s) => setOrgs(s.organizations.filter((o) => o.listingStatus === 'published' || o.role))).catch((e) => setError(e.message)); }, []);
  useEffect(() => { if (orgs?.length === 1) onPick(orgs[0].id); }, [orgs]);
  if (error) return <Notice tone="error">Could not load your companies: {error}</Notice>;
  if (!orgs) return <LoadingBlock label="Loading your companies" />;
  if (!orgs.length) return (
    <div className="max-w-lg mx-auto p-6 rounded-xl border border-dashed border-gray-600 text-center">
      <h1 className="text-xl font-bold text-white">Post a job</h1>
      <p className="text-sm text-gray-400 mt-2">Jobs are posted by a company on Surveyor Scout. Claim or add yours first; you can draft the job while it's reviewed.</p>
      <Link to="/list?intent=job" className={`${btnPrimary} mt-4`}>Find or add your company</Link>
    </div>
  );
  return (
    <div className="max-w-lg mx-auto">
      <h1 className="text-2xl font-black text-white">Post a job for…</h1>
      <ul className="mt-4 space-y-2">{orgs.map((o) => (
        <li key={o.id}><button onClick={() => onPick(o.id)} className="w-full text-left p-4 rounded-xl bg-gray-900/60 border border-gray-700 hover:border-gray-500 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
          <span className="block font-bold text-white">{o.name}</span><span className="block text-xs text-gray-400">{[o.city, o.state].filter(Boolean).join(', ')} · {o.role}</span>
        </button></li>
      ))}</ul>
    </div>
  );
};

const Editor: React.FC<{ firmId: string; jobId: string; officeParam?: string; onCreated: (id: string) => void }> = ({ firmId, jobId, officeParam, onCreated }) => {
  // A new job can start from a description Marvin wrote ("Use in job post").
  const [fromMarvin] = useState(() => (jobId ? null : takeHandoff('job_post')));
  const [form, setForm] = useState<Form | null>(jobId ? null : fromMarvin ? { ...blank, title: fromMarvin.title.slice(0, 120), description: fromMarvin.description.slice(0, 20000) } : blank);
  const [job, setJob] = useState<any>(null);
  const [offices, setOffices] = useState<Office[]>([]);
  const [firmName, setFirmName] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const ws = await orgService.workspace(firmId);
      if (!ws.access.caps.includes('jobs')) { setLoadError(ws.access.role === 'pending_claimant' || ws.access.role === 'draft_creator' ? 'pending' : 'forbidden'); return; }
      // Branch staff see only their own offices; the dashboard's "Post a job here" link prefills one.
      const mine: string[] = (ws as any).myOfficeIds || [];
      const allowed = mine.length ? ws.offices.filter((o) => mine.includes(o.id)) : ws.offices;
      setOffices(allowed); setFirmName(ws.organization.name);
      const pre = allowed.find((o) => o.id === officeParam)?.id || (allowed.length === 1 ? allowed[0].id : '');
      if (!jobId && pre) setForm((f) => (f && !f.reportingOfficeId ? { ...f, reportingOfficeId: pre } : f));
      // A new job starts from the firm's relocation default (Jobs & hiring tab).
      const reloc = ws.organization.hiringDefaults?.relocation;
      if (!jobId && reloc && reloc.level !== 'unknown') setForm((f) => (f && f.relocLevel === 'unknown'
        ? { ...f, relocLevel: reloc.level, relocAmount: reloc.amount ? String(reloc.amount) : '', relocNote: reloc.note || '' } : f));
      if (jobId) { const p = await jobsV2.preview(jobId); setJob(p.job); setProblems(p.problems); setForm((f) => f || fromJob(p.job)); }
    } catch (e: any) { setLoadError(e instanceof ApiError && e.status === 403 ? 'forbidden' : e.message); }
  }, [firmId, jobId]);
  useEffect(() => { load(); }, [load]);

  if (loadError === 'pending') return <Notice tone="warn">Your company is still under review. <Link className="underline font-bold" to={`/org?firm=${encodeURIComponent(firmId)}&tab=jobs`}>Prepare a job draft</Link> now; you can publish once it's approved.</Notice>;
  if (loadError === 'forbidden') return <Notice tone="error">You can't post jobs for this company. <Link className="underline font-bold" to="/list?intent=job">Find your company</Link></Notice>;
  if (loadError) return <Notice tone="error">Could not load: {loadError} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!form) return <LoadingBlock label="Loading job" />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });
  const bind = (k: keyof Form) => ({ value: form[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => set(k, e.target.value as any) });
  const status = job?.status || 'draft';

  const save = async (): Promise<string | null> => {
    const body = toBody(form);
    if (!body.title) { setMsg({ tone: 'error', text: 'Add a job title first.' }); return null; }
    if (jobId) { await jobsV2.update(jobId, body); const p = await jobsV2.preview(jobId); setJob(p.job); setProblems(p.problems); return jobId; }
    const r = await jobsV2.create(firmId, body);
    setProblems(r.problems); onCreated(r.job.id); return r.job.id;
  };
  const run = async (label: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(label); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: done }); }
    catch (e: any) {
      if (e instanceof ApiError && e.details?.problems) setProblems(e.details.problems);
      setMsg({ tone: 'error', text: e.message });
    } finally { setBusy(null); }
  };
  const act = (action: string, done: string) => run(action, async () => {
    const id = await save(); if (!id) throw new Error('Save the draft first.');
    const r = await jobsV2.transition(id, action); setJob({ ...job, ...r.job }); const p = await jobsV2.preview(id); setProblems(p.problems);
  }, done);

  const office = offices.find((o) => o.id === form.reportingOfficeId);
  const credRow = (c: Cred, i: number) => (
    <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_6rem_11rem_auto] gap-2 items-end">
      <Field label="Credential"><select className={inputCls} value={c.kind} onChange={(e) => set('creds', form.creds.map((x, j) => (j === i ? { ...x, kind: e.target.value, jurisdiction: STATE_CREDS.has(e.target.value) && x.jurisdiction === 'ANY' ? (office?.state || '') : x.jurisdiction } : x)))}>
        {Object.entries(CRED_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <Field label="State"><select className={inputCls} value={c.jurisdiction} onChange={(e) => set('creds', form.creds.map((x, j) => (j === i ? { ...x, jurisdiction: e.target.value } : x)))}>
        {!STATE_CREDS.has(c.kind) && <option value="ANY">Any</option>}<option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="When"><select className={inputCls} value={c.requirement} onChange={(e) => set('creds', form.creds.map((x, j) => (j === i ? { ...x, requirement: e.target.value } : x)))}>
        {Object.entries(CRED_REQ_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      <button type="button" className={btnDanger} aria-label="Remove credential" onClick={() => set('creds', form.creds.filter((_, j) => j !== i))}>Remove</button>
    </div>
  );

  return (
    <div>
      <Link to={`/org?firm=${encodeURIComponent(firmId)}&tab=jobs`} className="text-sm text-gray-400 hover:text-white underline">← {firmName || 'Company'} jobs</Link>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-black text-white flex-1">{jobId ? 'Edit job' : 'Post a job'}</h1>
        <StatusChip tone={status === 'active' ? 'good' : status === 'draft' || status === 'paused' ? 'warn' : 'neutral'}>{status}</StatusChip>
        {job?.expiresAt && status === 'active' && <span className="text-xs text-gray-400">Listed until {fmtDate(job.expiresAt)}</span>}
      </div>
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-[1fr_22rem] gap-6">
        {fromMarvin && !jobId && <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-sm text-amber-100">Title and description filled in by Marvin. Check them before saving.</p>}
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); run('save', save, 'Draft saved'); }}>
          <section className="space-y-3">
            <Field label="Job title"><input className={inputCls} required maxLength={200} {...bind('title')} placeholder="Party Chief" /></Field>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Survey role family"><select className={inputCls} {...bind('roleFamily')}><option value="">Not stated</option>{Object.entries(ROLE_FAMILY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Seniority"><select className={inputCls} {...bind('seniority')}><option value="unknown">Not stated</option>{Object.entries(SENIORITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Employment"><select className={inputCls} {...bind('employmentType')}>{['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship'].map((t) => <option key={t}>{t}</option>)}</select></Field>
            </div>
          </section>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-white mb-1">Where the work is</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Work style"><select className={inputCls} {...bind('workStyle')}><option value="">Not stated</option>{Object.entries(WORK_STYLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Reporting office" hint={offices.length ? undefined : <Link className="underline" to={`/org?firm=${encodeURIComponent(firmId)}&tab=offices`}>Add your offices</Link>}>
                <select className={inputCls} {...bind('reportingOfficeId')}><option value="">None / not applicable</option>{offices.map((o) => <option key={o.id} value={o.id}>{o.label} · {o.city}, {o.state}</option>)}</select>
              </Field>
              <Field label="Actual work city (if not the office)"><input className={inputCls} {...bind('workCity')} /></Field>
              <Field label="Work city state"><select className={inputCls} {...bind('workState')}><option value="">—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Work region states" hint="Comma separated, e.g. NC, SC"><input className={inputCls} {...bind('regionStates')} /></Field>
              <Field label="Work region notes"><input className={inputCls} maxLength={200} {...bind('regionDescription')} placeholder="Charlotte metro and upstate SC" /></Field>
              <Field label="Travel"><select className={inputCls} {...bind('travelLevel')}><option value="unknown">Not stated</option>{Object.entries(TRAVEL_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Travel %"><input className={inputCls} type="number" min={0} max={100} {...bind('travelPercent')} /></Field>
            </div>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-white mb-1">Relocation</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Do you pay to move a hire?"><select className={inputCls} {...bind('relocLevel')}><option value="unknown">Not stated</option>{Object.entries(RELOCATION_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              {relocationOffered({ level: form.relocLevel }) && <>
                <Field label="Up to ($, optional)"><input className={inputCls} type="number" min={1} max={250000} step={100} {...bind('relocAmount')} /></Field>
                <Field label="Details (optional)"><input className={inputCls} maxLength={200} {...bind('relocNote')} placeholder="30 days of temporary housing" /></Field>
              </>}
            </div>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-white mb-1">Pay</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Pay basis"><select className={inputCls} {...bind('payType')}><option value="">Choose…</option><option value="hourly">Hourly</option><option value="annual">Annual salary</option><option value="unknown">Not disclosed</option></select></Field>
              {form.payType && form.payType !== 'unknown' && <>
                <Field label={`Minimum ${form.payType === 'hourly' ? '($/hr)' : '($/yr)'}`}><input className={inputCls} type="number" min={0} step="any" {...bind('payMin')} /></Field>
                <Field label={`Maximum ${form.payType === 'hourly' ? '($/hr)' : '($/yr)'}`}><input className={inputCls} type="number" min={0} step="any" {...bind('payMax')} /></Field>
              </>}
            </div>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="text-sm font-bold text-white mb-1">Credentials</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Credentials">
              {([['none', 'None required'], ['list', 'List credentials']] as const).map(([v, l]) => (
                <label key={v} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ${form.credsMode === v ? 'border-brand-accent bg-brand-accent/10 text-white' : 'border-gray-700 text-gray-300'}`}>
                  <input type="radio" name="credsMode" className="accent-[#ff9900]" checked={form.credsMode === v} onChange={() => setForm({ ...form, credsMode: v, creds: v === 'list' && !form.creds.length ? [{ kind: 'PLS', jurisdiction: office?.state || '', requirement: 'required_at_start' }] : form.creds })} />{l}
                </label>
              ))}
            </div>
            {form.credsMode === 'list' && <div className="space-y-2">{form.creds.map(credRow)}
              <button type="button" className={btnSecondary} onClick={() => set('creds', [...form.creds, { kind: 'SIT', jurisdiction: office?.state || '', requirement: 'preferred' }])}>+ Add credential</button></div>}
          </fieldset>
          <fieldset>
            <legend className="text-sm font-bold text-white mb-2">Project types</legend>
            <div className="flex flex-wrap gap-2">{Object.entries(PROJECT_LABELS).map(([k, l]) => {
              const on = form.projectTypes.includes(k);
              return <button type="button" key={k} aria-pressed={on} onClick={() => set('projectTypes', on ? form.projectTypes.filter((x) => x !== k) : [...form.projectTypes, k])}
                className={`px-3 min-h-[34px] rounded-full text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${on ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-600 text-gray-300'}`}>{l}</button>;
            })}</div>
          </fieldset>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Equipment" hint="Comma separated"><input className={inputCls} {...bind('equipment')} placeholder="Trimble S7, R12i, Leica TS16" /></Field>
            <Field label="Software" hint="Comma separated"><input className={inputCls} {...bind('software')} placeholder="Civil 3D, Trimble Business Center" /></Field>
          </div>
          <Field label="Description" hint="At least 80 characters to publish."><textarea className={`${inputCls} min-h-[160px]`} maxLength={20000} {...bind('description')} /></Field>

          {problems.length > 0 && <Notice tone="warn"><p className="font-bold">Before publishing:</p><ul className="list-disc list-inside mt-1">{problems.map((p) => <li key={p}>{p}</li>)}</ul></Notice>}
          {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
          <div className="flex flex-wrap gap-2 sticky bottom-0 py-3 bg-brand-primary/95 border-t border-gray-800">
            {['draft', 'active', 'paused'].includes(status) && <button className={btnSecondary} disabled={!!busy}>{busy === 'save' ? 'Saving…' : status === 'draft' ? 'Save draft' : 'Save changes'}</button>}
            {status === 'draft' && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => act('publish', 'Published. It is now on the Jobs board and your company profile.')}>{busy === 'publish' ? 'Publishing…' : 'Publish'}</button>}
            {status === 'active' && <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => act('pause', 'Paused. It is hidden from the board until you resume it.')}>Pause</button>}
            {status === 'paused' && <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => act('resume', 'Resumed.')}>Resume</button>}
            {['active', 'paused'].includes(status) && <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => act('renew', 'Renewed for 30 more days.')}>Renew</button>}
            {['active', 'paused'].includes(status) && <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => { if (confirm('Mark this job as filled? It leaves the board.')) act('fill', 'Marked filled.'); }}>Mark filled</button>}
            {['draft', 'active', 'paused'].includes(status) && jobId && <button type="button" className={btnDanger} disabled={!!busy} onClick={() => { if (confirm('Close this job? This cannot be undone.')) act('close', 'Closed.'); }}>Close</button>}
          </div>
        </form>
        <aside aria-label="Preview" className="lg:sticky lg:top-4 self-start">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">Preview</p>
          <JobPreviewCard form={form} firmName={firmName} office={office} />
        </aside>
      </div>
    </div>
  );
};

const JobPreviewCard: React.FC<{ form: Form; firmName: string; office?: Office }> = ({ form, firmName, office }) => {
  const b = useMemo(() => toBody(form), [form]);
  const where = b.workLocation ? `${b.workLocation.city}, ${b.workLocation.state}` : office ? `${office.city}, ${office.state}` : b.workStyle === 'remote' ? 'Remote' : 'Location not stated';
  return (
    <div className="p-4 rounded-xl bg-gray-900/70 border border-gray-700 space-y-2">
      <p className="text-lg font-bold text-white break-words">{b.title || 'Job title'}</p>
      <p className="text-sm text-brand-accent font-semibold">{firmName}</p>
      <p className="text-xs text-gray-400">{where}{office ? ` · reports to ${office.label}` : ''}</p>
      <div className="flex flex-wrap gap-1.5 text-xs">
        {[ROLE_FAMILY_LABELS[b.roleFamily], SENIORITY_LABELS[b.seniority], WORK_STYLE_LABELS[b.workStyle], b.employmentType].filter(Boolean).map((t) => <span key={t} className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-gray-200">{t}</span>)}
      </div>
      <p className="text-sm font-bold text-emerald-400">{payText(b.compensation)}</p>
      <p className="text-xs text-gray-300">{travelText(b.travel)}{relocationOffered(b.relocation) ? ` · Relocation: ${relocationText(b.relocation).toLowerCase()}` : ''}</p>
      <p className="text-xs text-gray-300">{b.credentials === undefined ? 'Credentials not stated' : b.credentials.length ? b.credentials.map((c: Cred) => `${c.kind}${c.jurisdiction && c.jurisdiction !== 'ANY' ? ` (${c.jurisdiction})` : ''}: ${CRED_REQ_LABELS[c.requirement].toLowerCase()}`).join(' · ') : 'No credentials required'}</p>
      {b.description && <p className="text-xs text-gray-400 line-clamp-6 whitespace-pre-line">{b.description}</p>}
      <p className="text-xs text-gray-400 pt-1 border-t border-gray-800">Posted on Surveyor Scout by {firmName || 'your company'} · Apply on Surveyor Scout</p>
    </div>
  );
};
