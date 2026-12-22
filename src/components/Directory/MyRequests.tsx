import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { User } from '../../types.ts';
import { directoryV2, TIMING_LABELS, type ScoutRequest } from '../../services/directoryV2.ts';
import { ownerHub, money, type Quote } from '../../services/ownerHub.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, fmtDate } from '../Org/ui.tsx';

const DELIVERY: Record<string, { tone: 'good' | 'warn' | 'bad'; text: string }> = {
  delivered: { tone: 'good', text: 'Delivered to the firm' },
  pending: { tone: 'warn', text: 'Delivering…' },
  retrying: { tone: 'warn', text: 'Retrying delivery' },
  failed: { tone: 'bad', text: "We couldn't notify the firm yet. Our team has been alerted; you can also call them." },
};

/** A homeowner's quote requests: reference, delivery, the firm's status and messages. */
export const MyRequests: React.FC<{ user: User | null; authLoading: boolean; onSignIn: () => void }> = ({ user, authLoading, onSignIn }) => {
  const [list, setList] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [scout, setScout] = useState<ScoutRequest[]>([]);
  const load = useCallback(() => {
    setError('');
    directoryV2.myInquiries().then((r) => setList(r.inquiries)).catch((e) => setError(e.message));
    directoryV2.myScoutRequests().then((r) => setScout(r.requests)).catch(() => { /* shown with the main list's error */ });
  }, []);
  useEffect(() => { if (user) load(); }, [user?.id, load]);
  if (!user) {
    if (authLoading) return <div className="m-auto p-8 w-full max-w-3xl"><LoadingBlock /></div>;
    return <div className="m-auto p-8 text-center max-w-sm"><h1 className="text-xl font-bold text-white mb-2">My requests</h1><p className="text-sm text-gray-300 mb-4">Sign in to see the quote requests you've sent.</p><button className={btnPrimary} onClick={onSignIn}>Sign in</button></div>;
  }
  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto px-4 py-6 pb-28">
        <div className="flex items-center gap-2"><h1 className="flex-1 text-2xl font-black text-white">My requests</h1><button className="text-sm underline text-gray-300" onClick={load}>Refresh</button></div>
        {scout.length > 0 && (
          <section className="mt-4" aria-labelledby="findme-h">
            <h2 id="findme-h" className="text-sm font-bold text-gray-300 mb-2">Find-me requests</h2>
            <ul className="space-y-3">{scout.map((r) => <ScoutCard key={r.id} r={r} onChange={load} />)}</ul>
          </section>
        )}
        {error ? <div className="mt-4"><Notice tone="error">Could not load your requests: {error} <button className="underline font-bold" onClick={load}>Retry</button></Notice></div>
          : !list ? <div className="mt-4"><LoadingBlock /></div>
          : !list.length && scout.length ? null
          : !list.length ? <div className="mt-4 p-5 rounded-xl border border-dashed border-gray-600"><p className="text-white font-bold">No requests yet</p><p className="text-sm text-gray-400 mt-1">Find a surveyor for your property and request a quote.</p><Link to="/find" className={`${btnPrimary} mt-3`}>Where is the property?</Link></div>
          : <ul className="mt-4 space-y-3">{list.map((r) => <RequestCard key={r.id} r={r} onChange={load} />)}</ul>}
      </div>
    </div>
  );
};

