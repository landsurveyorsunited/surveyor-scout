import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { directoryV2, TIMING_LABELS } from '../../services/directoryV2.ts';
import { orgService, type Workspace } from '../../services/orgService.ts';
import { ownerHub, STAGE_LABELS, STAGE_NEXT, money, minutesLabel, type LeadStage, type Quote, type QuoteItem, type Client } from '../../services/ownerHub.ts';
import { OpenJobsTab } from './OpenJobsTab.tsx';
import { api } from '../../services/api.ts';
import { Field, Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, inputCls, fmtDate } from './ui.tsx';

type View = 'pipeline' | 'open' | 'clients' | 'settings';
type Assignable = { userId: string; username: string; role: string };
type Msg = { tone: 'success' | 'error'; text: string } | null;

const VIEWS: [View, string][] = [['pipeline', 'Pipeline'], ['open', 'Open jobs'], ['clients', 'Clients'], ['settings', 'Settings']];
const OPEN_STAGES: LeadStage[] = ['received', 'acknowledged', 'needs_info', 'quote_sent', 'site_visit'];
const CLOSED_STAGES = ['lost', 'closed', 'withdrawn', 'declined'];
const LOST_REASONS = ['Price', 'Timing', 'Went with another firm', 'No response', 'Other'];
const ACTION_LABELS: Partial<Record<LeadStage, string>> = {
  acknowledged: 'Mark contacted', needs_info: 'Ask for information', quote_sent: 'Mark quoted', site_visit: 'Site visit booked',
  won: 'Won', lost: 'Lost', closed: 'Close',
};
/** Older requests may still carry the legacy 'new' status. */
const stageOf = (r: any): LeadStage => (r.status === 'new' ? 'received' : r.status);
const stageLabel = (r: any) => STAGE_LABELS[stageOf(r)] || r.statusLabel || r.status;
const stageTone = (s: string) => (s === 'received' ? 'warn' : CLOSED_STAGES.includes(s) ? 'neutral' : 'good') as 'warn' | 'neutral' | 'good';
const QUOTE_TONE: Record<Quote['status'], 'warn' | 'good' | 'bad' | 'neutral'> = { sent: 'warn', accepted: 'good', declined: 'bad', expired: 'neutral' };
const QUOTE_LABEL: Record<Quote['status'], string> = { sent: 'Sent', accepted: 'Accepted', declined: 'Declined', expired: 'Expired' };
const isOverdue = (r: any) => !!r.followUpAt && Date.parse(r.followUpAt) < Date.now() && OPEN_STAGES.includes(stageOf(r));
const toDateInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Leads: quote-request pipeline, Scout open jobs, client list and quote-request settings. */
export const LeadsTab: React.FC<{ ws: Workspace; view?: View; extraSettings?: React.ReactNode; olderMessages?: React.ReactNode }> = ({ ws, view, extraSettings, olderMessages }) => {
  const [v, setV] = useState<View>(view || 'pipeline');
  useEffect(() => { if (view) setV(view); }, [view]);
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Leads view" className="inline-flex flex-wrap rounded-lg border border-gray-700 bg-gray-900/60 p-0.5">
        {VIEWS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={v === id} onClick={() => setV(id)}
            className={`min-h-[36px] px-3 rounded-md text-sm font-bold outline-none focus-visible:ring-2 focus-visible:ring-brand-accent ${v === id ? 'bg-brand-accent text-black' : 'text-gray-300 hover:text-white'}`}>{label}</button>
        ))}
      </div>
      {v === 'pipeline' && <Pipeline ws={ws} olderMessages={olderMessages} goSettings={() => setV('settings')} />}
      {v === 'open' && <OpenJobsTab firmId={ws.organization.id} openRequests={() => setV('pipeline')} />}
      {v === 'clients' && <ClientsView firmId={ws.organization.id} />}
      {v === 'settings' && <SettingsView ws={ws} extraSettings={extraSettings} />}
    </div>
  );
};

/* ───────────────────────── Pipeline ───────────────────────── */

