import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { api } from '../services/api.ts';
import { trackUsage } from '../services/usage.ts';
import { scoutShareLink, scoutCanonical } from '../utils/scoutRoutes.ts';
import { MarketCard, MarketGridSkeleton, WatchButton, money, type MarketItem } from './MarketCard.tsx';
import { SocialShare, type ShareNetwork } from './SocialShare.tsx';
import { Seo } from './Seo.tsx';

interface EbayDetails {
  description: string; shortDescription: string; conditionDescription: string;
  aspects: { name: string; value: string }[]; images: string[];
  seller: { username: string; feedbackPercentage: string; feedbackScore: number } | null; location: string;
}
type Detail = MarketItem & { category: string; listed: boolean; details: EbayDetails | null };
interface ItemResponse { item: Detail; related: MarketItem[] }

const hostOf = (link: string) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return ''; } };
const youtubeId = (link: string) => (link.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/) || [])[1];

function ctaLabel(link: string) {
  const h = hostOf(link);
  if (/(^|\.)ebay\./.test(h)) return 'View on eBay';
  if (/youtube\.com|youtu\.be/.test(h)) return 'Watch on YouTube';
  return h ? `Open on ${h}` : 'Open listing';
}

/** Link that social crawlers can read (item preview card), tagged with where it was shared. */
function shareUrl(slug: string, network: ShareNetwork) {
  const u = new URL(`/api/market/item/${encodeURIComponent(slug)}/share`, window.location.origin);
  u.searchParams.set('utm_source', network);
  u.searchParams.set('utm_medium', 'social');
  return u.href;
}

