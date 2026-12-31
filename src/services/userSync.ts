/**
 * Keeps a signed-in user's personal data (favorites, job alerts, application tracker,
 * event RSVPs, settings) on the server so it follows them across devices.
 *
 * localStorage stays the fast local copy and keeps working offline or signed out.
 * - On sign-in we pull the server copy. If this device changed something that was never
 *   uploaded (e.g. while signed out), the two copies are merged; otherwise the server wins.
 * - Every local save calls `touch(key)`, which uploads the new value shortly after.
 */
import { api } from './api.ts';

export const SYNCED_KEYS = [
  'surveyorScoutFavorites',
  'surveyorScoutFavoriteMeta',
  'surveyorScoutJobAlerts',
  'surveyorScoutApplications',
  'surveyorScoutSettings',
  'surveyorScout_RSVPs',
  'accessibility_settings',
  'surveyorScoutResume',
  'surveyorScoutPDH',
] as const;
export type SyncedKey = typeof SYNCED_KEYS[number];

/** Fired on window after server data was pulled into localStorage. detail = list of changed keys. */
export const USER_DATA_EVENT = 'scout:userdata';

const DIRTY_KEY = 'surveyorScout_sync_dirty';
/** Which account the synced copies in localStorage belong to (set after a successful pull). */
const OWNER_KEY = 'ss.syncOwner';
let signedIn = false;
let currentUserId: string | null = null;
let pulling: Promise<void> | null = null;
const timers = new Map<string, number>();

const readDirty = (): string[] => {
  try { return JSON.parse(localStorage.getItem(DIRTY_KEY) || '[]'); } catch { return []; }
};
const writeDirty = (keys: string[]) => {
  try { localStorage.setItem(DIRTY_KEY, JSON.stringify([...new Set(keys)])); } catch { /* storage full */ }
};
const readLocal = (key: string): any => {
  try { const raw = localStorage.getItem(key); return raw == null ? undefined : JSON.parse(raw); } catch { return undefined; }
};

function merge(local: any, remote: any): any {
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (Array.isArray(local) && Array.isArray(remote)) {
    const out: any[] = [...remote];
    const ids = new Set(remote.map((x: any) => (x && typeof x === 'object' ? x.id ?? x.jobId : x)));
    for (const x of local) {
      const id = x && typeof x === 'object' ? x.id ?? x.jobId : x;
      if (!ids.has(id)) { out.push(x); ids.add(id); }
    }
    return out;
  }
  if (local && remote && typeof local === 'object' && typeof remote === 'object') {
    const out: any = { ...remote };
    for (const [k, v] of Object.entries(local)) {
      out[k] = k in remote ? merge(v, remote[k]) : v;
    }
    return out;
  }
  return local; // the change made on this device is the newest
}

const readOwner = (): string | null => { try { return localStorage.getItem(OWNER_KEY); } catch { return null; } };
const writeOwner = (id: string | null) => {
  try { if (id) localStorage.setItem(OWNER_KEY, id); else localStorage.removeItem(OWNER_KEY); } catch { /* storage full */ }
};

/** Drops this device's copies of every synced key (another account's data, or after sign-out). */
function clearLocalCopies() {
  for (const t of timers.values()) window.clearTimeout(t);
  timers.clear();
  const present = SYNCED_KEYS.filter((k) => { try { return localStorage.getItem(k) != null; } catch { return false; } });
  for (const k of SYNCED_KEYS) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
  writeDirty([]);
  writeOwner(null);
  if (present.length) window.dispatchEvent(new CustomEvent(USER_DATA_EVENT, { detail: present }));
}

async function upload(key: string) {
  const value = readLocal(key);
  await api(`/api/userdata/${encodeURIComponent(key)}`, { method: 'PUT', body: { value: value ?? null } });
  writeDirty(readDirty().filter(k => k !== key));
}

export const userSync = {
  /** Call after any local write to a synced key. */
  touch(key: SyncedKey) {
    writeDirty([...readDirty(), key]);
    if (!signedIn) return;
    window.clearTimeout(timers.get(key));
    timers.set(key, window.setTimeout(() => {
      upload(key).catch(e => console.warn(`Could not save ${key} to your account; will retry.`, e));
    }, 800));
  },

  /** Call when the signed-in user changes. Pass null on sign-out. */
  start(userId: string | null): Promise<void> {
    const previous = currentUserId;
    currentUserId = userId;
    signedIn = !!userId;
    // Signed out in this tab: don't leave this account's résumé and tracker on a shared device.
    if (!userId) { if (previous) clearLocalCopies(); return Promise.resolve(); }
    // The local copies belong to someone else (shared PC): never upload them into this account.
    const owner = readOwner();
    if (owner && owner !== userId) clearLocalCopies();
    // With no recorded owner (data typed while signed out, or saved before owners were recorded),
    // only changes made on this device and never uploaded are adopted by this account.
    const adoptAll = owner === userId;
    if (pulling) return pulling;
    pulling = (async () => {
      try {
        const { data } = await api<{ data: Record<string, any> }>('/api/userdata');
        const dirty = new Set(readDirty());
        const changed: string[] = [];
        for (const key of SYNCED_KEYS) {
          const local = readLocal(key);
          const hasRemote = Object.prototype.hasOwnProperty.call(data, key) && data[key] !== null;
          if (!hasRemote) {
            if (local !== undefined && (adoptAll || dirty.has(key))) await upload(key).catch(() => {});
            continue;
          }
          const next = dirty.has(key) ? merge(local, data[key]) : data[key];
          if (JSON.stringify(next) !== JSON.stringify(local)) {
            localStorage.setItem(key, JSON.stringify(next));
            changed.push(key);
          }
          if (dirty.has(key)) await upload(key).catch(() => {});
        }
        if (currentUserId === userId) writeOwner(userId);
        if (changed.length) window.dispatchEvent(new CustomEvent(USER_DATA_EVENT, { detail: changed }));
      } catch (e) {
        console.warn('Could not load your saved data from the server; using this device\'s copy.', e);
      } finally {
        pulling = null;
      }
    })();
    return pulling;
  },
};

/** Subscribe to server pulls for one key. Returns an unsubscribe function. */
export function onUserDataChange(key: SyncedKey, cb: () => void): () => void {
  const handler = (e: Event) => { if ((e as CustomEvent).detail?.includes(key)) cb(); };
  window.addEventListener(USER_DATA_EVENT, handler);
  return () => window.removeEventListener(USER_DATA_EVENT, handler);
}

if (typeof window !== 'undefined') {
  // Retry pending uploads when the connection comes back.
  window.addEventListener('online', () => {
    if (!signedIn) return;
    for (const key of readDirty()) upload(key).catch(() => {});
  });
}
