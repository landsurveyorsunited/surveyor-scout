import { api } from './api.ts';

export interface OwnerFeedItem {
  id: string;
  entityId: string;
  companyId: string;
  type: 'lead' | 'quote' | 'appointment' | 'review' | 'applicant' | 'import';
  collection?: string;
  title: string;
  authorUsername?: string;
  body: string;
  at: string;
  status?: string;
  read: boolean;
  data?: Record<string, any>;
}

const feedUrl = (companyId: string) => `/api/owner/feed?companyId=${encodeURIComponent(companyId)}`;
export const ownerService = {
  feed: async (companyId: string): Promise<OwnerFeedItem[]> =>
    (await api<{ items: OwnerFeedItem[] }>(feedUrl(companyId))).items,
  markRead: (companyId: string, itemId: string, read = true) =>
    api(feedUrl(companyId), { method: 'PATCH', body: { itemId, read } }),
  updateRequest: (item: OwnerFeedItem, status: string) =>
    api(`/api/docs/${item.collection}/${encodeURIComponent(item.entityId)}`, { method: 'PATCH', body: { data: { status } } }),
};
