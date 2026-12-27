/** Recruiter Studio: Pipeline board, Clients, Talent (saved searches), Messages and Agency (profile and team). */
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api.ts';
import { messageService, type Conversation } from '../../../services/messageService.ts';
import { btnPrimary, btnSecondary, btnDanger, Notice, LoadingBlock, inputCls, Field, fmtDate } from '../../Org/ui.tsx';
import { US_STATES } from '../../../utils/usStates.ts';
import { ProfileForm } from '../StudioShell.tsx';
import type { StudioOverview } from '../studioApi.ts';
import { recruiterApi, STAGE_LABEL, type AgencyJob, type Card, type Client } from './api.ts';
import { JobPicker } from './Matches.tsx';

const toLocal = (iso?: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');

export const RecruiterPipeline: React.FC<{ orgId: string; jobs: AgencyJob[] | null; jobId: string | null; setJob: (id: string) => void }> = ({ orgId, jobs, jobId, setJob }) => {
  const [data, setData] = useState<{ cards: Card[]; stages: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  // A refused action (403/409 from the server) shows on the card it was for; `n` remounts the card's inputs so they revert.
  const [cardErr, setCardErr] = useState<{ key: string; text: string; n: number } | null>(null);
  const load = useCallback(() => recruiterApi.pipeline(orgId, jobId || undefined).then(setData).catch((e) => setErr(e.message)), [orgId, jobId]);
  useEffect(() => { setData(null); load(); }, [load]);
  const act = async (c: Card, body: Record<string, any>) => {
    const key = `${c.jobId}:${c.talent.userId}`;
    setErr(''); setCardErr(null);
    try { await recruiterApi.act(orgId, { jobId: c.jobId, userId: c.talent.userId, ...body } as any); await load(); }
    catch (e: any) { setCardErr((p) => ({ key, text: e?.message || 'Could not update the pipeline', n: (p?.n || 0) + 1 })); }
  };
  if (!jobs || !data) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading pipeline" />;
  const stages = data.stages.filter((s) => s !== 'matched');
  return (
    <div className="space-y-4">
      <JobPicker jobs={jobs} value={jobId || ''} onChange={setJob} all />
      {err && <Notice tone="error">{err}</Notice>}
      {!data.cards.length ? <p className="text-sm text-gray-400">Nobody yet. Invite people from Matches, or wait for applicants; both land here.</p> : (
        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {['matched', ...stages].map((s) => {
            const cards = data.cards.filter((c) => c.stage === s);
            if (s === 'matched' && !cards.length) return null;
            return (
              <section key={s} aria-label={STAGE_LABEL[s]} className="snap-start shrink-0 w-64 rounded-xl bg-gray-900/60 border border-gray-800 p-2">
                <h3 className="text-xs font-black uppercase tracking-wide text-gray-300 px-1 mb-2">{STAGE_LABEL[s]} <span className="text-gray-400">{cards.length}</span></h3>
                <ul className="space-y-2">
                  {cards.map((c) => {
                    const key = `${c.jobId}:${c.talent.userId}`;
                    return (
                      <li key={key} className="rounded-lg bg-gray-800/80 border border-gray-700 p-2">
                        <button type="button" className="w-full text-left" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                          <p className="text-sm font-bold text-white truncate">{c.talent.name}</p>
                          <p className="text-xs text-gray-400 truncate">{c.talent.headline || '—'}{!jobId ? ` · ${c.jobTitle}` : ''}</p>
                          <p className="text-xs mt-0.5 text-gray-300">
                            {c.applied ? 'Applied' : c.response === 'interested' ? 'Said Interested' : c.response === 'declined' ? 'Passed' : c.invitedAt ? 'Invited' : 'Shortlisted'}
                            {c.score != null && ` · ${c.score}`}{c.interviewAt && ` · interview ${fmtDate(c.interviewAt)}`}
                          </p>
                        </button>
                        {open === key && (
                          <div key={cardErr?.key === key ? cardErr.n : 0} className="mt-2 space-y-2">
                            {cardErr?.key === key && <Notice tone="error">{cardErr.text}</Notice>}
                            <label className="block text-xs text-gray-400">Stage
                              <select className={`${inputCls} mt-0.5`} value={c.stage} onChange={(e) => act(c, { action: 'stage', stage: e.target.value })}>
                                {/* Shortlisted cards sit in 'matched', which is not a stage you move people to. */}
                                {c.stage === 'matched' && <option value="matched" disabled>{STAGE_LABEL.matched || 'Matched'}</option>}
                                {stages.map((x) => <option key={x} value={x}>{STAGE_LABEL[x]}</option>)}
                              </select>
                            </label>
                            <label className="block text-xs text-gray-400">Interview
                              <input type="datetime-local" className={`${inputCls} mt-0.5`} defaultValue={toLocal(c.interviewAt)}
                                onBlur={(e) => { const v = e.target.value; if (v !== toLocal(c.interviewAt)) act(c, { action: 'interview', at: v ? new Date(v).toISOString() : null }); }} />
                            </label>
                            {c.interviewAt && c.id && <a className="text-xs underline text-brand-accent" href={`/api/studio/${encodeURIComponent(orgId)}/pipeline/${encodeURIComponent(c.id)}/calendar`}>Calendar file</a>}
                            <label className="block text-xs text-gray-400">Private note
                              <textarea className={`${inputCls} mt-0.5 h-auto`} rows={2} defaultValue={c.note} onBlur={(e) => e.target.value !== c.note && act(c, { action: 'note', note: e.target.value })} />
                            </label>
                            <div className="flex flex-wrap gap-2 text-xs">
                              <a className="underline text-gray-300" href={`/?profile=${encodeURIComponent(c.talent.username)}`} target="_blank" rel="noreferrer">Profile</a>
                              <Link className="underline text-gray-300" to="/inbox">Messages</Link>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      <p className="text-xs text-gray-400">Notes and stages are private to your agency. Seekers only see invitations, interview times and "placed".</p>
    </div>
  );
};

export const RecruiterClients: React.FC<{ orgId: string }> = ({ orgId }) => {
  const [list, setList] = useState<Client[] | null>(null);
  const [form, setForm] = useState({ name: '', state: '', notes: '', confidential: false });
  const [err, setErr] = useState('');
  const load = useCallback(() => recruiterApi.clients(orgId).then((r) => setList(r.clients)).catch((e) => setErr(e.message)), [orgId]);
  useEffect(() => { load(); }, [load]);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { await recruiterApi.addClient(orgId, form as any); setForm({ name: '', state: '', notes: '', confidential: false }); load(); } catch (x: any) { setErr(x.message); }
  };
  if (!list) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading clients" />;
  return (
    <div className="space-y-4 max-w-3xl">
      <form onSubmit={add} className="grid sm:grid-cols-[1fr_6rem_auto] gap-2 items-end">
        <Field label="Client firm"><input className={inputCls} required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="State"><select className={inputCls} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })}><option value="">—</option>{US_STATES.map((s) => <option key={s.abbr}>{s.abbr}</option>)}</select></Field>
        <button className={btnPrimary}>Add client</button>
        <Field label="Notes (private)" className="sm:col-span-3"><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        <label className="sm:col-span-3 inline-flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={form.confidential} onChange={(e) => setForm({ ...form, confidential: e.target.checked })} /> Confidential: never shown to job seekers</label>
      </form>
      {err && <Notice tone="error">{err}</Notice>}
      {!list.length ? <p className="text-sm text-gray-400">No clients yet. Clients you name on job posts appear here too.</p> : (
        <ul className="divide-y divide-gray-800 rounded-xl border border-gray-700">
          {list.map((c) => (
            <li key={c.id || c.name} className="p-3 flex flex-wrap items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-white">{c.name}{c.confidential && <span className="ml-2 text-xs text-amber-300">Confidential</span>}{c.fromJobs && <span className="ml-2 text-xs text-gray-400">From your job posts</span>}</p>
                <p className="text-xs text-gray-400">{c.openJobs} open of {c.jobs} job{c.jobs === 1 ? '' : 's'} · {c.placements} placement{c.placements === 1 ? '' : 's'}{c.notes ? ` · ${c.notes}` : ''}</p>
              </div>
              {c.id && <button className={btnDanger} onClick={async () => { if (window.confirm(`Remove ${c.name} from your clients?`)) { await recruiterApi.removeClient(orgId, c.id!).catch((e) => setErr(e.message)); load(); } }}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const RecruiterTalent: React.FC<{ orgId: string }> = ({ orgId }) => {
  const [list, setList] = useState<Awaited<ReturnType<typeof recruiterApi.searches>>['searches'] | null>(null);
  const [q, setQ] = useState({ q: '', state: '', license: '', minYears: '', seeking: false, relocate: true });
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const load = useCallback(() => recruiterApi.searches(orgId).then((r) => setList(r.searches)).catch((e) => setMsg({ tone: 'error', text: e.message })), [orgId]);
  useEffect(() => { load(); }, [load]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    try { const r = await recruiterApi.addSearch(orgId, { query: { ...q, minYears: Number(q.minYears) || 0 } }); setMsg({ tone: 'success', text: `Saved "${r.name}". ${r.matching} surveyor${r.matching === 1 ? '' : 's'} match now; we'll notify you weekly about new ones.` }); load(); }
    catch (x: any) { setMsg({ tone: 'error', text: x.message }); }
  };
  return (
    <div className="space-y-5 max-w-3xl">
      <div className="rounded-xl border border-gray-700 p-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-gray-200 flex-1 min-w-[14rem]">Search everyone who lets recruiters contact them, with distance from your jobs, experience, licences and relocation, on a list or a map.</p>
        <Link to="/talent" className={btnPrimary}>Open Find talent</Link>
      </div>
      <section aria-labelledby="rec-saved">
        <h2 id="rec-saved" className="text-sm font-bold text-white mb-2">Saved searches (weekly alerts)</h2>
        <form onSubmit={save} className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <Field label="Keywords" className="col-span-2"><input className={inputCls} value={q.q} onChange={(e) => setQ({ ...q, q: e.target.value })} placeholder="party chief, Civil 3D…" /></Field>
          <Field label="State"><select className={inputCls} value={q.state} onChange={(e) => setQ({ ...q, state: e.target.value })}><option value="">Any</option>{US_STATES.map((s) => <option key={s.abbr}>{s.abbr}</option>)}</select></Field>
          <Field label="Licence"><select className={inputCls} value={q.license} onChange={(e) => setQ({ ...q, license: e.target.value })}>
            <option value="">Any</option><option value="PLS">PLS / RPLS</option><option value="SIT">SIT / LSIT</option><option value="CST">CST</option><option value="FAA_PART_107">FAA Part 107</option></select></Field>
          <Field label="Min. years"><input type="number" min={0} max={40} className={inputCls} value={q.minYears} onChange={(e) => setQ({ ...q, minYears: e.target.value })} /></Field>
          <label className="inline-flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={q.seeking} onChange={(e) => setQ({ ...q, seeking: e.target.checked })} /> Actively seeking</label>
          <label className="inline-flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={q.relocate} onChange={(e) => setQ({ ...q, relocate: e.target.checked })} /> Include people relocating to the state</label>
          <button className={btnPrimary}>Save search</button>
        </form>
        {msg && <div className="mt-2"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
        {list && (list.length ? (
          <ul className="mt-3 divide-y divide-gray-800 rounded-xl border border-gray-700">
            {list.map((s) => (
              <li key={s.id} className="p-3 flex items-center gap-2">
                <span className="flex-1 text-sm text-white">{s.name}<span className="block text-xs text-gray-400">{s.lastRunAt ? `Checked ${fmtDate(s.lastRunAt)}` : ''}</span></span>
                <button className={btnDanger} onClick={async () => { await recruiterApi.removeSearch(orgId, s.id); load(); }}>Delete</button>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-gray-400">No saved searches yet.</p>)}
      </section>
    </div>
  );
};

export const RecruiterMessages: React.FC = () => {
  const [list, setList] = useState<Conversation[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { messageService.list().then((r) => setList(r.conversations)).catch((e) => setErr(e.message)); }, []);
  if (!list) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading messages" />;
  return (
    <div className="space-y-3 max-w-2xl">
      <div className="flex items-center gap-2"><p className="text-sm text-gray-400 flex-1">Your recent conversations with surveyors.</p><Link to="/inbox" className={btnSecondary}>Open inbox</Link></div>
      {!list.length ? <p className="text-sm text-gray-400">No conversations yet. When someone says Interested, a conversation starts here.</p> : (
        <ul className="divide-y divide-gray-800 rounded-xl border border-gray-700">
          {list.slice(0, 20).map((c) => (
            <li key={c.id}><Link to="/inbox" className="block p-3 hover:bg-white/5">
              <p className="text-sm text-white font-bold">{c.otherName}{c.unread && <span className="ml-2 text-xs text-black bg-brand-accent rounded-full px-1.5">New</span>}</p>
              <p className="text-xs text-gray-400 truncate">{c.topic ? `${c.topic} · ` : ''}{c.lastFromMe ? 'You: ' : ''}{c.lastText}</p>
            </Link></li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const RecruiterAgency: React.FC<{ ov: StudioOverview; reload: () => Promise<void> }> = ({ ov, reload }) => (
  <div className="space-y-8">
    <ProfileForm ov={ov} reload={reload} extra={(v, set) => (
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="LinkedIn"><input className={inputCls} value={v.linkedin || ''} onChange={(e) => set('linkedin', e.target.value)} placeholder="https://linkedin.com/company/…" /></Field>
        <Field label="States you cover" hint="Comma-separated, e.g. TX, OK"><input className={inputCls} value={v.regions || ''} onChange={(e) => set('regions', e.target.value)} /></Field>
        <Field label="Roles you place" hint="e.g. Party chiefs, CAD techs, Licensed surveyors" className="sm:col-span-2"><input className={inputCls} value={v.specialties || ''} onChange={(e) => set('specialties', e.target.value)} /></Field>
      </div>
    )} />
    {ov.org.companyId && <AgencyTeam companyId={ov.org.companyId} canManage={ov.org.role === 'owner' || ov.org.role === 'admin'} />}
  </div>
);

const AgencyTeam: React.FC<{ companyId: string; canManage: boolean }> = ({ companyId, canManage }) => {
  const [t, setT] = useState<{ members: any[]; invites: any[]; seats: { used: number; limit: number } } | null>(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const load = useCallback(() => api<any>(`/api/companies/${encodeURIComponent(companyId)}/team`).then(setT).catch((e) => setMsg({ tone: 'error', text: e.message })), [companyId]);
  useEffect(() => { load(); }, [load]);
  const invite = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    try { await api(`/api/companies/${encodeURIComponent(companyId)}/team`, { body: { username: name, role: 'recruiter' } }); setName(''); setMsg({ tone: 'success', text: 'Invitation sent. They accept it from their notifications.' }); load(); }
    catch (x: any) { setMsg({ tone: 'error', text: x.message }); }
  };
  return (
    <section aria-labelledby="agency-team" className="max-w-2xl">
      <h2 id="agency-team" className="text-sm font-bold text-white mb-2">Team {t && <span className="text-gray-400 font-normal">· {t.seats.used} of {t.seats.limit} seats</span>}</h2>
      {t && <ul className="divide-y divide-gray-800 rounded-xl border border-gray-700 mb-3">
        {t.members.map((m) => (
          <li key={m.user_id} className="p-3 flex items-center gap-2 text-sm"><span className="flex-1 text-white">@{m.username || m.user_id}</span><span className="text-xs text-gray-400 capitalize">{m.role}</span>
            {canManage && m.role !== 'owner' && <button className={btnDanger} onClick={async () => { if (window.confirm(`Remove @${m.username}?`)) { await api(`/api/companies/${encodeURIComponent(companyId)}/team/${encodeURIComponent(m.user_id)}`, { method: 'DELETE' }).catch((e) => setMsg({ tone: 'error', text: e.message })); load(); } }}>Remove</button>}
          </li>
        ))}
        {t.invites.map((i) => <li key={i.id} className="p-3 text-sm text-gray-400">@{i.username} · invited, waiting</li>)}
      </ul>}
      {canManage && <form onSubmit={invite} className="flex gap-2"><input className={inputCls} placeholder="Teammate's username" value={name} onChange={(e) => setName(e.target.value)} required /><button className={btnPrimary}>Invite</button></form>}
      {msg && <div className="mt-2"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </section>
  );
};