const RequestCard: React.FC<{ r: any; onChange: () => void }> = ({ r, onChange }) => {
  const [busy, setBusy] = useState(false);
  const d = DELIVERY[r.deliveryStatus] || DELIVERY.pending;
  const open = !['declined', 'closed', 'withdrawn', 'won', 'lost'].includes(r.status);
  return (
    <li className="p-4 rounded-xl bg-gray-900/60 border border-gray-700">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-0 font-bold text-white">{r.firmSlug ? <Link className="hover:underline" to={`/?company=${encodeURIComponent(r.firmSlug)}`}>{r.firmName}</Link> : r.firmName}</p>
        <StatusChip tone={['quote_sent', 'acknowledged', 'site_visit', 'won'].includes(r.status) ? 'good' : ['closed', 'withdrawn', 'lost', 'declined'].includes(r.status) ? 'neutral' : 'warn'}>{r.statusLabel || (r.status === 'won' ? 'Hired' : r.status === 'lost' ? 'Closed' : r.status)}</StatusChip>
      </div>
      <p className="text-xs text-gray-400 mt-1">Reference <span className="font-mono text-gray-200">{r.reference}</span> · sent {fmtDate(r.createdAt)} · {r.projectLabel} · {TIMING_LABELS[r.timing] || r.timing}</p>
      <p className="text-xs text-gray-400">Property: {[r.site?.street, r.site?.city, r.site?.state, r.site?.zip].filter(Boolean).join(', ')}</p>
      <p className={`text-xs mt-1 ${d.tone === 'bad' ? 'text-red-300' : d.tone === 'good' ? 'text-emerald-300' : 'text-amber-200'}`} role={d.tone === 'bad' ? 'alert' : undefined}>{d.text}</p>
      {r.events?.filter((e: any) => e.message || e.kind === 'status').length > 0 && (
        <ol className="mt-2 border-l border-gray-700 pl-3 space-y-1">
          {r.events.filter((e: any) => ['status', 'created', 'requester_message'].includes(e.kind)).map((e: any, i: number) => (
            <li key={i} className="text-xs text-gray-300"><span className="text-gray-400">{fmtDate(e.at)}</span> · {e.kind === 'created' ? 'Received by Surveyor Scout' : e.kind === 'requester_message' ? 'You wrote' : e.toLabel}{e.message && e.kind !== 'created' && <span className="block text-sm text-gray-100 whitespace-pre-line">“{e.message}”</span>}</li>
          ))}
        </ol>
      )}
      {r.documents?.length > 0 && <p className="text-xs text-gray-400 mt-2">Your documents: {r.documents.map((f: any) => <a key={f.url} className="underline mr-2" href={f.url} target="_blank" rel="noopener noreferrer">{f.name}</a>)}</p>}
      {r.quotes?.length > 0 && <ul className="mt-3 space-y-2" aria-label="Quotes">{r.quotes.map((q: Quote) => <QuoteCard key={q.id} q={q} onChange={onChange} />)}</ul>}
      {r.status === 'needs_info' && <ReplyBox id={r.id} onSent={onChange} />}
      {open && <button className={`${btnDanger} mt-3`} disabled={busy} onClick={async () => { if (!confirm('Withdraw this request?')) return; setBusy(true); try { await directoryV2.withdraw(r.id); onChange(); } finally { setBusy(false); } }}>Withdraw</button>}
    </li>
  );
};

