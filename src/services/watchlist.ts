import { useSyncExternalStore } from 'react';
import type { MarketItem } from '../components/MarketCard.tsx';
import { api } from './api.ts';

/**
 * Marketplace watchlist. Signed-out visitors keep it in this browser; signed-in members keep it on
 * their account (the browser copy is merged in once, the first time they sign in here).
 */
const KEY = 'scoutWatchlist';
type Saved = MarketItem & { watchedAt: string };
let cache: Saved[] | null = null;
let userId: string | null = null;
const listeners = new Set<() => void>();

function read(): Saved[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { cache = []; }
  if (!Array.isArray(cache)) cache = [];
  return cache;
}
function write(list: Saved[]) {
  cache = list;
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* storage full or blocked */ }
  listeners.forEach((l) => l());
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) { cache = null; listeners.forEach((l) => l()); } });
}

/** Called by the app whenever the signed-in member changes. */
export function attachWatchlistUser(id: string | null) {
  if (id === userId) return;
  userId = id;
  if (!id) return;
  const flag = `scoutWatchlistSynced:${id}`;
  let synced = false;
  try { synced = localStorage.getItem(flag) === '1'; } catch { /* ignore */ }
  const req = synced
    ? api<{ items: Saved[] }>('/api/me/watchlist')
    : api<{ items: Saved[] }>('/api/me/watchlist/merge', { body: { items: read() } });
  req.then((r) => {
    try { localStorage.setItem(flag, '1'); } catch { /* ignore */ }
    if (userId === id) write(r.items);
  }).catch(() => { /* keep the browser copy */ });
}

export const watchlist = {
  list: read,
  has: (slug: string) => read().some((i) => i.slug === slug),
  toggle(item: MarketItem) {
    const before = read();
    const removing = before.some((i) => i.slug === item.slug);
    const { badge, ...rest } = item;
    const saved: Saved = { ...rest, badge: badge === 'Member' || badge === 'Followers' ? badge : undefined, watchedAt: new Date().toISOString() };
    write(removing ? before.filter((i) => i.slug !== item.slug) : [saved, ...before]);
    if (userId) {
      const call = removing ? api('/api/me/watchlist/remove', { body: { slug: item.slug } }) : api('/api/me/watchlist', { method: 'PUT', body: { item: saved } });
      call.catch(() => write(before)); // undo if the account could not be updated
    }
    return !removing;
  },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
};

export function useWatchlist(): Saved[] {
  return useSyncExternalStore(watchlist.subscribe, read, read);
}
