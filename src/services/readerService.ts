import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api.ts';

export interface ReaderFeed {
  id: string; title: string; url: string; siteUrl: string | null; own: boolean;
  lastOk: string | null; lastError: string | null; followedAt: string | null; unread: number;
}
export interface CatalogFeed { id: string; title: string; url: string; category: string | null }
export interface ReaderItem {
  guid: string; title: string; link: string; image?: string; excerpt?: string; feedId: string; feedTitle: string; own: boolean;
  date: string; isNew: boolean; slug?: string; price?: string; condition?: string; shipping?: string; listingType?: string; category?: string; source?: string;
}
interface Home { feeds: ReaderFeed[]; catalog: CatalogFeed[]; max: number }

/** Feed paths published by the site; follow ids are 'ss:master', 'ss:members', 'ss:cat:<slug>'. */
export const MASTER_FEED = { id: 'ss:master', path: '/api/feeds/marketplace.xml' };
export const MEMBER_FEED = { id: 'ss:members', path: '/api/feeds/marketplace/member-listings.xml' };
export const categoryFeed = (slug: string) => ({ id: `ss:cat:${slug}`, path: `/api/feeds/marketplace/${slug}.xml` });

// Shared follow state so every Follow button on the page agrees.
let home: Home | null = null;
let loading: Promise<void> | null = null;
let forUser: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const reader = {
  async refresh() {
    loading = api<Home>('/api/reader').then((h) => { home = h; emit(); }).catch(() => { home = null; emit(); }).finally(() => { loading = null; });
    return loading;
  },
  items: (feed = 'all') => api<{ items: ReaderItem[] }>(`/api/reader/items?feed=${encodeURIComponent(feed)}`).then((r) => r.items),
  async follow(target: { feed: string } | { url: string }) {
    const r = await api<{ feedId: string; already?: boolean }>('/api/reader/follow', { body: target });
    await reader.refresh();
    return r;
  },
  async unfollow(feed: string) { await api('/api/reader/unfollow', { body: { feed } }); await reader.refresh(); },
  async markRead(feed?: string) { await api('/api/reader/read', { body: feed ? { feed } : {} }); await reader.refresh(); },
  async importOpml(opml: string) {
    const r = await api<{ added: number; already: number; invalid: number; overLimit: number; found: number }>('/api/reader/import', { body: { opml } });
    await reader.refresh();
    return r;
  },
  async exportOpml() {
    const res = await fetch('/api/reader/opml', { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not export your feeds.');
    download(await res.blob(), 'surveyor-scout-feeds.opml');
  },
};

export function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** The member's followed feeds (null while loading or when signed out). */
export function useReader(userId: string | null | undefined): Home | null {
  useEffect(() => {
    if (!userId) { if (home) { home = null; forUser = null; emit(); } return; }
    if (forUser !== userId) { forUser = userId; home = null; if (!loading) reader.refresh(); }
  }, [userId]);
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => home, () => home);
}
