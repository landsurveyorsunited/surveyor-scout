/**
 * The signed-in visitor, backed by the websim account and the /api/me profile.
 * Identity is decided by the server from websim's trusted headers; this module
 * only caches what the server says.
 */
import { User } from '../types.ts';
import { api } from './api.ts';

export interface SessionState {
  loaded: boolean;
  user: User | null;
  /** Signed in to websim but hasn't picked a role yet. */
  needsProfile: boolean;
  websimUsername: string | null;
  isAdmin: boolean;
}

let state: SessionState = { loaded: false, user: null, needsProfile: false, websimUsername: null, isAdmin: false };
const listeners = new Set<(s: SessionState) => void>();
let inflight: Promise<SessionState> | null = null;

const emit = () => listeners.forEach((l) => l(state));

export const session = {
  get: () => state,
  subscribe(cb: (s: SessionState) => void) {
    listeners.add(cb);
    if (state.loaded) cb(state);
    else session.refresh();
    return () => listeners.delete(cb);
  },
  async refresh(): Promise<SessionState> {
    if (inflight) return inflight;
    inflight = (async () => {
      try {
        const res = await api<{ user: User | null; needsProfile?: boolean; username?: string; isAdmin?: boolean }>('/api/me');
        state = {
          loaded: true,
          user: res.user,
          needsProfile: !!res.needsProfile,
          websimUsername: res.user?.username || res.username || null,
          isAdmin: res.user ? res.user.role === 'admin' : !!res.isAdmin,
        };
      } catch {
        state = { ...state, loaded: true };
      }
      inflight = null;
      emit();
      return state;
    })();
    return inflight;
  },
  setUser(user: User | null) {
    state = { ...state, loaded: true, user, needsProfile: false, isAdmin: user?.role === 'admin' };
    emit();
  },
};

/** Minimal stand-in for the old Firebase `auth` object used across services. */
export const auth = {
  get currentUser() {
    const u = state.user;
    return u ? { uid: u.id, email: u.email || null, displayName: u.name } : null;
  },
};