const Pipeline: React.FC<{ ws: Workspace; olderMessages?: React.ReactNode; goSettings: () => void }> = ({ ws, olderMessages, goSettings }) => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('open');
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState('');
  // How many older pages the owner has loaded, so a reload after an update keeps them on screen.
  const depth = useRef(0);
  const firmId = ws.organization.id;
  useEffect(() => { depth.current = 0; }, [firmId]);
  const load = useCallback(() => {
    setError('');
    (async () => {
      const first = await directoryV2.firmInbox(firmId);
      let rows = first.inquiries || [];
      let more = first.more || null;
      for (let i = 0; i < depth.current && more; i++) {
        const page = await directoryV2.firmInbox(firmId, more);
        rows = appendLeads(rows, page.inquiries || []);
        more = page.more || null;
      }
      setData({ ...first, inquiries: rows, more });
    })().catch((e) => setError(e.message));
  }, [firmId]);
  useEffect(load, [load]);
  const loadOlder = async () => {
    if (!data?.more || olderBusy) return;
    setOlderBusy(true); setOlderError('');
    try {
      const page = await directoryV2.firmInbox(firmId, data.more);
      depth.current++;
      setData((d: any) => ({ ...d, inquiries: appendLeads(d?.inquiries || [], page.inquiries || []), more: page.more || null }));
    } catch (e: any) { setOlderError(e?.message || 'Could not load older requests'); }
    finally { setOlderBusy(false); }
  };

  const inquiries: any[] = data?.inquiries || [];
  const counts = useMemo(() => {
    const c: Record<string, number> = { open: 0, won: 0, closed: 0 };
    for (const r of inquiries) {
      const s = stageOf(r);
      if (OPEN_STAGES.includes(s)) { c.open++; c[s] = (c[s] || 0) + 1; }
      else if (s === 'won') c.won++;
      else c.closed++;
    }
    return c;
  }, [inquiries]);
  const shown = inquiries.filter((r) => {
    const s = stageOf(r);
    return filter === 'open' ? OPEN_STAGES.includes(s) : filter === 'closed' ? !OPEN_STAGES.includes(s) && s !== 'won' : s === filter;
  });

  const older = olderMessages ? (
    <details className="rounded-xl border border-gray-700 p-3">
      <summary className="cursor-pointer text-sm font-bold text-gray-300">Older contact-form messages</summary>
      <div className="mt-3">{olderMessages}</div>
    </details>
  ) : null;
  const quotesOff = ws.access.caps.includes('team') && !(ws.organization as any).quotes?.enabled;
  const offNotice = quotesOff ? <Notice tone="warn">Quote requests are off. <button className="underline font-bold" onClick={goSettings}>Turn them on</button></Notice> : null;

  if (error) return <Notice tone="error">{error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!data) return <LoadingBlock label="Loading requests" />;
  const loadOlderBtn = data.more ? (
    <div className="space-y-2">
      <button type="button" className={btnSecondary} disabled={olderBusy} onClick={loadOlder}>{olderBusy ? 'Loading…' : 'Load older requests'}</button>
      {olderError && <Notice tone="error">{olderError}</Notice>}
    </div>
  ) : null;
  if (!inquiries.length) return <div className="space-y-4">{offNotice}<p className="text-sm text-gray-400">No quote requests yet. Homeowners find you by the coverage you list under Coverage &amp; availability.</p>{loadOlderBtn}{older}</div>;

  const chips: [string, string][] = [['open', 'All open'], ...OPEN_STAGES.map((s) => [s, STAGE_LABELS[s]] as [string, string]), ['won', 'Won'], ['closed', 'Lost/Closed']];
  return (
    <div className="space-y-3">
      {offNotice}
      <div className="flex flex-wrap items-center gap-2">
        {data.unread > 0 && <p className="text-sm text-brand-accent font-bold">{data.unread} unread</p>}
        <button type="button" className={`${btnSecondary} ml-auto`} onClick={() => downloadLeadsCsv(inquiries)}>Export CSV</button>
      </div>
      <div role="group" aria-label="Filter by stage" className="flex flex-wrap gap-1.5">
        {chips.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
            className={`min-h-[32px] px-3 rounded-full text-xs font-bold border outline-none focus-visible:ring-2 focus-visible:ring-brand-accent ${filter === key ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300 hover:text-white'}`}>
            {label} <span className={filter === key ? 'text-black/70' : 'text-gray-400'}>{counts[key] || 0}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-400">Visible to the firm's owner and managers only. Recruiters and Surveyor Scout staff cannot read requests, addresses or documents.</p>
      {!shown.length && <p className="text-sm text-gray-400">Nothing in this stage.</p>}
      <ul className="space-y-2">{shown.map((r) => {
        const isOpen = openId === r.id;
        const s = stageOf(r);
        return (
          <li key={r.id} className="rounded-xl bg-gray-900/60 border border-gray-700">
            <button className="w-full text-left p-3 flex flex-wrap items-center gap-2 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none rounded-xl" aria-expanded={isOpen}
              onClick={() => { setOpenId(isOpen ? null : r.id); if (!isOpen && r.unread) directoryV2.updateInquiry(r.id, { read: true }).then(load).catch(() => {}); }}>
              <span className="flex-1 min-w-0"><span className="block font-bold text-white">{r.unread && <span className="inline-block w-2 h-2 rounded-full bg-brand-accent mr-2" aria-label="Unread" />}{r.projectLabel} · {r.siteArea}</span>
                <span className="block text-xs text-gray-400">{r.officeId ? (data.offices || []).find((o: any) => o.id === r.officeId)?.label || 'Office' : 'Not routed to an office'}{r.routingNote ? ` · ${r.routingNote}` : ''}</span>
                <span className="block text-xs text-gray-400">{r.reference} · {fmtDate(r.createdAt)} · {r.contact?.name}{r.assignedTo ? ` · assigned to @${data.assignable.find((a: Assignable) => a.userId === r.assignedTo)?.username || 'teammate'}` : ' · unassigned'}{r.responseMinutes != null ? ` · Replied in ${minutesLabel(r.responseMinutes)}` : ''}</span></span>
              {r.value != null && <span className="text-xs font-bold text-gray-200 tabular-nums">{money(r.value)}</span>}
              {isOverdue(r) && <StatusChip tone="warn">Follow-up due {fmtDate(r.followUpAt)}</StatusChip>}
              <StatusChip tone={stageTone(s)}>{stageLabel(r)}</StatusChip>
            </button>
            {isOpen && <LeadDetail r={r} data={data} reload={load} firmId={firmId} />}
          </li>
        );
      })}</ul>
      {loadOlderBtn}
      {older}
    </div>
  );
};

