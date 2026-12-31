import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, ListChecks, Search, LocateFixed, Users, ChevronsLeft, ChevronsRight, LayoutGrid, Store, HandHeart } from 'lucide-react';
import { exchangeLink } from './Exchange/exchange.ts';
import type { User } from '../types.ts';
import { api } from '../services/api.ts';
import { MarketCard, MarketGridSkeleton, type MarketItem } from './MarketCard.tsx';
import { ListingForm } from './Listings/ListingForm.tsx';
import { listingService, listingAsMarketItem, listingDistance, LISTING_CATEGORIES, type Listing } from '../services/listingService.ts';
import { btnPrimary, btnGhost, inputCls } from './Career/Page.tsx';
import { useWatchlist, watchlist } from '../services/watchlist.ts';
import { FeedActions } from './Market/FeedActions.tsx';
import { FeedReader } from './Market/FeedReader.tsx';
import { MASTER_FEED, MEMBER_FEED, categoryFeed, useReader } from '../services/readerService.ts';

interface MarketResponse { categories: { name: string; feeds: number; slug?: string }[]; category: string; items: MarketItem[] }
const MEMBER = 'Member listings';
const RADII = [25, 50, 100, 250, 500];

const Grid: React.FC<{ items: MarketItem[] }> = ({ items }) => (
  <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
    {items.map((it) => <li key={it.id}><MarketCard item={it} /></li>)}
  </ul>
);
const sideItem = (on: boolean) => `w-full text-left px-3 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center justify-between gap-2 ${
  on ? 'bg-brand-accent text-black' : 'text-gray-300 hover:text-white hover:bg-gray-800'}`;
const chip = (on: boolean) => `shrink-0 px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${
  on ? 'bg-brand-accent text-black border-brand-accent' : 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-500'}`;

