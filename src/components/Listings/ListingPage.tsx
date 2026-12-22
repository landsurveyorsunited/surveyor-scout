import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Mail, MapPin, MessageSquare, Phone, Truck, Package, Flag, Pencil, CheckCircle2, RotateCcw, Trash2, Users } from 'lucide-react';
import type { User } from '../../types.ts';
import { useToast } from '../../hooks/useToast.ts';
import { scoutShareLink } from '../../utils/scoutRoutes.ts';
import { listingService, listingAsMarketItem, categoryLabel, type Listing } from '../../services/listingService.ts';
import { MarketCard, WatchButton, money } from '../MarketCard.tsx';
import { MessageDialog } from '../Career/MessageDialog.tsx';
import { SocialShare } from '../SocialShare.tsx';
import { Seo } from '../Seo.tsx';
import { FollowButton } from './FollowButton.tsx';
import { btnGhost, btnPrimary, inputCls } from '../Career/Page.tsx';
import { VendorContact } from '../Studio/vendor/VendorContact.tsx';

const REPORT_REASONS = ['Scam or fraud', 'Stolen equipment', 'Misleading or wrong category', 'Prohibited item', 'Spam', 'Other'];
const STATUS_NOTE: Record<string, string> = {
  sold: 'This item has been sold.', expired: 'This listing has ended.', draft: 'Draft: only you can see this.', removed: 'Removed by a moderator.',
};

function shareUrl(slug: string, network: string) {
  const u = new URL(`/api/market/item/${encodeURIComponent(slug)}/share`, window.location.origin);
  u.searchParams.set('utm_source', network);
  u.searchParams.set('utm_medium', 'social');
  return u.href;
}
const sinceText = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '');
const daysLeft = (iso: string) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 864e5));