/** Appends an older page, skipping rows already on screen. */
const appendLeads = (rows: any[], page: any[]) => {
  const seen = new Set(rows.map((r) => r.id));
  return [...rows, ...page.filter((r) => !seen.has(r.id))];
};

/** One CSV cell: neutralises spreadsheet formulas and quotes commas, quotes and line breaks. */
const csvCell = (v: unknown) => {
  let t = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

function downloadLeadsCsv(rows: any[]) {
  const head = ['Date', 'Reference', 'Status', 'Name', 'Email', 'Phone', 'Street', 'City', 'County', 'State', 'ZIP', 'Project type', 'Timing', 'Value', 'Message'];
  const lines = rows.map((r) => [
    r.createdAt ? new Date(r.createdAt).toISOString().slice(0, 10) : '', r.reference, stageLabel(r),
    r.contact?.name, r.contact?.email, r.contact?.phone,
    r.site?.street, r.site?.city, r.site?.county, r.site?.state, r.site?.zip,
    r.projectLabel || r.projectType, TIMING_LABELS[r.timing] || r.timing, r.value, r.message,
  ].map(csvCell).join(','));
  const csv = '\ufeff' + [head.join(','), ...lines].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = `quote-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LeadDetail: React.FC<{ r: any; data: any; reload: () => void; firmId: string }> = ({ r, data, reload, firmId }) => {
  const s = stageOf(r);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, setPending] = useState<'won' | 'lost' | null>(null);
  const [wonValue, setWonValue] = useState(r.value != null ? String(r.value) : '');
  const [lostReason, setLostReason] = useState('');
  const [building, setBuilding] = useState(false);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: 'success', text: done }); reload(); return true; }
    catch (e: any) { setMsg({ tone: 'error', text: e.message || 'Could not save' }); return false; }
    finally { setBusy(false); }
  };
  const move = async (to: LeadStage, extra: { message?: string; value?: number; lostReason?: string }) => {
    if (await run(() => ownerHub.setStage(r.id, to, extra), `${STAGE_LABELS[to]}: the homeowner was notified.`)) { setReply(''); setPending(null); }
  };
  const next = STAGE_NEXT[s] || [];
  const quotes: Quote[] = r.quotes || [];
  const site = r.site || {};
  const contact = r.contact || {};

  return (
    <div className="px-3 pb-3 space-y-4 text-sm">
      <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1">
        <dt className="text-gray-400">Property</dt><dd className="text-gray-100">{[site.street, site.city, site.county && `${site.county} County`, site.state, site.zip].filter(Boolean).join(', ')}{site.parcel ? ` · parcel ${site.parcel}` : ''}</dd>
        {site.notes && <><dt className="text-gray-400">Site notes</dt><dd className="text-gray-100 break-words">{site.notes}</dd></>}
        <dt className="text-gray-400">Timing</dt><dd className="text-gray-100">{TIMING_LABELS[r.timing] || r.timing}</dd>
        <dt className="text-gray-400">Contact</dt><dd className="text-gray-100">{contact.name} · {contact.email && <a className="underline" href={`mailto:${contact.email}?subject=${encodeURIComponent(`Your survey request ${r.reference}`)}`}>{contact.email}</a>} {contact.phone && <a className="underline ml-1" href={`tel:${contact.phone}`}>{contact.phone}</a>}{contact.preferred ? ` (prefers ${contact.preferred})` : ''}</dd>
        {r.message && <><dt className="text-gray-400">Message</dt><dd className="text-gray-100 whitespace-pre-line break-words">{r.message}</dd></>}
        {r.documents?.length > 0 && <><dt className="text-gray-400">Documents</dt><dd>{r.documents.map((f: any) => <a key={f.url} className="underline mr-2" href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a>)}</dd></>}
        {r.responseMinutes != null && <><dt className="text-gray-400">First reply</dt><dd className="text-gray-100">{minutesLabel(r.responseMinutes)} after the request</dd></>}
        {s === 'lost' && r.lostReason && <><dt className="text-gray-400">Lost because</dt><dd className="text-gray-100">{r.lostReason}</dd></>}
      </dl>

      <label className="block text-xs text-gray-400">Assigned to
        <select className={`${inputCls} mt-1`} value={r.assignedTo || ''} disabled={busy} onChange={(e) => run(() => directoryV2.updateInquiry(r.id, { assignedTo: e.target.value || null }), 'Assignment saved')}>
          <option value="">Unassigned</option>{(data.assignable || []).map((a: Assignable) => <option key={a.userId} value={a.userId}>@{a.username} ({a.role})</option>)}</select></label>

      {next.length > 0 && (
        <div className="space-y-2">
          <Field label="Message to the homeowner (optional)"><textarea className={`${inputCls} min-h-[70px]`} maxLength={3000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Price, date, what you need from them…" /></Field>
          <div className="flex flex-wrap gap-2">
            {next.map((to) => {
              const label = s === 'lost' && to === 'acknowledged' ? 'Reopen' : ACTION_LABELS[to] || STAGE_LABELS[to];
              const needsText = to === 'needs_info' && !reply.trim();
              const cls = to === 'closed' || to === 'lost' ? btnDanger : to === 'won' || to === 'acknowledged' || to === 'quote_sent' ? btnPrimary : btnSecondary;
              return <button key={to} type="button" disabled={busy || needsText} title={needsText ? 'Write what you need first' : ''} aria-pressed={pending === to ? true : undefined} className={cls}
                onClick={() => (to === 'won' || to === 'lost' ? setPending(pending === to ? null : to) : move(to, { message: reply }))}>{label}</button>;
            })}
            {reply && <button type="button" disabled={busy} className={btnSecondary} onClick={() => run(() => directoryV2.updateInquiry(r.id, { message: reply }), 'Message sent').then((ok) => ok && setReply(''))}>Send message only</button>}
            {!building && OPEN_STAGES.includes(s) && <button type="button" className={btnSecondary} onClick={() => setBuilding(true)}>Build a quote</button>}
          </div>
          {pending === 'won' && (
            <form className="flex flex-wrap items-end gap-2 p-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5" onSubmit={(e) => { e.preventDefault(); const n = parseFloat(wonValue); move('won', { message: reply || undefined, value: Number.isFinite(n) && n >= 0 ? n : undefined }); }}>
              <Field label="Job value in dollars (optional)" className="flex-1 min-w-[10rem]"><input className={inputCls} type="number" min="0" step="any" inputMode="decimal" value={wonValue} onChange={(e) => setWonValue(e.target.value)} /></Field>
              <button className={btnPrimary} disabled={busy}>Mark won</button>
              <button type="button" className={btnSecondary} onClick={() => setPending(null)}>Cancel</button>
            </form>
          )}
          {pending === 'lost' && (
            <form className="flex flex-wrap items-end gap-2 p-3 rounded-lg border border-gray-700" onSubmit={(e) => { e.preventDefault(); move('lost', { message: reply || undefined, lostReason: lostReason || undefined }); }}>
              <Field label="Reason (optional)" className="flex-1 min-w-[10rem]"><select className={inputCls} value={lostReason} onChange={(e) => setLostReason(e.target.value)}><option value="">Not given</option>{LOST_REASONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
              <button className={btnDanger} disabled={busy}>Mark lost</button>
              <button type="button" className={btnSecondary} onClick={() => setPending(null)}>Cancel</button>
            </form>
          )}
        </div>
      )}
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}

      {building && <QuoteBuilder inquiryId={r.id} onCancel={() => setBuilding(false)} onSent={() => { setBuilding(false); setMsg({ tone: 'success', text: 'Quote sent to the homeowner.' }); reload(); }} />}
      {quotes.length > 0 && (
        <section aria-label="Quotes">
          <h4 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-1">Quotes</h4>
          <ul className="space-y-1.5">{quotes.map((q) => (
            <li key={q.id} className="p-2.5 rounded-lg bg-gray-800/60 border border-gray-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex-1 font-bold text-white tabular-nums">{money(q.total)}</span>
                <StatusChip tone={QUOTE_TONE[q.status] || 'neutral'}>{QUOTE_LABEL[q.status] || q.status}</StatusChip>
              </div>
              <p className="text-xs text-gray-400">{q.items.map((i) => `${i.label} ${money(i.amount)}`).join(' · ')}</p>
              <p className="text-xs text-gray-400">Sent {fmtDate(q.createdAt)} · valid until {fmtDate(q.validUntil)}{q.respondedAt ? ` · answered ${fmtDate(q.respondedAt)}` : ''}</p>
            </li>
          ))}</ul>
        </section>
      )}

      {s === 'won' && (
        r.reviewRequestedAt
          ? <p className="text-xs text-emerald-300">Review requested {fmtDate(r.reviewRequestedAt)}</p>
          : <button type="button" className={btnSecondary} disabled={busy} onClick={() => run(() => ownerHub.requestReview(r.id), 'Review request sent to the homeowner.')}>Ask for a review</button>
      )}
      {s === 'won' && <InvoiceForm firmId={firmId} inquiryId={r.id} />}

      <PrivatePanel r={r} reload={reload} />

      {r.events?.length > 0 && <ol className="border-l border-gray-700 pl-3 space-y-0.5" aria-label="Status history">{r.events.map((e: any, i: number) => <li key={i} className="text-xs text-gray-400">{fmtDate(e.at)} · {e.kind === 'created' ? `Received${e.message ? ` (${e.message})` : ''}` : e.kind === 'assigned' ? e.message : e.kind === 'requester_message' ? <span className="text-gray-200">Homeowner: “{e.message}”</span> : (STAGE_LABELS[e.to as LeadStage] || e.toLabel)}{e.kind === 'status' && e.message ? `: “${e.message}”` : ''}</li>)}</ol>}
    </div>
  );
};

/** Notes, job value and follow-up date: firm-only fields. */
const PrivatePanel: React.FC<{ r: any; reload: () => void }> = ({ r, reload }) => {
  const [note, setNote] = useState('');
  const [value, setValue] = useState(r.value != null ? String(r.value) : '');
  const [follow, setFollow] = useState(toDateInput(r.followUpAt));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { setFollow(toDateInput(r.followUpAt)); }, [r.followUpAt]);
  const save = async (body: Parameters<typeof ownerHub.updatePipeline>[1]) => {
    setBusy(true); setErr('');
    try { await ownerHub.updatePipeline(r.id, body); reload(); return true; }
    catch (e: any) { setErr(e.message || 'Could not save'); return false; }
    finally { setBusy(false); }
  };
  const setFollowUp = (val: string) => {
    setFollow(val);
    const [y, m, d] = val.split('-').map(Number);
    if (!val) save({ followUpAt: null });
    else if (y >= 2000 && m && d) save({ followUpAt: new Date(y, m - 1, d, 9, 0).toISOString() });
  };
  const notes = r.notes || [];
  return (
    <section className="p-3 rounded-lg border border-dashed border-gray-600 space-y-3" aria-labelledby={`priv-${r.id}`}>
      <h4 id={`priv-${r.id}`} className="text-xs font-bold uppercase tracking-wide text-gray-400">Private to your firm</h4>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Follow up on" className="w-44">
          <input className={inputCls} type="date" value={follow} disabled={busy} onChange={(e) => setFollowUp(e.target.value)} />
        </Field>
        {follow && <button type="button" className={btnSecondary} disabled={busy} onClick={() => setFollowUp('')}>Clear</button>}
        {isOverdue(r) && <StatusChip tone="warn">Overdue</StatusChip>}
        <form className="flex items-end gap-2 ml-auto" onSubmit={(e) => { e.preventDefault(); const n = parseFloat(value); save({ value: value.trim() === '' ? null : Number.isFinite(n) ? n : null }); }}>
          <Field label="Job value ($)" className="w-36"><input className={inputCls} type="number" min="0" step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
          <button className={btnSecondary} disabled={busy}>Save</button>
        </form>
      </div>
      {notes.length > 0 && <ul className="space-y-1" aria-label="Notes">{notes.map((n: any) => (
        <li key={n.id} className="text-sm text-gray-100 whitespace-pre-line break-words"><span className="text-xs text-gray-400">@{n.username} · {fmtDate(n.at)}</span><br />{n.text}</li>
      ))}</ul>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (note.trim() && await save({ note: note.trim() })) setNote(''); }}>
        <Field label="Add a note" className="flex-1 min-w-[12rem]"><textarea className={`${inputCls} min-h-[42px]`} rows={1} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className={btnSecondary} disabled={busy || !note.trim()}>Add note</button>
      </form>
      {err && <Notice tone="error">{err}</Notice>}
    </section>
  );
};

const QuoteBuilder: React.FC<{ inquiryId: string; onSent: () => void; onCancel: () => void }> = ({ inquiryId, onSent, onCancel }) => {
  const [rows, setRows] = useState<{ label: string; amount: string }[]>([{ label: '', amount: '' }]);
  const [note, setNote] = useState('');
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const items: QuoteItem[] = rows.map((x) => ({ label: x.label.trim(), amount: parseFloat(x.amount) }));
  const valid = items.length > 0 && items.every((i) => i.label && Number.isFinite(i.amount) && i.amount >= 0);
  const total = items.reduce((t, i) => t + (Number.isFinite(i.amount) ? i.amount : 0), 0);
  const setRow = (i: number, patch: Partial<{ label: string; amount: string }>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <form className="p-3 rounded-lg border border-brand-accent/40 bg-brand-accent/5 space-y-2" aria-label="Build a quote"
      onSubmit={async (e) => { e.preventDefault(); if (!valid) return; setBusy(true); setErr('');
        try { await ownerHub.sendQuote(inquiryId, { items, note: note.trim() || undefined, validDays: days }); onSent(); }
        catch (x: any) { setErr(x.message || 'Could not send the quote'); } finally { setBusy(false); } }}>
      {rows.map((x, i) => (
        <div key={i} className="flex items-end gap-2">
          <Field label={i === 0 ? 'Item' : ''} className="flex-1"><input className={inputCls} aria-label={`Item ${i + 1}`} maxLength={200} value={x.label} onChange={(e) => setRow(i, { label: e.target.value })} placeholder="Boundary survey" /></Field>
          <Field label={i === 0 ? 'Amount ($)' : ''} className="w-32"><input className={inputCls} aria-label={`Amount for item ${i + 1}`} type="number" min="0" step="any" inputMode="decimal" value={x.amount} onChange={(e) => setRow(i, { amount: e.target.value })} /></Field>
          <button type="button" className={btnDanger} aria-label={`Remove item ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button type="button" className="text-xs font-bold text-brand-accent underline" onClick={() => setRows([...rows, { label: '', amount: '' }])}>Add item</button>
      <Field label="Note (optional)"><textarea className={`${inputCls} min-h-[60px]`} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What's included, scheduling…" /></Field>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Valid for" className="w-36"><select className={inputCls} value={days} onChange={(e) => setDays(Number(e.target.value))}>{[14, 30, 60].map((d) => <option key={d} value={d}>{d} days</option>)}</select></Field>
        <p className="flex-1 text-right text-base font-black text-white tabular-nums" aria-live="polite">Total {money(total)}</p>
      </div>
      <div className="flex gap-2">
        <button className={btnPrimary} disabled={busy || !valid}>{busy ? 'Sending…' : 'Send quote'}</button>
        <button type="button" className={btnSecondary} onClick={onCancel}>Cancel</button>
      </div>
      {err && <Notice tone="error">{err}</Notice>}
    </form>
  );
};

