import { User, UserType } from '../types.ts';
import { api } from './api.ts';
import { session } from './session.ts';

type Unsubscribe = () => void;

export class AuthRequiredError extends Error {
  reason: 'not_signed_in' | 'needs_profile';
  constructor(reason: 'not_signed_in' | 'needs_profile') {
    super(reason === 'not_signed_in' ? 'Sign in to websim to continue.' : 'Choose how you use Surveyor Scout to finish setting up.');
    this.reason = reason;
  }
}

/**
 * Accounts are websim accounts. The server identifies the visitor from websim's
 * trusted headers; this service only manages their Surveyor Scout profile.
 * Roles (admin, firm owner) are decided on the server, never in the browser.
 */
export const authService = {
  getCurrentUser: (): User | null => session.get().user,

  subscribeToAuthChanges: (callback: (user: User | null) => void): Unsubscribe =>
    session.subscribe((s) => callback(s.user)) as Unsubscribe,
  onAuthChange: (callback: (user: User | null) => void): Unsubscribe => authService.subscribeToAuthChanges(callback),

  /** Resolves with the profile, or throws AuthRequiredError explaining what's missing. */
  login: async (): Promise<User> => {
    const s = await session.refresh();
    if (s.user) return s.user;
    throw new AuthRequiredError(s.websimUsername ? 'needs_profile' : 'not_signed_in');
  },

  /** First-time setup for a signed-in websim account. */
  completeProfile: async (data: { name: string; userType: UserType; email?: string } & Partial<User>): Promise<User> => {
    const res = await api<{ user: User }>('/api/me', { method: 'PATCH', body: data });
    session.setUser(res.user);
    return res.user;
  },

  /** websim accounts are signed out from websim itself; there is no separate session here. */
  logout: async (): Promise<void> => {},

  updateUser: async (_userId: string, updatedData: Partial<User>): Promise<User> => {
    const res = await api<{ user: User }>('/api/me', { method: 'PATCH', body: updatedData });
    session.setUser(res.user);
    return res.user;
  },

  uploadAvatar: async (userId: string, file: File): Promise<string> => {
    const url = await (window as any).websim.upload(file);
    await authService.updateUser(userId, { avatarUrl: url });
    return url;
  },

  uploadCoverPhoto: async (userId: string, file: File): Promise<string> => {
    const url = await (window as any).websim.upload(file);
    await authService.updateUser(userId, { coverPhotoUrl: url });
    return url;
  },

  /** Admins only: every profile (used by the review queue). */
  getUsers: async (): Promise<User[]> => {
    if (!session.get().isAdmin) return [];
    try {
      return (await api<{ users: User[] }>('/api/users')).users;
    } catch {
      return [];
    }
  },

  removeUsers: async (userIds: string[]): Promise<void> => {
    for (const id of userIds) await api(`/api/users/${encodeURIComponent(id)}`, { body: { action: 'remove' } });
  },

  toggleUserFeature: async (userId: string, isFeatured: boolean): Promise<void> => {
    await api(`/api/users/${encodeURIComponent(userId)}`, { body: { action: 'feature', value: isFeatured } });
  },

  verifyUser: async (userId: string, status: 'approved' | 'rejected', reason?: string): Promise<void> => {
    await api(`/api/users/${encodeURIComponent(userId)}`, { body: { action: 'verify', status, reason } });
  },

  /** Personal license verification: goes to the admin queue with an optional private document. */
  submitUserVerification: async (
    _userId: string,
    licenseUrl: string,
    details?: { licenseNumber?: string; state?: string; expiryDate?: string },
    document?: { name: string; type: string; dataUrl: string }
  ): Promise<void> => {
    await api('/api/me/verification', { body: { licenseUrl, details, document } });
    await session.refresh();
  },

  /** Push notifications need server keys this project doesn't have; kept as a no-op. */
  savePushSubscription: async (_subscription: any, _userId?: string): Promise<void> => {},
};
