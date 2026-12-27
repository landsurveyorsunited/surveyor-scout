import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api.ts';
import { Notice, StatusChip, LoadingBlock, btnPrimary, btnSecondary, btnDanger, fmtDate } from './ui.tsx';

type Payouts = { connected: boolean; ready: boolean; feePct: number };
type Invoice = {
  id: string; number: string; inquiryId: string; reference: string; items: any[]; total: number; deposit: number; paid: number; due: number;
  dueAt: string | null; status: 'sent' | 'partial' | 'paid' | 'void'; note: string | null; createdAt: string;
};
type Msg = { tone: 'success' | 'error'; text: string } | null;

const usd = (n: number) => (Number(n) || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const INV_TONE: Record<Invoice['status'], 'warn' | 'good' | 'neutral'> = { sent: 'warn', partial: 'warn', paid: 'good', void: 'neutral' };
const INV_LABEL: Record<Invoice['status'], string> = { sent: 'Sent', partial: 'Part paid', paid: 'Paid', void: 'Void' };
const card = 'p-4 rounded-xl border border-gray-700 bg-gray-900/40 space-y-3';

/** Card payments (Stripe Connect), invoices, and the member's calendar feed. */
export const PaymentsTab: React.FC<{ firmId: string }> = ({ firmId }) => (
  <div className="space-y-5">
    <CardPayments firmId={firmId} />
    <Invoices firmId={firmId} />
    <CalendarCard />
  </div>
);

const CardPayments: React.FC<{ firmId: string }> = ({ firmId }) => {
  const [p, setP] = useState<Payouts | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    api<Payouts>(`/api/org/${encodeURIComponent(firmId)}/payouts`).then(setP).catch((e) => setError(e.message));
  }, [firmId]);
  const start = async () => {
    setBusy(true); setMsg('');
    try { const r = await api<{ url: string }>(`/api/org/${encodeURIComponent(firmId)}/payouts`, { method: 'POST', body: {} }); window.location.href = r.url; }
    catch (e: any) { setMsg(e.message); setBusy(false); }
  };
  return (
    <section className={card} aria-labelledby="pay-cards">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="pay-cards" className="text-sm font-bold text-white flex-1">Card payments</h3>
        {p && <StatusChip tone={p.ready ? 'good' : p.connected ? 'warn' : 'neutral'}>{p.ready ? 'Ready' : p.connected ? 'Finish setup in Stripe' : 'Not connected'}</StatusChip>}
      </div>
      <p className="text-sm text-gray-300">Clients pay your own Stripe account; you pay Stripe's fees.{p && p.feePct > 0 ? ` Surveyor Scout keeps ${p.feePct}%.` : ''}</p>
      {error ? <Notice tone="error">{error}</Notice>
        : !p ? <p className="text-sm text-gray-400" role="status">Loading…</p>
        : !p.ready && <button type="button" className={btnPrimary} disabled={busy} onClick={start}>{busy ? 'Opening Stripe…' : p.connected ? 'Finish Stripe setup' : 'Connect Stripe'}</button>}
      {msg && <Notice tone="error">{msg}</Notice>}
    </section>
  );
};