const QUOTE_STATUS: Record<Quote['status'], { tone: 'good' | 'warn' | 'bad' | 'neutral'; label: string }> = {
  sent: { tone: 'warn', label: 'Awaiting your answer' }, accepted: { tone: 'good', label: 'Accepted' }, declined: { tone: 'neutral', label: 'Declined' }, expired: { tone: 'neutral', label: 'Expired' },
};
/** A priced quote from the firm; the homeowner can accept (hires the firm) or decline it. */
const QuoteCard: React.FC<{ q: Quote; onChange: () => void }> = ({ q, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const st = QUOTE_STATUS[q.status] || { tone: 'neutral', label: q.status };
  const respond = async (accept: boolean) => {
    if (!accept && !confirm('Decline this quote?')) return;
    setBusy(true); setErr('');
    try { await ownerHub.respondToQuote(q.id, accept); onChange(); } catch (e: any) { setErr(e.message || 'Could not send your answer'); } finally { setBusy(false); }
  };
  return (
    <li className="p-3 rounded-lg border border-brand-accent/30 bg-brand-accent/5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm font-bold text-white">Quote · <span className="tabular-nums">{money(q.total)}</span></p>
        <StatusChip tone={st.tone}>{st.label}</StatusChip>
      </div>
      <ul className="mt-1 text-sm text-gray-200">{q.items.map((i, k) => <li key={k} className="flex gap-2"><span className="flex-1">{i.label}</span><span className="tabular-nums">{money(i.amount)}</span></li>)}</ul>
      {q.note && <p className="mt-1 text-sm text-gray-300 whitespace-pre-line break-words">{q.note}</p>}
      <p className="mt-1 text-xs text-gray-400">Sent {fmtDate(q.createdAt)} · valid until {fmtDate(q.validUntil)}</p>
      {q.status === 'sent' && <div className="mt-2 flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy} onClick={() => respond(true)}>Accept quote</button>
        <button className={btnSecondary} disabled={busy} onClick={() => respond(false)}>Decline</button>
      </div>}
      {err && <div className="mt-2"><Notice tone="error">{err}</Notice></div>}
    </li>
  );
};

const ReplyBox: React.FC<{ id: string; onSent: () => void }> = ({ id, onSent }) => {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  return (
    <form className="mt-3 space-y-2" onSubmit={async (e) => { e.preventDefault(); setErr(''); try { await directoryV2.replyToFirm(id, text); setText(''); onSent(); } catch (x: any) { setErr(x.message); } }}>
      <label className="block text-xs font-semibold text-amber-200">The firm needs more information<textarea className="mt-1 w-full min-h-[70px] bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm" required maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button className={btnPrimary}>Send reply</button>
      {err && <Notice tone="error">{err}</Notice>}
    </form>
  );
};

/** A request sent to several nearby firms: who it reached, and which firm claimed it first. */
const ScoutCard: React.FC<{ r: ScoutRequest; onChange: () => void }> = ({ r, onChange }) => {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const hoursLeft = Math.max(0, Math.round((Date.parse(r.expiresAt) - Date.now()) / 36e5));
  return (
    <li className="p-4 rounded-xl bg-gray-900/60 border border-brand-accent/30">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 min-w-0 font-bold text-white">{r.projectLabel} · {r.siteArea}</p>
        <StatusChip tone={r.status === 'claimed' ? 'good' : r.status === 'open' ? 'warn' : 'neutral'}>{r.statusLabel}</StatusChip>
      </div>
      <p className="text-xs text-gray-400 mt-1">Reference <span className="font-mono text-gray-200">{r.reference}</span> · sent {fmtDate(r.createdAt)} · {TIMING_LABELS[r.timing] || r.timing}</p>
      {r.status === 'claimed' && r.claimed ? (
        <p className="text-sm text-emerald-300 mt-2"><b>{r.claimed.firmSlug ? <Link className="underline" to={`/?company=${encodeURIComponent(r.claimed.firmSlug)}`}>{r.claimed.firmName}</Link> : r.claimed.firmName}</b> claimed it first on {fmtDate(r.claimed.at)} and has your contact details. Follow it in their request below.</p>
      ) : r.status === 'open' ? (
        <p className="text-sm text-amber-200 mt-2">Sent to {r.firmsAlerted} nearby firm{r.firmsAlerted === 1 ? '' : 's'}{r.firmsPassed ? ` (${r.firmsPassed} passed)` : ''}. Open for about {hoursLeft} more hour{hoursLeft === 1 ? '' : 's'}.</p>
      ) : r.status === 'expired' ? (
        <p className="text-sm text-gray-400 mt-2">No firm claimed it in time. <Link className="underline text-brand-accent" to="/find">Contact a firm directly</Link></p>
      ) : null}
      {r.status === 'open' && <button className={`${btnDanger} mt-3`} disabled={busy} onClick={async () => { if (!confirm('Withdraw this request from every firm?')) return; setBusy(true); setErr(''); try { await directoryV2.withdrawScout(r.id); onChange(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } }}>Withdraw</button>}
      {err && <div className="mt-2"><Notice tone="error">{err}</Notice></div>}
    </li>
  );
};
