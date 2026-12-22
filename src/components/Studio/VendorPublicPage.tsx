/** /vendors/:slug: a vendor's public storefront. */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, Mail, MapPin, Phone, Store } from 'lucide-react';
import type { User } from '../../types.ts';
import { listingAsMarketItem, type Listing } from '../../services/listingService.ts';
import { eventService } from '../../services/eventService.ts';
import { MarketCard } from '../MarketCard.tsx';
import { Seo } from '../Seo.tsx';
import { vendorApi } from './vendor/vendorApi.ts';

export const VendorPublicPage: React.FC<{ slug: string; user: User | null; onSignIn: () => void }> = ({ slug, user }) => {
  const [data, setData] = useState<{ vendor: any; products: Listing[] } | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { setData(null); setErr(''); vendorApi.storefront(slug).then(setData).catch((e) => setErr(e.message || 'Vendor not found')); }, [slug, user?.id]);
  const wrap = (body: React.ReactNode) => <div className="w-full h-full overflow-y-auto pb-24 md:pb-10"><div className="max-w-6xl mx-auto px-4 py-6">{body}</div></div>;
  if (err) return wrap(<div className="py-16 text-center"><p className="text-gray-300 mb-3" role="alert">{err}</p><Link to="/marketplace" className="text-brand-accent font-semibold hover:underline">Browse the marketplace</Link></div>);
  if (!data) return wrap(<div className="h-40 rounded-2xl bg-gray-800/60 animate-pulse" aria-busy="true" />);
  const v = data.vendor;
  const events = eventService.getEvents();
  const booths = (v.booths || []).map((b: any) => ({ ...b, event: events.find((e) => e.id === b.eventId) })).filter((b: any) => b.event && Date.parse(b.event.endDate || b.event.date) > Date.now() - 864e5);
  const sorted = [...data.products].sort((a, b) => Number(!!b.sponsored) - Number(!!a.sponsored));
  return wrap(<>
    <Seo title={v.name} description={v.about?.slice(0, 160) || `${v.name} on the Surveyor Scout marketplace.`} image={v.logoUrl || undefined} />
    <header className="flex flex-wrap items-start gap-4">
      <div className="w-20 h-20 rounded-2xl bg-white/5 border border-gray-800 overflow-hidden flex items-center justify-center shrink-0">
        {v.logoUrl ? <img src={v.logoUrl} alt="" className="w-full h-full object-cover" /> : <Store className="w-8 h-8 text-gray-400" />}
      </div>
      <div className="flex-1 min-w-[14rem]">
        <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-300">{v.vendorType || 'Vendor'}</p>
        <h1 className="text-2xl md:text-3xl font-black text-white">{v.name}</h1>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {v.badges?.verified && <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300">✓ Verified vendor</span>}
          {!!v.badges?.authorizedDealer?.length && <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-sky-500/20 text-sky-200">Authorized dealer: {v.badges.authorizedDealer.join(', ')}</span>}
        </div>
      </div>
      {v.isMember && <Link to="/studio/vendor" className="px-4 py-2 rounded-lg bg-white/5 border border-white/15 text-white font-bold text-sm hover:bg-white/10">Open your studio</Link>}
    </header>
    <div className="grid md:grid-cols-[1fr_18rem] gap-6 mt-6">
      <div className="space-y-4 min-w-0">
        {v.about && <p className="text-sm text-gray-200 whitespace-pre-wrap">{v.about}</p>}
        {!!v.brands?.length && <p className="text-sm text-gray-300"><span className="text-gray-400">Brands: </span>{v.brands.join(', ')}</p>}
        {!!v.categories?.length && <div className="flex flex-wrap gap-1.5">{v.categories.map((c: string) => <span key={c} className="px-2 py-0.5 rounded-full text-xs bg-gray-800 text-gray-300">{c}</span>)}</div>}
      </div>
      <aside className="rounded-2xl border border-gray-800 bg-brand-secondary p-4 space-y-2 text-sm text-gray-200 h-fit">
        {v.website && <a href={v.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-brand-accent break-all"><Globe size={15} />{v.website.replace(/^https?:\/\//, '')}</a>}
        {v.phone && <a href={`tel:${v.phone.replace(/[^\d+]/g, '')}`} className="flex items-center gap-2 hover:text-brand-accent"><Phone size={15} />{v.phone}</a>}
        {v.email && <a href={`mailto:${v.email}`} className="flex items-center gap-2 hover:text-brand-accent break-all"><Mail size={15} />{v.email}</a>}
        {(v.locations?.length ? v.locations : v.city ? [{ city: v.city, state: v.state }] : []).map((l: any, i: number) => (
          <p key={i} className="flex items-center gap-2"><MapPin size={15} className="text-brand-accent" />{l.city}, {l.state}</p>
        ))}
        {v.shipsTo && <p className="text-gray-400">Ships to / serves: {v.shipsTo}</p>}
      </aside>
    </div>
    {booths.length > 0 && (
      <section className="mt-8">
        <h2 className="text-lg font-black text-white mb-2">See us at</h2>
        <ul className="space-y-1">{booths.map((b: any, i: number) => (
          <li key={i} className="text-sm text-gray-200"><Link to={`/events?event=${encodeURIComponent(b.event.slug)}`} className="text-brand-accent hover:underline">{b.event.title}</Link>{b.booth && ` · booth ${b.booth}`}{b.note && ` · ${b.note}`}</li>
        ))}</ul>
      </section>
    )}
    <section className="mt-8">
      <h2 className="text-lg font-black text-white mb-3">Products and services <span className="text-gray-400 font-normal text-sm">{sorted.length}</span></h2>
      {!sorted.length ? <p className="text-sm text-gray-400">Nothing listed right now.</p> : (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">{sorted.map((l) => <li key={l.id}><MarketCard item={listingAsMarketItem(l)} /></li>)}</ul>
      )}
    </section>
  </>);
};
