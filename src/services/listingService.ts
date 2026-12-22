import { api } from './api.ts';
import type { MarketItem } from '../components/MarketCard.tsx';

/** Member listings (items for sale posted by signed-in members) and follows. */
export const LISTING_CATEGORIES = ['Survey Grade GPS', 'Total Station Deals', '3D Scanner Deals', 'Data Collectors', 'Drone Survey Equipment', 'Levels & Lasers',
  'Tripods, Prisms & Accessories', 'Software', 'Computers / Tablets', 'Vehicles & Trailers', 'Safety Apparel', 'Antique Survey Equipment', 'Rare Survey Maps',
  'Surveying Books', 'Shipping Containers', 'Gifts for Surveyors', 'Other'];
export const LISTING_CONDITIONS = ['New', 'Like new', 'Used', 'For parts'];
export const LISTING_CURRENCIES = ['USD', 'CAD', 'AUD', 'GBP', 'EUR'];
/** Categories where instrument specs (accuracy, firmware, calibration) matter. */
export const INSTRUMENT_CATEGORIES = new Set(['Survey Grade GPS', 'Total Station Deals', '3D Scanner Deals', 'Data Collectors', 'Levels & Lasers']);
/** Short display names for the feed-style category names. */
export const categoryLabel = (c: string) => c.replace(/ Deals$/, 's').replace(/^3D Scanners$/, '3D Scanners').replace('Drone Survey Equipment', 'Drones');

export interface ListingSpecs { accuracy?: string; firmware?: string; calibrated?: string; hours?: string; accessories?: string }
export interface ListingContactPrefs { email: boolean; phone: boolean; emailAddr: string; phoneNum: string }
export interface Listing {
  id: string; slug: string; kind: 'listing';
  status: 'draft' | 'active' | 'sold' | 'expired' | 'removed'; visibility: 'public' | 'followers';
  title: string; category: string; brand: string; model: string; year: string; condition: string;
  price: number; currency: string; priceText: string; obo: boolean; quantity: number;
  description: string; photos: string[]; specs?: ListingSpecs;
  city: string; state: string; lat: number | null; lng: number | null;
  pickup: boolean; ships: boolean; shippingCost: number | null;
  seller: { id: string; username: string; avatarUrl: string; isVerified?: boolean; memberSince?: string | null; activeListings?: number };
  contact?: { email: string; phone: string; hiddenUntilSignIn: boolean };
  createdAt: string; updatedAt: string; expiresAt: string; publishedAt: string | null; mine: boolean;
  serial?: string; zip?: string; contactPrefs?: ListingContactPrefs; reports?: number;
  canMessage?: boolean; following?: boolean;
  /** Vendor products (Vendor Studio): the selling business and its product extras. */
  vendor?: VendorRef; productKind?: 'product' | 'service'; stock?: number | null; warranty?: string; serves?: string; specSheetUrl?: string;
  hasBuyLink?: boolean; sku?: string; deal?: { label: string; endsAt: string | null } | null; sponsored?: boolean; quoteOnly?: boolean;
}
export interface VendorRef { orgId: string; name: string; slug: string; verified?: boolean; logoUrl?: string; locations?: { city: string; state: string; lat: number; lng: number }[] }
export type ListingInput = Partial<Omit<Listing, 'specs' | 'contactPrefs'>> & { specs?: ListingSpecs; contact?: ListingContactPrefs; status?: string };

export interface FollowStats { followers: number; following: number; isFollowing: boolean }

export const listingService = {
  list: (params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
    return api<{ listings: Listing[] }>(`/api/listings${qs ? `?${qs}` : ''}`).then((r) => r.listings);
  },
  get: (slug: string) => api<{ listing: Listing; related: Listing[] }>(`/api/listings/${encodeURIComponent(slug)}`),
  create: (body: ListingInput) => api<{ listing: Listing }>('/api/listings', { method: 'POST', body }).then((r) => r.listing),
  update: (id: string, body: ListingInput & { action?: 'save' | 'publish' | 'renew' | 'sold' | 'draft' }) =>
    api<{ listing: Listing }>(`/api/listings/${encodeURIComponent(id)}`, { method: 'PATCH', body }).then((r) => r.listing),
  remove: (id: string) => api(`/api/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  report: (id: string, reason: string) => api(`/api/listings/${encodeURIComponent(id)}/report`, { method: 'POST', body: { reason } }),
  follow: (userId: string, on: boolean) => api<FollowStats>(`/api/follows/${encodeURIComponent(userId)}`, { method: on ? 'PUT' : 'DELETE' }),
};

/** Lets a member listing use the marketplace card. */
export const listingAsMarketItem = (l: Listing): MarketItem => ({
  id: l.id, slug: l.slug, title: l.title, link: '', image: l.photos[0] || '', price: l.priceText, condition: l.condition,
  shipping: l.ships && l.shippingCost === 0 ? 'Free' : '', listingType: '', excerpt: [l.city, l.state].filter(Boolean).join(', '),
  feed: l.vendor?.name || l.seller.username, category: l.category,
  badge: l.status === 'active' ? (l.vendor ? (l.sponsored ? 'Sponsored' : 'Vendor') : l.visibility === 'followers' ? 'Followers' : 'Member') : l.status === 'sold' && l.vendor ? 'Sold out' : l.status,
  ...(l.vendor ? { vendorName: l.vendor.name, deal: l.deal?.label || '', quoteOnly: !!l.quoteOnly && !l.price, sponsored: !!l.sponsored } : {}),
});

/** Closest distance from a point to a listing: its own spot, or any of its vendor's locations. */
export function listingDistance(l: Listing, from: { lat: number; lng: number }): number | null {
  const spots = [...(l.lat != null && l.lng != null ? [{ lat: l.lat, lng: l.lng }] : []), ...(l.vendor?.locations || [])];
  return spots.length ? Math.min(...spots.map((s) => milesBetween(from, s))) : null;
}

/** Shrinks a photo to at most 1600px and uploads it; returns the public URL. */
export async function uploadListingPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file.');
  const bitmap = await createImageBitmap(file).catch(() => null);
  let upload: File = file;
  if (bitmap) {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
    if (blob) upload = new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  }
  const ws = (window as any).websim;
  if (!ws?.upload) throw new Error('Photo upload is not available here.');
  const url = await ws.upload(upload);
  if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Photo upload failed.');
  return url;
}

/** Distance in miles between two points. */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}
