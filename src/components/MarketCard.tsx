import React from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { watchlist, useWatchlist } from '../services/watchlist.ts';

export interface MarketItem {
  id: string; slug: string; title: string; link: string; image: string; price: string; condition: string;
  shipping: string; listingType: string; excerpt: string; feed: string; category?: string; published?: string;
  /** Member listings: 'Member', 'Followers', 'draft', 'sold'…; vendor products: 'Vendor' or 'Sponsored'. */
  badge?: string;
  /** Vendor products: the business name, a running deal, and "Request a quote" items with no price. */
  vendorName?: string; deal?: string; quoteOnly?: boolean; sponsored?: boolean;
}

/** "1450.00 USD" → "$1,450". */
export const money = (p: string) => {
  const m = p.match(/^([\d.,]+)\s*([A-Z]{3})$/);
  if (!m) return p;
  const n = Number(m[1].replace(/,/g, ''));
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: m[2], maximumFractionDigits: n >= 100 ? 0 : 2 }).format(n); } catch { return p; }
};

/** "Add to watchlist" toggle. `compact` is the icon-only version that sits on a card photo. */
export const WatchButton: React.FC<{ item: MarketItem; compact?: boolean; className?: string }> = ({ item, compact, className = '' }) => {
  const list = useWatchlist();
  const on = list.some((i) => i.slug === item.slug);
  const label = on ? 'On your watchlist' : 'Add to watchlist';
  const Icon = on ? EyeOff : Eye;
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? 'Remove from' : 'Add to'} watchlist: ${item.title}`} title={on ? 'Remove from watchlist' : 'Add to watchlist'}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); watchlist.toggle(item); }}
      className={compact
        ? `h-7 px-2 rounded-full flex items-center gap-1 text-xs font-bold shadow backdrop-blur transition-colors ${on ? 'bg-[#d4af37] text-black' : 'bg-black/70 text-[#e8c766] hover:bg-black/90'} ${className}`
        : `inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold border transition-colors ${on ? 'bg-[#d4af37] text-black border-[#d4af37]' : 'border-[#d4af37]/60 text-[#e8c766] hover:bg-[#d4af37]/10'} ${className}`}>
      <Icon className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      {compact ? (on ? 'Watching' : 'Watch') : label}
    </button>
  );
};

export const MarketCard: React.FC<{ item: MarketItem; noWatch?: boolean }> = ({ item, noWatch }) => (
  <div className="relative h-full">
    <MarketCardLink item={item} />
    {!noWatch && <WatchButton item={item} compact className="absolute top-2 right-2 z-20" />}
  </div>
);

const MarketCardLink: React.FC<{ item: MarketItem }> = ({ item: it }) => (
  <Link to={`/item/${encodeURIComponent(it.slug)}`} className="group flex flex-col h-full rounded-xl overflow-hidden bg-brand-secondary border border-gray-800 hover:border-brand-accent transition-colors">
    <div className="relative aspect-square bg-white/5 flex items-center justify-center overflow-hidden">
      {it.badge && (
        <span className={`absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full text-xs font-black uppercase tracking-wide shadow ${
          it.badge === 'Member' || it.badge === 'Followers' ? 'bg-brand-accent text-black' : it.badge === 'Vendor' ? 'bg-sky-400 text-black' : it.badge === 'Sponsored' ? 'bg-white text-black' : 'bg-gray-900/90 text-gray-200 border border-gray-600'}`}>{it.badge}</span>
      )}
      {it.deal && <span className="absolute bottom-2 left-2 right-2 z-10 px-2 py-0.5 rounded-md text-xs font-black bg-emerald-500 text-black truncate shadow">{it.deal}</span>}
      {it.image
        ? <img src={it.image} alt="" loading="lazy" className="w-full h-full object-contain bg-white group-hover:scale-[1.03] transition-transform" />
        : <span className="text-3xl font-black text-gray-600">{it.feed.slice(0, 1)}</span>}
    </div>
    <div className="p-3 flex flex-col gap-1 flex-1">
      <h3 className="text-sm text-white font-semibold leading-snug line-clamp-2">{it.title}</h3>
      {it.vendorName && <p className="text-xs font-bold text-sky-300 truncate">{it.vendorName}</p>}
      {it.excerpt && <p className="text-xs text-gray-400 line-clamp-2">{it.excerpt}</p>}
      {!it.price && it.quoteOnly && <span className="mt-auto pt-1 text-sm font-bold text-brand-accent">Request a quote</span>}
      {it.price && (
        <div className="mt-auto pt-1 flex items-baseline justify-between gap-2">
          <span className="text-base font-black text-brand-accent tabular-nums">{money(it.price)}</span>
          <span className="text-xs text-gray-400 truncate">{[it.condition, it.shipping === 'Free' ? 'Free ship' : ''].filter(Boolean).join(' · ')}</span>
        </div>
      )}
    </div>
  </Link>
);

export const MarketGridSkeleton: React.FC<{ count?: number }> = ({ count = 8 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" aria-busy="true">
    {Array.from({ length: count }, (_, i) => <div key={i} className="aspect-[3/4] rounded-xl bg-gray-800/60 animate-pulse" />)}
  </div>
);
