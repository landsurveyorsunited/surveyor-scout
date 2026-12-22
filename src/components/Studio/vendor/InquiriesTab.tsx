/** Vendor Studio → Inquiries (New → Replied → Quoted → Won / Lost), Insights and Team. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { btnPrimary, btnSecondary, btnDanger, inputCls, Notice, StatusChip, LoadingBlock, fmtDate } from '../../Org/ui.tsx';
import { vendorApi, STAGE_LABEL, type Inquiry, type Product } from './vendorApi.ts';

export const InquiriesTab: React.FC<{ orgId: string; onChange?: () => void }> = ({ orgId, onChange }) => {
  const [rows, setRows] = useState<Inquiry[] | null>(null);
  const [stages, setStages] = useState<string[]>([]);
  const [stage, setStage] = useState('open');
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    try { const r = await vendorApi.inquiries(orgId); setRows(r.inquiries); setStages(r.stages); } catch (e: any) { setErr(e.message); }
  }, [orgId]);
  useEffect(() => { load(); }, [load]);
  const move = async (i: Inquiry, s: string) => {
    try { await vendorApi.setStage(orgId, i.id, s); setRows((rs) => rs && rs.map((r) => (r.id === i.id ? { ...r, stage: s } : r))); onChange?.(); } catch (e: any) { setErr(e.message); }
  };
  if (!rows) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading inquiries" />;
  const shown = rows.filter((r) => (stage === 'open' ? !['won', 'lost'].includes(r.stage) : stage === 'all' || r.stage === stage));
  const count = (s: string) => rows.filter((r) => r.stage === s).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Stage">
        {['open', ...stages, 'all'].map((s) => (
          <button key={s} role="tab" aria-selected={stage === s} onClick={() => setStage(s)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border ${stage === s ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300'}`}>
            {s === 'open' ? 'Open' : s === 'all' ? 'All' : STAGE_LABEL[s]}{STAGE_LABEL[s] ? ` ${count(s)}` : ''}
          </button>
        ))}
      </div>
      {err && <Notice tone="error">{err}</Notice>}
      {!shown.length ? <p className="text-sm text-gray-400 py-6 text-center">{rows.length ? 'Nothing here.' : 'No inquiries yet. Buyers can ask a question or request a quote from any of your product pages.'}</p> : (
        <ul className="space-y-3">{shown.map((i) => <InquiryCard key={i.id} orgId={orgId} i={i} stages={stages} onMove={(s) => move(i, s)} />)}</ul>
      )}
    </div>
  );
};

const InquiryCard: React.FC<{ orgId: string; i: Inquiry; stages: string[]; onMove: (s: string) => void }> = ({ orgId, i, stages, onMove }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg('');
    try { const r = await vendorApi.reply(orgId, i.id, text); setText(''); setMsg('Sent. The conversation continues in your Inbox.'); if (r.stage !== i.stage) onMove(r.stage); }
    catch (x: any) { setMsg(x.message); } finally { setBusy(false); }
  };
  return (
    <li className="rounded-xl border border-gray-700 bg-gray-900/50 p-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip tone={i.kind === 'quote' ? 'warn' : 'neutral'}>{i.kind === 'quote' ? 'Quote request' : 'Question'}</StatusChip>
        <Link to={`/?profile=${encodeURIComponent(i.username)}`} className="font-bold text-white hover:text-brand-accent">@{i.username}</Link>
        {i.asker_state && <span className="text-xs text-gray-400">{i.asker_state}</span>}
        <span className="text-xs text-gray-400 ml-auto">{fmtDate(i.created_at)}</span>
      </div>
      {i.title && <p className="text-xs text-gray-400">About <Link to={`/item/${encodeURIComponent(i.slug)}`} className="text-sky-300 hover:underline">{i.title}</Link></p>}
      <p className="text-sm text-gray-100 whitespace-pre-wrap break-words">{i.message}</p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-gray-400">Stage{' '}
          <select className="h-8 px-2 rounded bg-gray-900 border border-gray-700 text-white text-xs" value={i.stage} onChange={(e) => onMove(e.target.value)}>
            {stages.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
          </select>
        </label>
        <Link to="/inbox" className="text-xs text-brand-accent hover:underline">Open conversation</Link>
      </div>
      <form onSubmit={send} className="flex flex-col sm:flex-row gap-2">
        <textarea rows={2} className={`${inputCls} h-auto flex-1`} value={text} onChange={(e) => setText(e.target.value)} placeholder={i.kind === 'quote' ? 'Your quote: price, lead time, shipping…' : 'Your answer'} aria-label="Reply" />
        <button className={btnPrimary} disabled={busy || !text.trim()}>{busy ? 'Sending…' : 'Reply'}</button>
      </form>
      {msg && <p className="text-xs text-gray-300" role="status">{msg}</p>}
    </li>
  );
};

/** Weekly numbers per product (from the product list) and where inquiries come from. */
export const InsightsTab: React.FC<{ orgId: string }> = ({ orgId }) => {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [inq, setInq] = useState<Inquiry[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    vendorApi.products(orgId).then((r) => setProducts(r.products)).catch((e) => setErr(e.message));
    vendorApi.inquiries(orgId).then((r) => setInq(r.inquiries)).catch(() => {});
  }, [orgId]);
  const byState = useMemo(() => {
    const since = Date.now() - 90 * 864e5, m = new Map<string, number>();
    for (const i of inq) if (i.asker_state && Date.parse(i.created_at) > since) m.set(i.asker_state, (m.get(i.asker_state) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [inq]);
  if (!products) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading insights" />;
  const rows = products.map((p) => ({ p, s: { views: p.stats?.views || 0, clicks: p.stats?.clicks || 0, inquiries: p.stats?.inquiries || 0, saves: p.stats?.saves || 0 } }))
    .filter((r) => r.s.views + r.s.clicks + r.s.inquiries + r.s.saves > 0).sort((a, b) => b.s.views - a.s.views);
  const tot = rows.reduce((t, r) => ({ views: t.views + r.s.views, clicks: t.clicks + r.s.clicks, inquiries: t.inquiries + r.s.inquiries, saves: t.saves + r.s.saves }), { views: 0, clicks: 0, inquiries: 0, saves: 0 });
  const max = Math.max(1, ...byState.map(([, n]) => n));
  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-bold text-white mb-2">Last 7 days, by product</h3>
        {!rows.length ? <p className="text-sm text-gray-400">No views, store clicks, inquiries or saves in the last 7 days.</p> : (
          <div className="overflow-x-auto rounded-xl border border-gray-800">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-400 bg-gray-900/60">
                <th className="px-3 py-2 font-semibold">Product</th>{['Views', 'Store clicks', 'Inquiries', 'Saves'].map((h) => <th key={h} className="px-3 py-2 font-semibold text-right">{h}</th>)}
              </tr></thead>
              <tbody>
                {rows.map(({ p, s }) => (
                  <tr key={p.id} className="border-t border-gray-800">
                    <td className="px-3 py-2"><Link to={`/item/${encodeURIComponent(p.slug)}`} className="text-white hover:text-brand-accent">{p.title}</Link></td>
                    {[s.views, s.clicks, s.inquiries, s.saves].map((n, k) => <td key={k} className="px-3 py-2 text-right tabular-nums">{n}</td>)}
                  </tr>
                ))}
                <tr className="border-t border-gray-700 font-bold"><td className="px-3 py-2">Total</td>{[tot.views, tot.clicks, tot.inquiries, tot.saves].map((n, k) => <td key={k} className="px-3 py-2 text-right tabular-nums">{n}</td>)}</tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section>
        <h3 className="text-sm font-bold text-white mb-2">Where inquiries come from (last 90 days)</h3>
        {!byState.length ? <p className="text-sm text-gray-400">Not enough inquiries yet. States appear when buyers list one on their profile.</p> : (
          <ul className="space-y-1.5 max-w-md">{byState.map(([st, n]) => (
            <li key={st} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-sm">
              <span className="font-bold text-gray-200">{st}</span>
              <span className="h-2.5 rounded-full bg-gray-800 overflow-hidden"><span className="block h-full bg-sky-400" style={{ width: `${(n / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums text-gray-300">{n}</span>
            </li>))}
          </ul>
        )}
      </section>
    </div>
  );
};

export const TeamTab: React.FC<{ orgId: string; canOwn: boolean }> = ({ orgId, canOwn }) => {
  const [data, setData] = useState<Awaited<ReturnType<typeof vendorApi.team>> | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => vendorApi.team(orgId).then(setData).catch((e) => setErr(e.message)), [orgId]);
  useEffect(() => { load(); }, [load]);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('');
    try { await vendorApi.addMember(orgId, name.trim()); setName(''); load(); } catch (x: any) { setErr(x.message); }
  };
  const remove = async (userId: string, username: string) => {
    if (!confirm(`Remove @${username} from the team?`)) return;
    try { await vendorApi.removeMember(orgId, userId); load(); } catch (x: any) { setErr(x.message); }
  };
  if (!data) return err ? <Notice tone="error">{err}</Notice> : <LoadingBlock label="Loading team" />;
  const others = data.members.filter((m) => m.role !== 'owner').length;
  return (
    <div className="space-y-4 max-w-xl">
      <ul className="divide-y divide-gray-800 rounded-xl border border-gray-800">
        {data.members.map((m) => (
          <li key={m.userId} className="p-3 flex items-center gap-3">
            <img src={`https://images.websim.com/avatar/${m.username}`} alt="" className="w-8 h-8 rounded-full bg-gray-700" />
            <span className="flex-1 text-white font-semibold">@{m.username}</span>
            <span className="text-xs text-gray-400 capitalize">{m.role}</span>
            {canOwn && m.role !== 'owner' && <button className={btnDanger} onClick={() => remove(m.userId, m.username)}>Remove</button>}
          </li>
        ))}
      </ul>
      {canOwn && (others < data.limit ? (
        <form onSubmit={add} className="flex gap-2">
          <input className={`${inputCls} flex-1`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Teammate's username" aria-label="Teammate's username" required />
          <button className={btnSecondary}>Add teammate</button>
        </form>
      ) : <p className="text-sm text-gray-400">Your team is full ({data.limit} teammates besides the owner).</p>)}
      <p className="text-xs text-gray-400">Teammates can manage products, deals and inquiries. Only the owner can change the storefront, team and plan.</p>
      {err && <Notice tone="error">{err}</Notice>}
    </div>
  );
};
