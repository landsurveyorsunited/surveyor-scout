import { api } from './api.ts';
import { loadCompanies } from './database.ts';
import type { User } from '../types.ts';

export interface AdminCounts { claims: number; verifications: number; reviews: number; matches: number; listings?: number; recruiters?: number }

export interface AdminLogEntry {
  id: string;
  admin: string;
  action: string;
  targetType: string;
  targetId: string | null;
  label: string;
  detail: Record<string, any>;
  canUndo: boolean;
  undoneAt: string | null;
  undoneBy: string | null;
  createdAt: string;
}

export interface AdminUserSummary {
  id: string;
  username: string;
  name: string;
  email: string;
  userType: string;
  avatarUrl: string;
  isVerified: boolean;
  isFeatured: boolean;
  verificationStatus: string | null;
  createdAt: string;
  firms: number;
  claims: number;
  reviews: number;
}

export interface AdminUserDetail {
  user: AdminUserSummary & { verification: any };
  firms: { id: string; name: string; slug: string; city: string; state: string; isVerified: boolean }[];
  claims: { id: string; companyName: string; status: string; reason: string | null; createdAt: string; reviewedAt: string | null; kind: string }[];
  reviews: { id: string; companyId: string; companyName: string; companySlug: string | null; rating: number; text: string; status: string; reports: number; date: string }[];
  applications: number;
  log: AdminLogEntry[];
}

export interface QueuedReview {
  id: string;
  companyId: string;
  companyName: string;
  companySlug: string | null;
  author: string;
  authorId: string;
  rating: number;
  text: string;
  date: string;
  reports: number;
  held: boolean;
  reasons: string[];
}

export type UserFilter = 'all' | 'pending' | 'verified' | 'featured' | 'owners' | 'reviewers';

const enc = encodeURIComponent;

export const adminService = {
  counts: () => api<AdminCounts>('/api/admin/counts'),
  pendingVerifications: async (): Promise<User[]> => (await api<{ users: User[] }>('/api/admin/verifications')).users,

  log: (opts: { type?: string; before?: string; limit?: number } = {}) => {
    const p = new URLSearchParams();
    if (opts.type) p.set('type', opts.type);
    if (opts.before) p.set('before', opts.before);
    if (opts.limit) p.set('limit', String(opts.limit));
    return api<{ entries: AdminLogEntry[]; hasMore: boolean }>(`/api/admin/log?${p}`);
  },
  undo: async (id: string) => {
    await api(`/api/admin/log/${enc(id)}/undo`, { body: {} });
    await loadCompanies(true);
  },

  searchUsers: (q: string, filter: UserFilter, offset = 0) =>
    api<{ users: AdminUserSummary[]; total: number }>(`/api/admin/users?q=${enc(q)}&filter=${filter}&offset=${offset}&limit=50`),
  userDetail: (id: string) => api<AdminUserDetail>(`/api/admin/users/${enc(id)}`),
  userAction: (id: string, body: { action: 'feature'; value: boolean } | { action: 'verify'; status: 'approved' | 'rejected' | 'revoked'; reason?: string } | { action: 'remove'; reason?: string; purgeReviews?: boolean }) =>
    api(`/api/users/${enc(id)}`, { body }),

  moderationQueue: () => api<{ reviews: QueuedReview[]; publishedCount: number }>('/api/reviews/moderation'),
  approveReview: async (id: string) => {
    await api(`/api/reviews/${enc(id)}/approve`, { body: {} });
    await loadCompanies(true);
  },
  removeReview: async (id: string) => {
    await api(`/api/reviews/${enc(id)}`, { method: 'DELETE' });
    await loadCompanies(true);
  },
};