export const ListingPage: React.FC<{ slug: string; user: User | null; onSignIn: () => void }> = ({ slug, user, onSignIn }) => {
  const [data, setData] = useState<{ listing: Listing; related: Listing[] } | null>(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(0);
  const [messaging, setMessaging] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  const load = () => listingService.get(slug).then(setData).catch((e) => setError(e.message || 'Could not load this listing.'));
  useEffect(() => {
    setData(null); setError(''); setPhoto(0);
    scroller.current?.scrollTo({ top: 0 });
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, user?.id]);

  const l = data?.listing;
  const back = () => (location.key !== 'default' ? navigate(-1) : navigate('/marketplace?category=Member+listings'));

  const act = async (action: 'sold' | 'renew' | 'publish' | 'delete') => {
    if (!l) return;
    if (action === 'delete' && !confirm('Delete this listing for good?')) return;
    setBusy(true);
    try {
      if (action === 'delete') { await listingService.remove(l.id); showToast('Listing deleted.', 'success'); navigate('/marketplace?mine=1'); return; }
      await listingService.update(l.id, { action });
      showToast(action === 'sold' ? 'Marked as sold.' : 'Your listing is live for another 60 days.', 'success');
      await load();
    } catch (e: any) { showToast(e.message || 'Something went wrong.', 'error'); }
    finally { setBusy(false); }
  };
  const report = async () => {
    if (!l) return;
    setBusy(true);
    try { await listingService.report(l.id, reason); showToast('Thanks. A moderator will review this listing.', 'success'); setReporting(false); }
    catch (e: any) { showToast(e.message || 'Could not send the report.', 'error'); }
    finally { setBusy(false); }
  };

  const specs = l ? ([
    ...(l.vendor ? [['Type', l.productKind === 'service' ? 'Service' : ''], ['In stock', l.stock != null ? String(l.stock) : ''], ['Warranty', l.warranty], ['Ships to / serves', l.serves], ['SKU', l.sku]] : []),
    ['Brand', l.brand], ['Model', l.model], ['Year', l.year], ['Condition', l.condition], ['Quantity', l.quantity > 1 ? String(l.quantity) : ''],
    ['Accuracy', l.specs?.accuracy], ['Firmware', l.specs?.firmware], ['Last calibration', l.specs?.calibrated], ['Flight hours', l.specs?.hours],
    ['Included', l.specs?.accessories], ...(l.mine && l.serial ? [['Serial no. (only you)', l.serial]] : []),
  ] as [string, string | undefined][]).filter(([, v]) => v) : [];
  const shipText = l ? (l.ships ? (l.shippingCost === 0 ? 'Free shipping' : l.shippingCost ? `Ships for ${money(`${l.shippingCost.toFixed(2)} ${l.currency}`)}` : 'Ships (ask for a quote)') : '') : '';
  const where = l ? (l.vendor?.locations?.length ? l.vendor.locations.map((x) => `${x.city}, ${x.state}`).slice(0, 3).join(' · ') : [l.city, l.state].filter(Boolean).join(', ')) : '';
  const vendorNote = l?.vendor && ({ sold: 'Sold out right now.', paused: 'Paused: only the vendor can see this.', draft: 'Draft: only the vendor can see this.' } as Record<string, string>)[l.status];

  return (
    <div ref={scroller} className="w-full h-full overflow-y-auto pb-24 md:pb-8">
      <div className="max-w-6xl mx-auto px-4 py-5 md:py-8">
        <button type="button" onClick={back} className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4">
          <ArrowLeft size={16} /> {l ? categoryLabel(l.category) || 'Marketplace' : 'Marketplace'}
        </button>

        {error && (
          <div className="py-16 text-center">
            <p className="text-gray-300 mb-3" role="alert">{error}</p>
            <Link to="/marketplace" className="text-brand-accent font-semibold hover:underline">Browse the marketplace</Link>
          </div>
        )}
        {!l && !error && <div className="grid md:grid-cols-2 gap-6" aria-busy="true"><div className="aspect-square rounded-2xl bg-gray-800/60 animate-pulse" /><div className="h-40 rounded-2xl bg-gray-800/60 animate-pulse" /></div>}

        {l && (
          <>
            <Seo title={l.title} url={scoutShareLink('item', l.slug)} image={l.photos[0]}
              description={[l.priceText && money(l.priceText), l.condition, where, `${l.category} for sale by @${l.seller.username} on Surveyor Scout.`].filter(Boolean).join(' · ')}
              product={l.price ? { name: l.title, image: l.photos[0] || '', price: l.priceText, condition: l.condition, seller: l.seller.username, available: l.status === 'active' } : undefined} />

            {(vendorNote || (!l.vendor && STATUS_NOTE[l.status])) && <p className="mb-4 text-sm text-amber-300 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">{vendorNote || STATUS_NOTE[l.status]}</p>}

            <article className="grid md:grid-cols-2 gap-6 md:gap-10 items-start">
              <div className="space-y-2">
                <div className="rounded-2xl overflow-hidden border border-gray-800 bg-white">
                  {l.photos.length
                    ? <img src={l.photos[photo]} alt={l.title} className="w-full aspect-square object-contain" />
                    : <div className="aspect-square flex items-center justify-center text-6xl font-black text-gray-300 bg-gray-800">{l.title.slice(0, 1)}</div>}
                </div>
                {l.photos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {l.photos.map((p, i) => (
                      <button key={p} type="button" onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}
                        className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden bg-white border-2 ${i === photo ? 'border-brand-accent' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                        <img src={p} alt="" className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4">
                <div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {l.vendor ? <span className="px-2 py-0.5 rounded-full text-xs font-black uppercase bg-sky-400 text-black">Vendor</span>
                      : <span className="px-2 py-0.5 rounded-full text-xs font-black uppercase bg-brand-accent text-black">Member listing</span>}
                    {l.sponsored && <span className="px-2 py-0.5 rounded-full text-xs font-black uppercase bg-white text-black">Sponsored</span>}
                    {l.deal && <span className="px-2 py-0.5 rounded-full text-xs font-black bg-emerald-500 text-black">{l.deal.label}{l.deal.endsAt ? ` · until ${new Date(l.deal.endsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}</span>}
                    {l.visibility === 'followers' && <span className="px-2 py-0.5 rounded-full text-xs font-black uppercase bg-gray-800 text-gray-200 inline-flex items-center gap-1"><Users size={11} /> Followers only</span>}
                  </div>
                  <h1 className="text-xl md:text-2xl font-black text-white leading-tight">{l.title}</h1>
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-3xl font-black text-brand-accent tabular-nums">{l.priceText ? money(l.priceText) : l.vendor ? (l.productKind === 'service' ? 'Request a quote' : 'Call for price') : ''}</span>
                  {l.obo && <span className="text-sm font-bold text-gray-200">or best offer</span>}
                  <span className="text-sm text-gray-400">{l.condition}</span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-300">
                  {where && <span className="inline-flex items-center gap-1.5"><MapPin size={15} className="text-brand-accent" />{where}</span>}
                  {l.pickup && <span className="inline-flex items-center gap-1.5"><Package size={15} />Local pickup</span>}
                  {shipText && <span className="inline-flex items-center gap-1.5"><Truck size={15} />{shipText}</span>}
                </div>

                {l.vendor && <VendorContact l={l} user={user} onSignIn={onSignIn} watch={<WatchButton item={listingAsMarketItem(l)} />} />}
                {l.specSheetUrl && <a href={l.specSheetUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-sky-300 hover:underline">Spec sheet ↗</a>}
                {/* Seller card */}
                {!l.vendor && <section className="rounded-2xl border border-gray-800 bg-brand-secondary p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <Link to={`/?profile=${encodeURIComponent(l.seller.username)}`} className="flex items-center gap-3 min-w-0 group">
                      <img src={l.seller.avatarUrl} alt="" className="w-11 h-11 rounded-full bg-gray-700 object-cover" />
                      <span className="min-w-0">
                        <span className="block font-bold text-white group-hover:text-brand-accent truncate">@{l.seller.username}{l.seller.isVerified && <span className="ml-1 text-brand-accent" title="Verified">✓</span>}</span>
                        <span className="block text-xs text-gray-400">
                          {[l.seller.memberSince && `Member since ${sinceText(l.seller.memberSince)}`, l.seller.activeListings ? `${l.seller.activeListings} for sale` : ''].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </Link>
                    {!l.mine && <FollowButton userId={l.seller.id} initial={!!l.following} user={user} onSignIn={onSignIn} className="ml-auto" />}
                  </div>

                  {!l.mine && l.status === 'active' && (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={btnPrimary} onClick={() => (user ? setMessaging(true) : onSignIn())}><MessageSquare size={16} /> Contact seller</button>
                      {l.contact?.email && <a className={btnGhost} href={`mailto:${l.contact.email}?subject=${encodeURIComponent(`Re: ${l.title}`)}`}><Mail size={15} /> {l.contact.email}</a>}
                      {l.contact?.phone && <a className={btnGhost} href={`tel:${l.contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={15} /> {l.contact.phone}</a>}
                      <WatchButton item={listingAsMarketItem(l)} />
                    </div>
                  )}
                  {l.contact?.hiddenUntilSignIn && l.status === 'active' && (
                    <p className="text-xs text-gray-400"><button type="button" onClick={onSignIn} className="text-brand-accent font-bold hover:underline">Sign in</button> to see the seller's email and phone.</p>
                  )}

                  {l.mine && (
                    <div className="flex flex-wrap gap-2">
                      <Link to={`/marketplace?edit=${encodeURIComponent(l.id)}`} className={btnGhost}><Pencil size={14} /> Edit</Link>
                      {l.status === 'active' && <button type="button" disabled={busy} className={btnGhost} onClick={() => act('sold')}><CheckCircle2 size={14} /> Mark sold</button>}
                      {(l.status === 'expired' || l.status === 'sold') && <button type="button" disabled={busy} className={btnGhost} onClick={() => act('renew')}><RotateCcw size={14} /> Relist</button>}
                      {l.status === 'draft' && <button type="button" disabled={busy} className={btnPrimary} onClick={() => act('publish')}>Publish</button>}
                      <button type="button" disabled={busy} className={`${btnGhost} text-red-300`} onClick={() => act('delete')}><Trash2 size={14} /> Delete</button>
                    </div>
                  )}
                  {l.mine && l.status === 'active' && (
                    <p className="text-xs text-gray-400">
                      {daysLeft(l.expiresAt)} days left. {daysLeft(l.expiresAt) <= 7 && <button type="button" onClick={() => act('renew')} className="text-brand-accent font-bold hover:underline">Renew now</button>}
                    </p>
                  )}
                </section>}

                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Share</h2>
                  <SocialShare url={shareUrl(l.slug, 'copy')} urlFor={(n) => shareUrl(l.slug, n)} title={`${l.title} — ${money(l.priceText)}`}
                    description={`${l.category} on Surveyor Scout`} image={l.photos[0]} hashtags={['landsurveying']} />
                </div>
              </div>
            </article>

            <div className="grid md:grid-cols-2 gap-6 md:gap-10 mt-8">
              {l.description && (
                <section>
                  <h2 className="text-lg font-black text-white mb-2">Description</h2>
                  <p className="text-sm text-gray-200 leading-relaxed whitespace-pre-wrap break-words">{l.description}</p>
                </section>
              )}
              {specs.length > 0 && (
                <section>
                  <h2 className="text-lg font-black text-white mb-2">Details</h2>
                  <dl className="divide-y divide-gray-800 border border-gray-800 rounded-xl overflow-hidden">
                    {specs.map(([k, v]) => (
                      <div key={k} className="grid grid-cols-[9rem_1fr] gap-3 px-3 py-2 text-sm bg-brand-secondary/60">
                        <dt className="text-gray-400">{k}</dt><dd className="text-gray-100 break-words">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </div>

            {!l.mine && user && (
              <div className="mt-6">
                {!reporting ? (
                  <button type="button" onClick={() => setReporting(true)} className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-300"><Flag size={13} /> Report listing</button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 max-w-lg">
                    <select className={`${inputCls} w-auto flex-1`} value={reason} onChange={(e) => setReason(e.target.value)}>{REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
                    <button type="button" disabled={busy} onClick={report} className={btnPrimary}>Send report</button>
                    <button type="button" onClick={() => setReporting(false)} className={btnGhost}>Cancel</button>
                  </div>
                )}
              </div>
            )}

            {data!.related.length > 0 && (
              <section className="mt-10">
                <h2 className="text-lg font-black text-white mb-3">{l.vendor ? 'More like this' : 'More from members'}</h2>
                <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {data!.related.map((r) => <li key={r.id}><MarketCard item={listingAsMarketItem(r)} /></li>)}
                </ul>
              </section>
            )}
          </>
        )}
      </div>
      {messaging && l && (
        <MessageDialog toId={l.seller.id} toName={`@${l.seller.username}`} topic={l.title.slice(0, 200)}
          placeholder="Hi! Is this still available? I'm interested in…" onClose={() => setMessaging(false)} />
      )}
    </div>
  );
};