export const Marketplace: React.FC<{ user?: User | null; onSignIn?: () => void }> = ({ user = null, onSignIn = () => {} }) => {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const sell = params.get('sell') === '1';
  const editId = params.get('edit') || '';
  const mine = params.get('mine') === '1';
  const watching = params.get('watchlist') === '1';
  const watchTab = params.get('tab') === 'feeds' ? 'feeds' : 'items';
  const watched = useWatchlist();
  const readerHome = useReader(user?.id);
  const feedUnread = readerHome?.feeds.reduce((n, f) => n + f.unread, 0) || 0;

  const [categories, setCategories] = useState<MarketResponse['categories']>([]);
  const [category, setCategory] = useState(() => params.get('category') || '');
  const [items, setItems] = useState<MarketItem[] | null>(null);
  const [members, setMembers] = useState<Listing[] | null>(null);
  const [followed, setFollowed] = useState<Listing[]>([]);
  const [error, setError] = useState('');
  // Member-listing filters
  const [q, setQ] = useState('');
  const [following, setFollowing] = useState(false);
  const [vendorsOnly, setVendorsOnly] = useState(() => params.get('vendors') === '1');
  const [delivery, setDelivery] = useState<'any' | 'pickup' | 'ships'>('any');
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [radius, setRadius] = useState(100);
  const [locating, setLocating] = useState(false);

  const isMember = category === MEMBER;
  const catSlug = categories.find((c) => c.name === category)?.slug;
  const catFeed = isMember ? MEMBER_FEED : catSlug ? categoryFeed(catSlug) : null;
  // Lets browsers and feed readers discover the current category's feed (the master feed is in index.html).
  useEffect(() => {
    if (!catFeed) return;
    const l = document.createElement('link');
    l.rel = 'alternate'; l.type = 'application/rss+xml'; l.title = `Surveyor Scout · ${category}`; l.href = catFeed.path;
    document.head.appendChild(l);
    return () => l.remove();
  }, [catFeed?.path]); // eslint-disable-line react-hooks/exhaustive-deps

  // Desktop category sidebar remembers whether it was collapsed.
  const [sideOpen, setSideOpen] = useState<boolean>(() => {
    try { return localStorage.getItem('scoutMarketSidebar') !== 'collapsed'; } catch { return true; }
  });
  useEffect(() => {
    try { localStorage.setItem('scoutMarketSidebar', sideOpen ? 'open' : 'collapsed'); } catch { /* ignore */ }
  }, [sideOpen]);

  // eBay / feed items for the chosen category (also gives the category list).
  useEffect(() => {
    if (sell || editId || mine || watching) return;
    let live = true;
    setError('');
    if (isMember && categories.length) { setItems([]); return; }
    setItems(null);
    api<MarketResponse>(`/api/market${category && !isMember ? `?category=${encodeURIComponent(category)}` : ''}`)
      .then((r) => { if (!live) return; setCategories(r.categories); setItems(isMember ? [] : r.items); if (!category) setCategory(r.category); })
      .catch((e) => live && setError(e.message || 'Could not load listings.'));
    return () => { live = false; };
  }, [category, sell, editId, mine, watching]); // eslint-disable-line react-hooks/exhaustive-deps

  // Member listings: all of them on the Member tab, the matching category elsewhere, or my own.
  useEffect(() => {
    if (sell || editId) return;
    if (!mine && !category) return;
    let live = true;
    setMembers(null);
    const t = setTimeout(() => {
      const p: Record<string, string> = mine ? { mine: '1' }
        : isMember ? { q: q.trim(), following: following ? '1' : '' }
        : LISTING_CATEGORIES.includes(category) ? { category } : {};
      if (!mine && !isMember && !p.category) { setMembers([]); return; }
      listingService.list(p).then((l) => live && setMembers(l)).catch(() => live && setMembers([]));
    }, isMember ? 250 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [category, q, following, mine, sell, editId, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // "From people you follow" strip on the Member tab.
  useEffect(() => {
    if (!user || !isMember || following || sell || editId || mine) { setFollowed([]); return; }
    listingService.list({ following: '1' }).then((l) => setFollowed(l.slice(0, 8))).catch(() => setFollowed([]));
  }, [user?.id, isMember, following, sell, editId, mine]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vendor products count as near when any of the vendor's store or service locations is in range.
  // Sponsored vendor products come first, then (with Near me on) the closest.
  const shownMembers = useMemo(() => {
    const dist = new Map<string, number | null>();
    if (near) for (const l of members || []) dist.set(l.id, listingDistance(l, near));
    return (members || []).filter((l) =>
      (delivery === 'any' || (delivery === 'pickup' ? l.pickup : l.ships)) &&
      (!vendorsOnly || !isMember || !!l.vendor) &&
      (!near || !isMember || (dist.get(l.id) != null && dist.get(l.id)! <= radius)))
      .map((l, i) => ({ l, i }))
      .sort((a, b) => (Number(!!b.l.sponsored) - Number(!!a.l.sponsored)) || (near && isMember ? (dist.get(a.l.id) ?? 1e9) - (dist.get(b.l.id) ?? 1e9) : 0) || a.i - b.i)
      .map((x) => x.l);
  }, [members, delivery, near, radius, isMember, vendorsOnly]);
  const hasVendors = shownMembers.some((l) => l.vendor);

  const pick = (name: string) => {
    setCategory(name);
    setParams((p) => { p.set('category', name); return p; }, { replace: true });
  };
  const go = (key: 'sell' | 'mine' | 'edit' | null, value = '1') => {
    if (key && !user) { onSignIn(); return; }
    setParams((p) => { p.delete('sell'); p.delete('mine'); p.delete('edit'); if (key) p.set(key, value); return p; });
  };
  const locate = () => {
    if (near) { setNear(null); return; }
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition((pos) => { setNear({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
      () => setLocating(false), { timeout: 10000 });
  };

  if ((sell || editId) && user) {
    return <ListingForm key={editId || 'new'} user={user} editId={editId || undefined}
      onDone={(l) => (l ? navigate(`/item/${encodeURIComponent(l.slug)}`) : go(null))} />;
  }

  if (watching) {
    const wTab = (on: boolean) => `px-3 py-1.5 rounded-lg text-sm font-bold transition-colors ${on ? 'bg-[#d4af37] text-black' : 'text-[#e8c766] hover:bg-[#d4af37]/10'}`;
    return (
      <div className="w-full h-full overflow-y-auto pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 py-5 md:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-black text-white">Watchlist</h1>
              <div className="flex gap-1 rounded-xl border border-[#d4af37]/40 p-1" role="tablist" aria-label="Watchlist">
                <Link to="/marketplace?watchlist=1" role="tab" aria-selected={watchTab === 'items'} className={wTab(watchTab === 'items')}>Items{watched.length ? <span className="ml-1 opacity-70">{watched.length}</span> : null}</Link>
                <Link to="/marketplace?watchlist=1&tab=feeds" role="tab" aria-selected={watchTab === 'feeds'} className={wTab(watchTab === 'feeds')}>Feeds{feedUnread ? <span className="ml-1 opacity-70">{feedUnread}</span> : null}</Link>
              </div>
            </div>
            <div className="flex gap-2">
              {watchTab === 'items' && watched.length > 0 && <button type="button" className={btnGhost} onClick={() => { if (confirm('Remove everything from your watchlist?')) watched.forEach((i) => watchlist.toggle(i)); }}>Clear</button>}
              <Link to="/marketplace" className={btnGhost}>Marketplace</Link>
            </div>
          </div>
          {watchTab === 'feeds' ? <FeedReader user={user} onSignIn={onSignIn} /> : (
            <>
              {watched.length ? <Grid items={watched} /> : (
                <div className="py-16 text-center">
                  <p className="text-gray-300 mb-4">Nothing on your watchlist yet. Tap <b className="text-[#e8c766]">Watch</b> on any item to keep an eye on it.</p>
                  <Link to="/marketplace" className={btnPrimary}>Browse the marketplace</Link>
                </div>
              )}
              <p className="text-xs text-gray-400 mt-6">{user ? 'Your watchlist is saved to your account.' : 'Your watchlist is saved in this browser. Sign in to keep it on every device.'}</p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (mine && user) {
    return (
      <div className="w-full h-full overflow-y-auto pb-24 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 py-5 md:py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <h1 className="text-2xl font-black text-white">My listings</h1>
            <div className="flex gap-2">
              <button type="button" className={btnGhost} onClick={() => go(null)}>Marketplace</button>
              <button type="button" className={btnPrimary} onClick={() => go('sell')}><Plus size={16} /> Sell an item</button>
            </div>
          </div>
          {!members ? <MarketGridSkeleton count={4} /> : members.length ? (
            <>
              {(['active', 'draft', 'expired', 'sold', 'removed'] as const).map((st) => {
                const group = members.filter((l) => l.status === st);
                if (!group.length) return null;
                const label = { active: 'For sale', draft: 'Drafts', expired: 'Ended — relist to sell again', sold: 'Sold', removed: 'Removed by a moderator' }[st];
                return (
                  <section key={st} className="mb-8">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-gray-400 mb-3">{label} <span className="text-gray-600">{group.length}</span></h2>
                    <Grid items={group.map(listingAsMarketItem)} />
                  </section>
                );
              })}
            </>
          ) : (
            <div className="py-16 text-center">
              <p className="text-gray-300 mb-4">You have not listed anything yet.</p>
              <button type="button" className={btnPrimary} onClick={() => go('sell')}><Plus size={16} /> Sell your first item</button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const memberCards = shownMembers.map(listingAsMarketItem);

  const allCats = [{ name: MEMBER, feeds: 0 }, ...categories];

  return (
    <div className="w-full h-full flex overflow-hidden">
      {sideOpen ? (
        <aside aria-label="Categories" className="hidden md:flex w-[248px] h-full flex-col border-r border-gray-800 bg-brand-secondary flex-shrink-0">
          <div className="flex items-center justify-between px-4 h-14 border-b border-gray-800 flex-shrink-0">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">Categories</h2>
            <button type="button" onClick={() => setSideOpen(false)} aria-label="Collapse categories" aria-expanded title="Collapse categories"
              className="w-8 h-8 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 flex items-center justify-center transition-colors">
              <ChevronsLeft className="w-4 h-4" />
            </button>
          </div>
          <Link to={exchangeLink()} className="mx-2 mt-2 px-3 py-2 rounded-lg text-sm font-bold flex items-center gap-2 border border-teal-400/40 bg-teal-950/40 text-teal-100 hover:bg-teal-900/60">
            <HandHeart size={16} aria-hidden="true" /> Equipment Donations
          </Link>
          <nav className="flex-1 overflow-y-auto p-2 space-y-0.5" role="tablist" aria-orientation="vertical">
            {allCats.map((c) => (
              <button key={c.name} role="tab" aria-selected={c.name === category} onClick={() => pick(c.name)} className={sideItem(c.name === category)}>
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </nav>
        </aside>
      ) : (
        <aside aria-label="Categories (collapsed)" className="hidden md:flex w-12 h-full flex-col items-center gap-3 py-3 border-r border-gray-800 bg-brand-secondary flex-shrink-0">
          <button type="button" onClick={() => setSideOpen(true)} aria-label="Expand categories" aria-expanded={false} title="Expand categories"
            className="w-9 h-9 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800 flex items-center justify-center transition-colors">
            <ChevronsRight className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setSideOpen(true)} aria-hidden="true" tabIndex={-1} className="flex flex-col items-center gap-2 text-gray-400 hover:text-white">
            <LayoutGrid className="w-4 h-4" />
            <span className="text-xs font-bold tracking-wider uppercase [writing-mode:vertical-rl] rotate-180">Categories</span>
          </button>
        </aside>
      )}
    <div className="flex-1 min-w-0 h-full overflow-y-auto pb-24 md:pb-8">
      <div className="max-w-6xl mx-auto px-4 py-5 md:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black text-white">Marketplace</h1>
              <FeedActions feed={MASTER_FEED} label="the whole marketplace" user={user} onSignIn={onSignIn} />
            </div>
            {category && (
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <p className="text-sm text-gray-400 truncate">{category}</p>
                {catFeed && <FeedActions feed={catFeed} label={category} user={user} onSignIn={onSignIn} />}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            {user && <button type="button" className={btnGhost} onClick={() => go('mine')}><ListChecks size={16} /> My listings</button>}
            <button type="button" className={btnPrimary} onClick={() => go('sell')}><Plus size={16} /> Sell an item</button>
          </div>
        </div>
        {/* Phones keep the horizontal chip row; md+ uses the sidebar. */}
        <div className="md:hidden flex gap-2 overflow-x-auto pb-3 mb-4 -mx-4 px-4 scrollbar-none">
          <Link to={exchangeLink()} className="shrink-0 px-3 py-1.5 rounded-full text-sm font-bold border border-teal-400/50 bg-teal-950/50 text-teal-100 inline-flex items-center gap-1"><HandHeart size={14} aria-hidden="true" />Equipment Donations</Link>
          <div className="flex gap-2" role="tablist" aria-label="Categories">
          {allCats.map((c) => (
            <button key={c.name} role="tab" aria-selected={c.name === category} onClick={() => pick(c.name)} className={chip(c.name === category)}>{c.name}</button>
          ))}
          </div>
        </div>

        {error && <p className="text-sm text-red-400" role="alert">{error}</p>}

        {isMember ? (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <label className="relative flex-1 min-w-[12rem]">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input className={`${inputCls} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search member listings" aria-label="Search member listings" />
              </label>
              {user && <button type="button" aria-pressed={following} onClick={() => setFollowing((v) => !v)} className={chip(following)}><Users size={14} className="inline -mt-0.5 mr-1" />Following</button>}
              <button type="button" aria-pressed={vendorsOnly} onClick={() => setVendorsOnly((v) => !v)} className={chip(vendorsOnly)}><Store size={14} className="inline -mt-0.5 mr-1" />Vendors</button>
              <button type="button" aria-pressed={!!near} onClick={locate} disabled={locating} className={chip(!!near)}>
                <LocateFixed size={14} className="inline -mt-0.5 mr-1" />{locating ? 'Locating…' : 'Near me'}
              </button>
              {near && (
                <select className={`${inputCls} w-auto`} value={radius} onChange={(e) => setRadius(Number(e.target.value))} aria-label="Distance">
                  {RADII.map((r) => <option key={r} value={r}>Within {r} mi</option>)}
                </select>
              )}
              <select className={`${inputCls} w-auto`} value={delivery} onChange={(e) => setDelivery(e.target.value as any)} aria-label="Delivery">
                <option value="any">Pickup or shipping</option>
                <option value="pickup">Local pickup</option>
                <option value="ships">Ships</option>
              </select>
            </div>

            {followed.length > 0 && (
              <section className="mb-8">
                <h2 className="text-lg font-black text-white mb-3">From people you follow</h2>
                <Grid items={followed.map(listingAsMarketItem)} />
              </section>
            )}

            {!members ? <MarketGridSkeleton /> : memberCards.length ? <Grid items={memberCards} /> : (
              <div className="py-12 text-center">
                <p className="text-gray-300 mb-4">{members.length ? (vendorsOnly && !members.some((l) => l.vendor) ? 'No vendor products here yet.' : 'No listings match these filters.') : following ? 'People you follow have nothing for sale right now.' : 'No member listings yet.'}</p>
                <button type="button" className={btnPrimary} onClick={() => go('sell')}><Plus size={16} /> Sell an item</button>
              </div>
            )}
          </>
        ) : (
          <>
            {memberCards.length > 0 && (
              <section className="mb-8">
                <div className="flex items-baseline justify-between mb-3">
                  <h2 className="text-lg font-black text-white">{hasVendors ? 'From members and vendors' : 'From members'}</h2>
                  <Link to="/marketplace?category=Member+listings" onClick={() => pick(MEMBER)} className="text-sm font-semibold text-brand-accent hover:underline">All member listings</Link>
                </div>
                <Grid items={memberCards} />
              </section>
            )}
            {!items && !error && <MarketGridSkeleton />}
            {items && !items.length && !memberCards.length && <p className="text-sm text-gray-400">Nothing listed in this category right now.</p>}
            {items && items.length > 0 && (
              <>
                {memberCards.length > 0 && <h2 className="text-lg font-black text-white mb-3">On eBay and around the web</h2>}
                <Grid items={items} />
              </>
            )}
            <p className="text-xs text-gray-400 mt-6">Some links are affiliate links; we may earn a commission on purchases.</p>
          </>
        )}
      </div>
    </div>
    </div>
  );
};
