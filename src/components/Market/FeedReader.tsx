import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Rss, Download, Upload, X, ExternalLink, CheckCheck, Plus, RefreshCw } from 'lucide-react';
import type { User } from '../../types.ts';
import { reader, useReader, type ReaderItem } from '../../services/readerService.ts';
import { WatchButton, money, type MarketItem } from '../MarketCard.tsx';
import { inputCls } from '../Career/Page.tsx';
import { useToast } from '../Toast.tsx';

const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (!isFinite(s)) return '';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
const asMarketItem = (it: ReaderItem): MarketItem => ({
  id: it.guid, slug: it.slug || it.guid, title: it.title, link: '', image: it.image || '', price: it.price || '', condition: it.condition || '',
  shipping: it.shipping || '', listingType: it.listingType || '', excerpt: it.excerpt || '', feed: it.source || it.feedTitle, category: it.category,
});
const goldBtn = 'h-8 px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-bold border border-[#d4af37]/50 text-[#e8c766] hover:bg-[#d4af37]/10 disabled:opacity-50';

const ItemRow: React.FC<{ it: ReaderItem; showFeed: boolean }> = ({ it, showFeed }) => {
  const facts = [it.price ? money(it.price) : '', it.condition, it.shipping === 'Free' ? 'Free shipping' : it.shipping].filter(Boolean).join(' · ');
  const body = (
    <>
      <div className="shrink-0 w-16 h-16 rounded-lg overflow-hidden bg-white/5 flex items-center justify-center">
        {it.image ? <img src={it.image} alt="" loading="lazy" className={`w-full h-full ${it.own ? 'object-contain bg-white' : 'object-cover'}`} /> : <Rss className="w-5 h-5 text-gray-600" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-snug line-clamp-2 ${it.isNew ? 'text-white font-bold' : 'text-gray-200 font-semibold'}`}>
          {it.isNew && <span className="inline-block w-2 h-2 rounded-full bg-[#d4af37] mr-1.5 align-middle" aria-label="New" />}
          {it.title}
          {!it.own && <ExternalLink className="inline w-3 h-3 ml-1 text-gray-400 align-baseline" />}
        </p>
        <p className="text-xs text-gray-400 truncate mt-0.5">{[showFeed ? it.feedTitle.replace(/^Surveyor Scout · /, '') : '', ago(it.date)].filter(Boolean).join(' · ')}</p>
        {facts ? <p className="text-xs font-bold text-[#e8c766] mt-0.5">{facts}</p> : it.excerpt ? <p className="text-xs text-gray-400 line-clamp-1 mt-0.5">{it.excerpt}</p> : null}
      </div>
    </>
  );
  return (
    <li className="flex items-start gap-3 py-3 border-b border-gray-800/80">
      {it.own
        ? <Link to={it.link} className="flex items-start gap-3 min-w-0 flex-1 group">{body}</Link>
        : <a href={it.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 min-w-0 flex-1">{body}</a>}
      {it.own && it.slug && <WatchButton item={asMarketItem(it)} compact className="shrink-0 mt-1" />}
    </li>
  );
};

/** The member's feed reader: followed marketplace and outside feeds in one stream. */
export const FeedReader: React.FC<{ user: User | null; onSignIn: () => void }> = ({ user, onSignIn }) => {
  const home = useReader(user?.id);
  const { showToast } = useToast();
  const [sel, setSel] = useState('all');
  const [items, setItems] = useState<ReaderItem[] | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    if (!user) return;
    setItems(null);
    reader.items(sel).then(setItems).catch((e) => { setItems([]); showToast(e.message, 'error'); });
  }, [user, sel, showToast]);
  const followCount = home?.feeds.length ?? 0;
  useEffect(load, [load, followCount]);
  useEffect(() => { if (home && sel !== 'all' && !home.feeds.some((f) => f.id === sel)) setSel('all'); }, [home, sel]);

  if (!user) {
    return (
      <div className="py-16 text-center">
        <Rss className="w-8 h-8 text-[#e8c766] mx-auto mb-3" />
        <p className="text-gray-300 mb-4">Sign in to follow marketplace categories and any RSS feed in one reader.</p>
        <button type="button" onClick={onSignIn} className="h-10 px-5 rounded-lg font-bold text-sm btn-gold-shimmer text-black">Sign in</button>
        <p className="text-xs text-gray-400 mt-6">Or add the <a href="/api/feeds/marketplace.opml" download className="text-[#e8c766] hover:underline">marketplace OPML</a> to your own reader.</p>
      </div>
    );
  }

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  const addUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    run(async () => { const r = await reader.follow({ url: url.trim() }); setUrl(''); setSel(r.feedId); showToast(r.already ? 'You already follow that feed.' : 'Feed added.', 'success'); });
  };
  const importFile = (file: File | undefined) => {
    if (!file) return;
    run(async () => {
      const r = await reader.importOpml(await file.text());
      showToast([`${r.added} feed${r.added === 1 ? '' : 's'} added`, r.already && `${r.already} already followed`, r.invalid && `${r.invalid} skipped (not a public feed address)`,
        r.overLimit && `${r.overLimit} over the ${home?.max ?? 50}-feed limit`].filter(Boolean).join(' · '), r.added ? 'success' : 'info');
    });
    if (fileRef.current) fileRef.current.value = '';
  };

  const feeds = home?.feeds || [];
  const totalUnread = feeds.reduce((n, f) => n + f.unread, 0);
  const current = feeds.find((f) => f.id === sel);
  const notFollowed = (home?.catalog || []).filter((c) => !feeds.some((f) => f.id === c.id));
  const feedBtn = (on: boolean) => `w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left text-sm transition-colors ${on ? 'bg-[#d4af37]/15 text-[#f5e3a1]' : 'text-gray-300 hover:bg-gray-800 hover:text-white'}`;

  return (
    <div className="grid md:grid-cols-[15rem_1fr] gap-6">
      <aside className="space-y-4 min-w-0">
        <select className={`${inputCls} md:hidden`} value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Feed">
          <option value="all">All feeds{totalUnread ? ` (${totalUnread})` : ''}</option>
          {feeds.map((f) => <option key={f.id} value={f.id}>{f.title.replace(/^Surveyor Scout · /, '')}{f.unread ? ` (${f.unread})` : ''}</option>)}
        </select>
        <nav className="hidden md:block space-y-0.5" aria-label="Followed feeds">
          <button type="button" className={feedBtn(sel === 'all')} onClick={() => setSel('all')}>
            <span className="flex-1 font-bold">All feeds</span>{totalUnread > 0 && <span className="text-xs text-[#e8c766] tabular-nums">{totalUnread}</span>}
          </button>
          {feeds.map((f) => (
            <div key={f.id} className="group relative">
              <button type="button" className={feedBtn(sel === f.id)} onClick={() => setSel(f.id)} title={f.lastError ? `Last check failed: ${f.lastError}` : f.url}>
                {f.own ? <Rss className="w-3.5 h-3.5 shrink-0 text-[#e8c766]" /> : <span className={`w-1.5 h-1.5 rounded-full shrink-0 ml-1 mr-0.5 ${f.lastError ? 'bg-red-400' : 'bg-gray-500'}`} />}
                <span className="flex-1 truncate">{f.title.replace(/^Surveyor Scout · /, '')}</span>
                {f.unread > 0 && <span className="text-xs text-[#e8c766] tabular-nums group-hover:opacity-0">{f.unread}</span>}
              </button>
              <button type="button" onClick={() => run(() => reader.unfollow(f.id))} aria-label={`Unfollow ${f.title}`} title="Unfollow"
                className="absolute right-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded hidden group-hover:flex group-focus-within:flex items-center justify-center text-gray-400 hover:text-white hover:bg-gray-700">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {home && !feeds.length && <p className="text-xs text-gray-400 px-2.5 py-2">No feeds yet.</p>}
        </nav>

        {notFollowed.length > 0 && (
          <select className={inputCls} value="" disabled={busy} aria-label="Follow a marketplace feed"
            onChange={(e) => { const id = e.target.value; if (id) run(async () => { await reader.follow({ feed: id }); setSel(id); }); }}>
            <option value="">+ Follow a marketplace feed…</option>
            {notFollowed.map((c) => <option key={c.id} value={c.id}>{c.title.replace(/^Surveyor Scout · /, '')}</option>)}
          </select>
        )}
        <form onSubmit={addUrl} className="flex gap-1.5">
          <input type="url" className={`${inputCls} min-w-0`} placeholder="Paste an RSS or Atom URL" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Feed address" />
          <button disabled={busy || !url.trim()} className="shrink-0 w-9 rounded-lg bg-[#d4af37] text-black flex items-center justify-center disabled:opacity-40" aria-label="Follow this feed"><Plus className="w-4 h-4" /></button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={goldBtn} disabled={busy} onClick={() => run(reader.exportOpml)}><Download className="w-3.5 h-3.5" /> Export OPML</button>
          <button type="button" className={goldBtn} disabled={busy} onClick={() => fileRef.current?.click()}><Upload className="w-3.5 h-3.5" /> Import OPML</button>
          <input ref={fileRef} type="file" accept=".opml,.xml,text/xml,text/x-opml,application/xml" className="hidden" onChange={(e) => importFile(e.target.files?.[0])} />
        </div>
        <p className="text-xs text-gray-400">
          Up to {home?.max ?? 50} feeds. <a href="/api/feeds/marketplace.opml" download className="text-[#e8c766] hover:underline">All marketplace feeds (OPML)</a>
        </p>
      </aside>

      <section className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <h2 className="text-lg font-black text-white truncate flex-1 min-w-0">{current ? current.title.replace(/^Surveyor Scout · /, '') : 'All feeds'}</h2>
          {current && <a href={current.url} target="_blank" rel="noopener" className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#e8c766] hover:bg-[#d4af37]/10" title="Feed address" aria-label="Open feed address"><Rss className="w-4 h-4" /></a>}
          <button type="button" className={goldBtn} onClick={load} disabled={!items} aria-label="Refresh"><RefreshCw className="w-3.5 h-3.5" /></button>
          <button type="button" className={goldBtn} disabled={busy || !(current ? current.unread : totalUnread)}
            onClick={() => run(async () => { await reader.markRead(current?.id); setItems((l) => l && l.map((i) => ({ ...i, isNew: false }))); })}>
            <CheckCheck className="w-3.5 h-3.5" /> Mark {current ? 'feed' : 'all'} read
          </button>
        </div>
        {current?.lastError && <p className="text-xs text-red-300 mb-2">Last check failed: {current.lastError}. Showing the last items we could read.</p>}
        {!items ? (
          <ul aria-busy="true">{Array.from({ length: 6 }, (_, i) => <li key={i} className="h-[88px] my-1 rounded-lg bg-gray-800/40 animate-pulse" />)}</ul>
        ) : items.length ? (
          <ul>{items.map((it) => <ItemRow key={`${it.feedId}:${it.guid}`} it={it} showFeed={!current} />)}</ul>
        ) : (
          <p className="py-12 text-center text-sm text-gray-400">{feeds.length ? 'Nothing in this feed yet.' : 'Follow a marketplace category or paste a feed address to start reading.'}</p>
        )}
      </section>
    </div>
  );
};