export const MarketItemPage: React.FC<{ slug: string }> = ({ slug }) => {
  const [data, setData] = useState<ItemResponse | null>(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(0);
  const [fullDesc, setFullDesc] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let live = true;
    setData(null); setError(''); setPhoto(0); setFullDesc(false);
    scroller.current?.scrollTo({ top: 0 });
    api<ItemResponse>(`/api/market/item/${encodeURIComponent(slug)}`)
      .then((r) => { if (live) { setData(r); trackUsage('market_view'); } })
      .catch((e) => live && setError(e.message || 'Could not load this listing.'));
    return () => { live = false; };
  }, [slug]);

  const item = data?.item;
  const back = () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(`/marketplace${item ? `?category=${encodeURIComponent(item.category)}` : ''}`);
  };
  const yt = item && youtubeId(item.link);
  const det = item?.details || null;
  const photos = det?.images?.length ? det.images : item?.image ? [item.image] : [];
  const shareTitle = item ? `${item.title}${item.price ? ` — ${money(item.price)}` : ''}` : '';

  return (
    <div ref={scroller} className="w-full h-full overflow-y-auto pb-24 md:pb-8">
      <div className="max-w-6xl mx-auto px-4 py-5 md:py-8">
        <button type="button" onClick={back} className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white mb-4">
          <ArrowLeft size={16} /> {item?.category || 'Marketplace'}
        </button>

        {error && (
          <div className="py-16 text-center">
            <p className="text-gray-300 mb-3" role="alert">{error}</p>
            <Link to="/marketplace" className="text-brand-accent font-semibold hover:underline">Browse the marketplace</Link>
          </div>
        )}

        {!item && !error && (
          <div className="grid md:grid-cols-2 gap-6 md:gap-10" aria-busy="true">
            <div className="aspect-square rounded-2xl bg-gray-800/60 animate-pulse" />
            <div className="space-y-3">
              <div className="h-7 w-4/5 rounded bg-gray-800/60 animate-pulse" />
              <div className="h-7 w-2/5 rounded bg-gray-800/60 animate-pulse" />
              <div className="h-11 w-48 rounded-xl bg-gray-800/60 animate-pulse mt-6" />
            </div>
          </div>
        )}

        {item && (
          <>
            <Seo title={item.title} url={scoutCanonical('item', item.slug)} image={item.image || undefined}
              description={[item.price && money(item.price), item.condition, item.shipping === 'Free' ? 'Free shipping' : '', item.excerpt || `${item.category} on the Surveyor Scout marketplace.`].filter(Boolean).join(' · ')}
              product={item.price ? { name: item.title, image: item.image, price: item.price, condition: item.condition, seller: hostOf(item.link).includes('ebay') ? 'eBay' : undefined, available: item.listed } : undefined} />

            <article className="grid md:grid-cols-2 gap-6 md:gap-10 items-start">
              <div className="rounded-2xl overflow-hidden border border-gray-800 bg-white/5">
                {yt ? (
                  <div className="aspect-video">
                    <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={item.title} className="w-full h-full" allow="encrypted-media; picture-in-picture" allowFullScreen />
                  </div>
                ) : photos.length ? (
                  <img src={photos[photo] || photos[0]} alt={item.title} className="w-full aspect-square object-contain bg-white" />
                ) : (
                  <div className="aspect-square flex items-center justify-center text-6xl font-black text-gray-600">{item.feed.slice(0, 1)}</div>
                )}
                {!yt && photos.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto p-2 bg-brand-secondary">
                    {photos.map((p, i) => (
                      <button key={p} type="button" onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}
                        className={`shrink-0 w-14 h-14 rounded-md overflow-hidden bg-white border-2 ${i === photo ? 'border-brand-accent' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                        <img src={p} alt="" loading="lazy" className="w-full h-full object-contain" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4">
                <h1 className="text-xl md:text-2xl font-black text-white leading-tight">{item.title}</h1>
                {item.price && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-3xl font-black text-brand-accent tabular-nums">{money(item.price)}</span>
                    <span className="text-sm text-gray-400">
                      {[item.condition, item.shipping === 'Free' ? 'Free shipping' : item.shipping && `+${money(item.shipping)} shipping`, item.listingType].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                {item.excerpt && <p className="text-sm text-gray-300 leading-relaxed">{item.excerpt}</p>}
                {det?.conditionDescription && <p className="text-sm text-gray-300"><span className="text-gray-400">Seller notes:</span> {det.conditionDescription}</p>}
                {(det?.location || det?.seller) && (
                  <p className="text-sm text-gray-400">
                    {[det.location && `Located in ${det.location}`, det.seller && `eBay seller ${det.seller.username}${det.seller.feedbackPercentage ? ` (${det.seller.feedbackPercentage}% positive, ${det.seller.feedbackScore.toLocaleString()})` : ''}`].filter(Boolean).join(' · ')}
                  </p>
                )}
                {!item.listed && (
                  <p className="text-sm text-amber-300 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
                    This listing may have ended. Similar items are below.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <a href={item.link} target="_blank" rel="sponsored noopener" className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-brand-accent text-black font-bold hover:brightness-110">
                    {ctaLabel(item.link)} <ExternalLink size={16} />
                  </a>
                  <WatchButton item={item} className="h-11 rounded-xl" />
                </div>
                <div className="pt-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Share</h2>
                  <SocialShare url={shareUrl(item.slug, 'copy')} urlFor={(n) => shareUrl(item.slug, n)} title={shareTitle}
                    description={`${item.category} on Surveyor Scout`} image={item.image || undefined} hashtags={['landsurveying']}
                    onShare={() => trackUsage('market_share')} />
                </div>
              </div>
            </article>

            {det && (det.aspects.length > 0 || det.description || det.shortDescription) && (
              <div className="grid md:grid-cols-[1fr_20rem] gap-6 md:gap-10 mt-8 items-start">
                {(det.description || det.shortDescription) && (
                  <section className="min-w-0">
                    <h2 className="text-lg font-black text-white mb-2">Description</h2>
                    {det.description ? (
                      <div className="relative">
                        <div className={`ebay-desc rounded-xl bg-white text-gray-900 p-4 overflow-hidden ${fullDesc ? '' : 'max-h-[32rem]'}`}
                          dangerouslySetInnerHTML={{ __html: det.description }} />
                        {!fullDesc && (
                          <div className="absolute inset-x-0 bottom-0 h-24 rounded-b-xl bg-gradient-to-t from-white to-transparent flex items-end justify-center pb-3">
                            <button type="button" onClick={() => setFullDesc(true)} className="px-4 py-1.5 rounded-full bg-gray-900 text-white text-sm font-bold">Show full description</button>
                          </div>
                        )}
                      </div>
                    ) : <p className="text-sm text-gray-200 whitespace-pre-wrap">{det.shortDescription}</p>}
                  </section>
                )}
                {det.aspects.length > 0 && (
                  <section>
                    <h2 className="text-lg font-black text-white mb-2">Item specifics</h2>
                    <dl className="divide-y divide-gray-800 border border-gray-800 rounded-xl overflow-hidden">
                      {det.aspects.map((a) => (
                        <div key={a.name} className="grid grid-cols-[8rem_1fr] gap-3 px-3 py-2 text-sm bg-brand-secondary/60">
                          <dt className="text-gray-400">{a.name}</dt><dd className="text-gray-100 break-words">{a.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}
              </div>
            )}
          </>
        )}

        {(item || (!error && !data)) && (
          <section className="mt-10">
            <h2 className="text-lg font-black text-white mb-3">Related items</h2>
            {!data ? <MarketGridSkeleton count={4} /> : data.related.length ? (
              <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {data.related.map((r) => <li key={r.id}><MarketCard item={r} /></li>)}
              </ul>
            ) : <p className="text-sm text-gray-400">Nothing similar listed right now.</p>}
          </section>
        )}

        <p className="text-xs text-gray-400 mt-6">Some links are affiliate links; we may earn a commission on purchases.</p>
      </div>
    </div>
  );
};
