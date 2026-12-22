/** Vendor product page: the selling business, "Buy" (to their store), and Ask / Request a quote (to their Vendor Studio inbox). */
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MessageSquare, FileText, Store } from 'lucide-react';
import type { User } from '../../../types.ts';
import type { Listing } from '../../../services/listingService.ts';
import { btnGhost, btnPrimary, inputCls } from '../../Career/Page.tsx';
import { vendorApi } from './vendorApi.ts';

export const VendorContact: React.FC<{ l: Listing; user: User | null; onSignIn: () => void; watch: React.ReactNode }> = ({ l, user, onSignIn, watch }) => {
  const v = l.vendor!;
  const [mode, setMode] = useState<'question' | 'quote' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const open = (m: 'question' | 'quote') => { if (!user) { onSignIn(); return; } setMode(m); setMsg(null); };
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null);
    try { await vendorApi.ask(l.id, mode!, text); setText(''); setMode(null); setMsg({ ok: true, text: `Sent to ${v.name}. Their reply arrives in your Inbox.` }); }
    catch (x: any) { setMsg({ ok: false, text: x.message }); } finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border border-gray-800 bg-brand-secondary p-4 space-y-3">
      <Link to={`/vendors/${encodeURIComponent(v.slug)}`} className="flex items-center gap-3 min-w-0 group">
        <span className="w-11 h-11 rounded-lg bg-white/5 overflow-hidden flex items-center justify-center shrink-0">
          {v.logoUrl ? <img src={v.logoUrl} alt="" className="w-full h-full object-cover" /> : <Store size={20} className="text-gray-400" />}
        </span>
        <span className="min-w-0">
          <span className="block font-bold text-white group-hover:text-brand-accent truncate">{v.name}{v.verified && <span className="ml-1 text-emerald-300" title="Verified vendor">✓</span>}</span>
          <span className="block text-xs text-gray-400">Vendor · see all their products</span>
        </span>
      </Link>
      {l.mine ? (
        <Link to="/studio/vendor?tab=products" className={btnGhost}>Manage in Vendor Studio</Link>
      ) : l.status === 'active' && (
        <div className="flex flex-wrap gap-2">
          {l.hasBuyLink && <a className={btnPrimary} href={`/api/vendors/click/${encodeURIComponent(l.id)}`} target="_blank" rel="noopener sponsored"><ExternalLink size={15} /> Buy from {v.name}</a>}
          {l.quoteOnly || l.productKind === 'service'
            ? <button type="button" className={l.hasBuyLink ? btnGhost : btnPrimary} onClick={() => open('quote')}><FileText size={15} /> Request a quote</button>
            : <button type="button" className={btnGhost} onClick={() => open('quote')}><FileText size={15} /> Request a quote</button>}
          <button type="button" className={btnGhost} onClick={() => open('question')}><MessageSquare size={15} /> Ask the vendor</button>
          {watch}
        </div>
      )}
      {mode && (
        <form onSubmit={send} className="space-y-2">
          <textarea rows={3} required minLength={2} className={`${inputCls} h-auto`} value={text} onChange={(e) => setText(e.target.value)} autoFocus
            aria-label={mode === 'quote' ? 'Quote request' : 'Question'}
            placeholder={mode === 'quote' ? 'How many, where it ships, when you need it…' : 'Your question about this product'} />
          <div className="flex gap-2">
            <button className={btnPrimary} disabled={busy}>{busy ? 'Sending…' : mode === 'quote' ? 'Send quote request' : 'Send question'}</button>
            <button type="button" className={btnGhost} onClick={() => setMode(null)}>Cancel</button>
          </div>
        </form>
      )}
      {msg && <p className={`text-xs ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`} role="status">{msg.text}</p>}
    </section>
  );
};