/** "Send invoice" on a won lead: bills the accepted quote, with an optional deposit. */
const InvoiceForm: React.FC<{ firmId: string; inquiryId: string }> = ({ firmId, inquiryId }) => {
  const [open, setOpen] = useState(false);
  const [deposit, setDeposit] = useState(0);
  const [days, setDays] = useState('14');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try {
      const n = parseInt(days, 10);
      const r = await api<{ invoice: { number: string } }>(`/api/org/${encodeURIComponent(firmId)}/invoices`, { body: { inquiryId, depositPercent: deposit, dueDays: Number.isFinite(n) ? n : 14, note: note.trim() } });
      setMsg({ tone: 'success', text: `Invoice ${r.invoice.number} sent` }); setOpen(false); setNote('');
    } catch (x: any) { setMsg({ tone: 'error', text: x.message || 'Could not send the invoice' }); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      {!open ? <button type="button" className={btnSecondary} onClick={() => { setOpen(true); setMsg(null); }}>Send invoice</button> : (
        <form className="p-3 rounded-lg border border-brand-accent/40 bg-brand-accent/5 space-y-2" aria-label="Send invoice" onSubmit={send}>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Deposit" className="w-32"><select className={inputCls} value={deposit} onChange={(e) => setDeposit(Number(e.target.value))}>{[0, 25, 50].map((d) => <option key={d} value={d}>{d ? `${d}%` : 'None'}</option>)}</select></Field>
            <Field label="Due in (days)" className="w-32"><input className={inputCls} type="number" min={0} max={90} value={days} onChange={(e) => setDays(e.target.value)} /></Field>
            <Field label="Note (optional)" className="flex-1 min-w-[12rem]"><input className={inputCls} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={busy}>{busy ? 'Sending…' : 'Send invoice'}</button>
            <button type="button" className={btnSecondary} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </div>
  );
};

/* ───────────────────────── Clients ───────────────────────── */

const ClientsView: React.FC<{ firmId: string }> = ({ firmId }) => {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const load = useCallback(() => { setError(''); ownerHub.clients(firmId).then((r) => setClients(r.clients)).catch((e) => setError(e.message)); }, [firmId]);
  useEffect(load, [load]);
  if (error) return <Notice tone="error">{error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>;
  if (!clients) return <LoadingBlock label="Loading clients" />;
  const needle = q.trim().toLowerCase();
  const shown = needle ? clients.filter((c) => [c.name, c.email, c.phone, c.lastReference].some((x) => (x || '').toLowerCase().includes(needle))) : clients;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} flex-1 min-w-[12rem]`} type="search" aria-label="Search clients" placeholder="Search name, email, phone, reference" value={q} onChange={(e) => setQ(e.target.value)} />
        <a className={btnSecondary} href={ownerHub.clientsCsvUrl(firmId)} download>Export CSV</a>
      </div>
      {!clients.length ? <p className="text-sm text-gray-400">Everyone who sends you a quote request shows up here.</p>
        : !shown.length ? <p className="text-sm text-gray-400">No clients match “{q}”.</p>
        : (
          <div className="overflow-x-auto rounded-xl border border-gray-700">
            <table className="w-full text-sm">
              <thead className="bg-gray-900/80 text-xs text-gray-400 text-left">
                <tr><th className="p-2">Client</th><th className="p-2">Contact</th><th className="p-2 text-right">Requests</th><th className="p-2 text-right">Won</th><th className="p-2 text-right">Won value</th><th className="p-2">Last activity</th><th className="p-2">Last status</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-800">{shown.map((c) => (
                <tr key={c.key} className="text-gray-100">
                  <td className="p-2 font-bold text-white">{c.name || '—'}</td>
                  <td className="p-2 text-xs">{c.email && <a className="underline block" href={`mailto:${c.email}`}>{c.email}</a>}{c.phone && <a className="underline block" href={`tel:${c.phone}`}>{c.phone}</a>}</td>
                  <td className="p-2 text-right tabular-nums">{c.requests}</td>
                  <td className="p-2 text-right tabular-nums">{c.won}</td>
                  <td className="p-2 text-right tabular-nums">{c.wonValue ? money(c.wonValue) : '—'}</td>
                  <td className="p-2 text-xs text-gray-400 whitespace-nowrap">{fmtDate(c.lastAt)}{c.lastReference ? <span className="block font-mono">{c.lastReference}</span> : null}</td>
                  <td className="p-2"><StatusChip tone={stageTone(c.lastStatus)}>{STAGE_LABELS[c.lastStatus] || c.lastStatus}</StatusChip></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
    </div>
  );
};

/* ───────────────────────── Settings ───────────────────────── */

const SettingsView: React.FC<{ ws: Workspace; extraSettings?: React.ReactNode }> = ({ ws, extraSettings }) => {
  const fallback = (): Assignable[] => (ws.team?.members || []).map((m) => ({ userId: m.userId, username: m.username, role: m.role }));
  const [assignable, setAssignable] = useState<Assignable[] | null>(null);
  useEffect(() => {
    let live = true;
    directoryV2.firmInbox(ws.organization.id).then((d) => live && setAssignable(d.assignable)).catch(() => live && setAssignable(fallback()));
    return () => { live = false; };
  }, [ws.organization.id]);
  if (!assignable) return <LoadingBlock label="Loading settings" />;
  return <div className="space-y-4"><QuoteSettings ws={ws} assignable={assignable} />{extraSettings}</div>;
};

// Owners opt in to quote requests and name who receives anything no single office covers.
const QuoteSettings: React.FC<{ ws: Workspace; assignable: Assignable[] }> = ({ ws, assignable }) => {
  const q = (ws.organization as any).quotes || {};
  const [enabled, setEnabled] = useState(!!q.enabled);
  const [owner, setOwner] = useState(q.intakeOwnerId || assignable[0]?.userId || '');
  const [email, setEmail] = useState(q.email || '');
  const [msg, setMsg] = useState<Msg>(null);
  if (!ws.access.caps.includes('team')) return null;
  return (
    <details className="p-3 rounded-xl border border-gray-700" open={!q.enabled}>
      <summary className="cursor-pointer text-sm font-bold text-white">Quote requests: {q.enabled ? 'on' : 'off'}</summary>
      <form className="mt-3 space-y-2" onSubmit={async (e) => { e.preventDefault(); setMsg(null);
        try { await orgService.quoteSettings(ws.organization.id, { enabled, intakeOwnerId: owner, email }); setMsg({ tone: 'success', text: enabled ? 'Quote requests are on.' : 'Quote requests are off. Homeowners see your phone and website instead.' }); }
        catch (x: any) { setMsg({ tone: 'error', text: x.message }); } }}>
        <label className="flex items-center gap-2 text-sm text-gray-200"><input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />Let homeowners send quote requests through Surveyor Scout</label>
        <Field label="Intake owner (gets requests no single office covers)"><select className={inputCls} value={owner} onChange={(e) => setOwner(e.target.value)}>{assignable.map((a) => <option key={a.userId} value={a.userId}>@{a.username} ({a.role})</option>)}</select></Field>
        <Field label="Also email new-request alerts to (optional)" hint="The email has only the reference and a link; details stay in this inbox."><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <p className="text-xs text-gray-400">Requests go to the office whose coverage includes the property, to that office's quote handlers. Give staff the Quote handler role under Team.</p>
        <button className={btnPrimary}>Save</button>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      </form>
    </details>
  );
};