const Invoices: React.FC<{ firmId: string }> = ({ firmId }) => {
  const [list, setList] = useState<Invoice[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const load = useCallback(() => {
    setError('');
    api<{ invoices: Invoice[] }>(`/api/org/${encodeURIComponent(firmId)}/invoices`).then((r) => setList(r.invoices)).catch((e) => setError(e.message));
  }, [firmId]);
  useEffect(load, [load]);
  const act = async (v: Invoice, body: Record<string, unknown>, done: string) => {
    setBusy(v.id); setMsg(null);
    try {
      const r = await api<{ invoice: Invoice }>(`/api/invoices/${encodeURIComponent(v.id)}`, { body });
      setList((l) => l && l.map((x) => (x.id === v.id ? { ...x, ...r.invoice, reference: r.invoice.reference || x.reference } : x)));
      setMsg({ tone: 'success', text: done });
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(null); }
  };
  const markPaid = (v: Invoice) => {
    const s = window.prompt(`Amount received for ${v.number} ($)`, String(v.due));
    if (s === null) return;
    const n = parseFloat(s.replace(/[$,\s]/g, ''));
    if (!Number.isFinite(n) || n <= 0) { setMsg({ tone: 'error', text: 'Enter an amount in dollars.' }); return; }
    act(v, { action: 'mark_paid', amount: n }, `${v.number}: ${usd(n)} recorded.`);
  };
  const voidIt = (v: Invoice) => { if (window.confirm(`Void ${v.number}? The client can no longer pay it.`)) act(v, { action: 'void' }, `${v.number} voided.`); };
  return (
    <section className={card} aria-labelledby="pay-inv">
      <h3 id="pay-inv" className="text-sm font-bold text-white">Invoices</h3>
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
      {error ? <Notice tone="error">{error} <button className="underline font-bold" onClick={load}>Retry</button></Notice>
        : !list ? <LoadingBlock label="Loading invoices" />
        : !list.length ? <p className="text-sm text-gray-400">No invoices yet. Send one from a won lead under Leads.</p>
        : (
          <div className="overflow-x-auto rounded-lg border border-gray-700">
            <table className="w-full text-sm">
              <thead className="bg-gray-900/80 text-xs text-gray-400 text-left">
                <tr><th className="p-2">Invoice</th><th className="p-2">Status</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Due</th><th className="p-2">Due date</th><th className="p-2"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody className="divide-y divide-gray-800">{list.map((v) => {
                const open = v.status === 'sent' || v.status === 'partial';
                return (
                  <tr key={v.id} className="text-gray-100">
                    <td className="p-2"><span className="block font-bold text-white font-mono text-xs">{v.number}</span><span className="block text-xs text-gray-400">{v.reference}</span></td>
                    <td className="p-2"><StatusChip tone={INV_TONE[v.status] || 'neutral'}>{INV_LABEL[v.status] || v.status}</StatusChip></td>
                    <td className="p-2 text-right tabular-nums">{usd(v.total)}</td>
                    <td className="p-2 text-right tabular-nums">{usd(v.paid)}</td>
                    <td className="p-2 text-right tabular-nums">{open ? usd(v.due) : '—'}</td>
                    <td className="p-2 text-xs text-gray-400 whitespace-nowrap">{fmtDate(v.dueAt)}</td>
                    <td className="p-2">{open && <div className="flex gap-1.5 justify-end">
                      <button type="button" className={btnSecondary} disabled={busy === v.id} onClick={() => markPaid(v)}>Mark paid</button>
                      {!v.paid && <button type="button" className={btnDanger} disabled={busy === v.id} onClick={() => voidIt(v)}>Void</button>}
                    </div>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
    </section>
  );
};

const CalendarCard: React.FC = () => {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const get = async (reset = false) => {
    if (reset && !window.confirm('Reset the link? Calendars subscribed to the old link stop updating.')) return;
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ url: string }>('/api/me/calendar', reset ? { method: 'POST', body: {} } : {});
      setUrl(r.url);
      if (reset) setMsg({ tone: 'success', text: 'New link ready. Subscribe again with it.' });
    } catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMsg({ tone: 'success', text: 'Link copied.' }); }
    catch { setMsg({ tone: 'error', text: 'Could not copy. Select the link and copy it.' }); }
  };
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https:\/\//, 'webcal://'))}`;
  return (
    <section className={card} aria-labelledby="pay-cal">
      <h3 id="pay-cal" className="text-sm font-bold text-white">Calendar</h3>
      <p className="text-sm text-gray-300">Subscribe to follow-ups, interviews and invoice due dates</p>
      {!url ? <button type="button" className={btnSecondary} disabled={busy} onClick={() => get()}>{busy ? 'Loading…' : 'Get calendar link'}</button> : <>
        <div className="flex flex-wrap gap-2">
          <input readOnly value={url} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-[12rem] min-h-[40px] bg-gray-900 border border-gray-700 rounded-lg px-3 text-xs text-gray-200 font-mono" />
          <button type="button" className={btnSecondary} onClick={copy}>Copy</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <a className={btnPrimary} href={google} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
          <button type="button" className={btnDanger} disabled={busy} onClick={() => get(true)}>Reset link</button>
        </div>
      </>}
      {msg && <div aria-live="polite"><Notice tone={msg.tone}>{msg.text}</Notice></div>}
    </section>
  );
};
