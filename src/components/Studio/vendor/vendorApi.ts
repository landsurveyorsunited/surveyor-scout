/** Vendor Studio calls, plus the CSV / RSS reading the server leaves to the browser. */
import { api } from '../../../services/api.ts';
import type { Listing } from '../../../services/listingService.ts';

export type ProductStats = { views?: number; clicks?: number; inquiries?: number; saves?: number };
export type Product = Listing & { buyUrl: string; stats?: ProductStats };
export interface Inquiry {
  id: string; listing_id: string; title: string; slug: string; user_id: string; username: string; kind: 'question' | 'quote'; message: string;
  stage: string; conversation_id: string; asker_state: string; created_at: string;
}
export interface Feed { url: string; lastRunAt: string | null; lastResult: { created: number; updated: number; drafts: number; errors: number } | null }
export interface ImportResult { created: number; updated: number; drafts: number; errors: { row: number; error: string }[] }

const base = (org: string) => `/api/studio/${encodeURIComponent(org)}`;
export const vendorApi = {
  products: (org: string) => api<{ products: Product[]; limits: { products: number; sponsoredSlots: number }; categories: string[]; conditions: string[]; feed: Feed | null }>(`${base(org)}/products`),
  create: (org: string, body: Record<string, unknown>) => api<{ product: Product }>(`${base(org)}/products`, { body }),
  update: (org: string, id: string, body: Record<string, unknown>) => api<{ product: Product }>(`${base(org)}/products/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  remove: (org: string, id: string) => api(`${base(org)}/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  importRows: (org: string, rows: Record<string, string>[], source: 'csv' | 'feed' = 'csv') => api<ImportResult>(`${base(org)}/products/import`, { body: { rows, source } }),
  setFeed: (org: string, url: string) => api<{ feed: Feed | null }>(`${base(org)}/feed`, { method: 'PUT', body: { url } }),
  feedText: (org: string) => api<{ text: string }>(`${base(org)}/feed`),
  inquiries: (org: string) => api<{ inquiries: Inquiry[]; stages: string[] }>(`${base(org)}/inquiries`),
  setStage: (org: string, id: string, stage: string) => api(`${base(org)}/inquiries/${encodeURIComponent(id)}`, { method: 'PATCH', body: { stage } }),
  reply: (org: string, id: string, text: string) => api<{ stage: string }>(`${base(org)}/inquiries/${encodeURIComponent(id)}/reply`, { body: { text } }),
  team: (org: string) => api<{ members: { userId: string; username: string; role: string; since: string }[]; limit: number }>(`${base(org)}/team`),
  addMember: (org: string, username: string) => api(`${base(org)}/team`, { body: { username } }),
  removeMember: (org: string, userId: string) => api(`${base(org)}/team/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  ask: (listingId: string, kind: 'question' | 'quote', message: string) => api<{ conversationId: string }>('/api/vendors/inquiries', { body: { listingId, kind, message } }),
  booths: (eventId: string) => api<{ booths: { vendor: string; slug: string; logoUrl: string; booth: string; note: string }[] }>(`/api/vendors/booths?event=${encodeURIComponent(eventId)}`),
  storefront: (slug: string) => api<{ vendor: any; products: Listing[] }>(`/api/vendors/${encodeURIComponent(slug)}`),
};
export const STAGE_LABEL: Record<string, string> = { new: 'New', replied: 'Replied', quoted: 'Quoted', won: 'Won', lost: 'Lost' };
export const STATUS_LABEL: Record<string, string> = { active: 'Live', draft: 'Draft', sold: 'Sold out', paused: 'Paused', removed: 'Removed' };

/** CSV with a header row (quoted fields, commas and line breaks inside quotes). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = '', q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
    if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; }
    else cell += ch;
  }
  row.push(cell); if (row.some((c) => c.trim())) rows.push(row);
  const head = (rows[0] || []).map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** RSS / Atom / Google Merchant feed → rows. */
export function parseRss(xml: string): Record<string, string>[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const txt = (el: Element, ...names: string[]) => { for (const n of names) { const x = el.getElementsByTagName(n)[0]; if (x?.textContent?.trim()) return x.textContent.trim(); } return ''; };
  const strip = (h: string) => new DOMParser().parseFromString(h, 'text/html').body.textContent?.replace(/\s+/g, ' ').trim() || '';
  return [...doc.querySelectorAll('item, entry')].slice(0, 200).map((it) => {
    const link = txt(it, 'link') || it.querySelector('link')?.getAttribute('href') || '';
    const desc = strip(txt(it, 'description', 'summary', 'content'));
    const img = it.getElementsByTagName('media:content')[0]?.getAttribute('url') || it.getElementsByTagName('enclosure')[0]?.getAttribute('url') || txt(it, 'g:image_link');
    return { title: strip(txt(it, 'title')), description: desc.slice(0, 4000), price: txt(it, 'g:price') || (desc.match(/\$\s?([\d,]+(?:\.\d{2})?)/) || [])[1] || '',
      photos: img || '', buyUrl: link, sku: txt(it, 'g:id', 'guid') || link, brand: txt(it, 'g:brand'), condition: txt(it, 'g:condition') };
  }).filter((r) => r.title);
}

const COLUMNS: Record<string, string[]> = {
  title: ['title', 'name', 'product', 'productname'], category: ['category'], brand: ['brand', 'make', 'manufacturer'], model: ['model'], condition: ['condition'],
  price: ['price', 'cost'], stock: ['stock', 'quantity', 'qty', 'inventory'], warranty: ['warranty'], description: ['description', 'details'],
  photos: ['photos', 'photo', 'image', 'imageurl', 'photourl', 'images'], buyUrl: ['buyurl', 'url', 'link', 'producturl'], specSheetUrl: ['specsheet', 'specsheeturl', 'datasheet'],
  sku: ['sku', 'partnumber', 'itemnumber', 'id'], kind: ['type', 'kind'], serves: ['shipsto', 'serves'], status: ['status'],
};
/** Spreadsheet headers (any common spelling) → product fields. */
export function mapColumns(rows: Record<string, string>[]): Record<string, string>[] {
  const norm = (h: string) => h.trim().toLowerCase().replace(/[\s_-]+/g, '');
  return rows.map((r) => {
    const out: Record<string, string> = {};
    for (const [field, names] of Object.entries(COLUMNS)) {
      const key = Object.keys(r).find((k) => names.includes(norm(k)));
      if (key && r[key] !== '') out[field] = field === 'status' ? ({ live: 'active', active: 'active', draft: 'draft', paused: 'paused', 'sold out': 'sold' } as Record<string, string>)[r[key].toLowerCase()] || '' : r[key];
    }
    return out;
  });
}
export const readFeed = (text: string) => mapColumns(/^\s*</.test(text) ? parseRss(text) : parseCsv(text));
