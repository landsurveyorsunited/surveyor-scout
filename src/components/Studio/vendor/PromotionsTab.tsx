/** Vendor Studio → Promotions: time-limited deals, sponsored products (Featured plan) and event booths. */
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { btnPrimary, btnSecondary, inputCls, Notice, LoadingBlock, fmtDate } from '../../Org/ui.tsx';
import { eventService } from '../../../services/eventService.ts';
import { studioApi, type StudioOverview } from '../studioApi.ts';
import { vendorApi, type Product } from './vendorApi.ts';

const today = () => new Date().toISOString().slice(0, 10);

export const PromotionsTab: React.FC<{ ov: StudioOverview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const orgId = ov.org.id;
  const [products, setProducts] = useState<Product[] | null>(null);
  const [slots, setSlots] = useState(0);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try { const r = await vendorApi.products(orgId); setProducts(r.products.filter((p) => p.status === 'active')); setSlots(r.limits.sponsoredSlots); } catch (e: any) { setErr(e.message); }
  }, [orgId]);
  useEffect(() => { load(); }, [load]);
  const save = async (p: Product, body: Record<string, unknown>) => {
    setErr('');
    try { const r = await vendorApi.update(orgId, p.id, body); setProducts((ps) => ps && ps.map((x) => (x.id === p.id ? r.product : x))); } catch (e: any) { setErr(e.message); }
  };
  if (!products) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading promotions" />;
  const used = products.filter((p) => p.sponsored).length;
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-white">Deals</h3>
        <p className="text-xs text-gray-400">A deal shows as a green badge on the product in the Marketplace until its end date.</p>
        {err && <Notice tone="error">{err}</Notice>}
        {!products.length ? <p className="text-sm text-gray-400">No live products yet.</p> : (
          <ul className="divide-y divide-gray-800 rounded-xl border border-gray-800">
            {products.map((p) => <DealRow key={p.id} p={p} canSponsor={slots > 0} sponsorFull={used >= slots} onSave={(b) => save(p, b)} />)}
          </ul>
        )}
        <p className="text-xs text-gray-400">
          {slots > 0 ? `Sponsored: ${used} of ${slots}. Sponsored products are pinned to the top of their Marketplace category with a "Sponsored" label.`
            : 'Sponsored products (pinned to the top of their category) come with the Featured plan.'}
        </p>
      </section>
      <Booths ov={ov} reload={reload} />
    </div>
  );
};

const DealRow: React.FC<{ p: Product; canSponsor: boolean; sponsorFull: boolean; onSave: (b: Record<string, unknown>) => Promise<void> }> = ({ p, canSponsor, sponsorFull, onSave }) => {
  const [label, setLabel] = useState(p.deal?.label || '');
  const [end, setEnd] = useState(p.deal?.endsAt?.slice(0, 10) || '');
  const [busy, setBusy] = useState(false);
  const run = async (b: Record<string, unknown>) => { setBusy(true); await onSave(b); setBusy(false); };
  const changed = label !== (p.deal?.label || '') || end !== (p.deal?.endsAt?.slice(0, 10) || '');
  return (
    <li className="p-3 flex flex-wrap items-center gap-2">
      <Link to={`/item/${encodeURIComponent(p.slug)}`} className="flex-1 min-w-[10rem] text-sm font-semibold text-white hover:text-brand-accent truncate">{p.title}</Link>
      <input className={`${inputCls} w-48`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. 10% off this month" aria-label={`Deal for ${p.title}`} maxLength={60} />
      <input type="date" className={`${inputCls} w-40`} value={end} min={today()} onChange={(e) => setEnd(e.target.value)} aria-label="Deal ends" />
      <button className={btnSecondary} disabled={busy || !changed} onClick={() => run({ deal: label.trim() ? { label: label.trim(), endsAt: end } : null })}>{label.trim() ? 'Save deal' : 'Clear'}</button>
      {p.deal?.endsAt && <span className="text-xs text-emerald-300">Ends {fmtDate(p.deal.endsAt)}</span>}
      {canSponsor && (
        <label className="flex items-center gap-1.5 text-xs text-gray-300">
          <input type="checkbox" checked={!!p.sponsored} disabled={busy || (!p.sponsored && sponsorFull)} onChange={(e) => run({ sponsored: e.target.checked })} /> Sponsored
        </label>
      )}
    </li>
  );
};

/** Events this vendor exhibits at; each shows "Visit … at booth N" on the event's details. */
const Booths: React.FC<{ ov: StudioOverview; reload: () => Promise<void> }> = ({ ov, reload }) => {
  const canOwn = ov.org.role === 'owner' || ov.org.role === 'admin';
  const [list, setList] = useState(ov.org.booths);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const events = eventService.getEvents().filter((e: any) => !e.date || Date.parse(e.endDate || e.date) > Date.now() - 864e5);
  const title = (id: string) => (eventService.getEvents().find((e) => e.id === id) as any)?.title || id;
  const save = async () => {
    setBusy(true); setMsg(null);
    try { await studioApi.saveProfile(ov.org.id, { booths: list }); await reload(); setMsg({ tone: 'success', text: 'Saved.' }); }
    catch (e: any) { setMsg({ tone: 'error', text: e.message }); } finally { setBusy(false); }
  };
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-white">Event booths</h3>
      <p className="text-xs text-gray-400">Attending an event in the Events list? Add it and visitors see "Visit {ov.org.name} at booth …" on that event.</p>
      {list.map((b, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <select className={`${inputCls} flex-1 min-w-[14rem]`} value={b.eventId} disabled={!canOwn} onChange={(e) => setList((l) => l.map((x, k) => (k === i ? { ...x, eventId: e.target.value } : x)))} aria-label="Event">
            <option value="">Choose an event…</option>
            {!events.some((e) => e.id === b.eventId) && b.eventId && <option value={b.eventId}>{title(b.eventId)}</option>}
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
          <input className={`${inputCls} w-28`} value={b.booth} disabled={!canOwn} placeholder="Booth" maxLength={40} aria-label="Booth number"
            onChange={(e) => setList((l) => l.map((x, k) => (k === i ? { ...x, booth: e.target.value } : x)))} />
          <input className={`${inputCls} flex-1 min-w-[10rem]`} value={b.note} disabled={!canOwn} placeholder="Note (optional): live demos all day" maxLength={200} aria-label="Note"
            onChange={(e) => setList((l) => l.map((x, k) => (k === i ? { ...x, note: e.target.value } : x)))} />
          {canOwn && <button className={btnSecondary} onClick={() => setList((l) => l.filter((_, k) => k !== i))} aria-label="Remove booth">Remove</button>}
        </div>
      ))}
      {canOwn && <div className="flex gap-2">
        {list.length < 20 && <button className={btnSecondary} onClick={() => setList((l) => [...l, { eventId: '', booth: '', note: '' }])}>Add an event</button>}
        <button className={btnPrimary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save booths'}</button>
      </div>}
      {!canOwn && !list.length && <p className="text-sm text-gray-400">No booths yet. The owner can add them.</p>}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </section>
  );
};
