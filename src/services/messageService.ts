import { api } from './api.ts';

export interface Conversation {
  id: string; otherId: string; otherName: string; topic: string;
  lastText: string; lastAt: string | null; lastFromMe: boolean; unread: boolean;
  /** Set when the other person recruits for an agency (so they can be blocked or reported). */
  recruiter?: { orgId: string; name: string; slug: string } | null;
}
export interface Message { id: string; fromMe: boolean; text: string; at: string }
export interface ActivityItem {
  id: string; type: 'message' | 'interview' | 'application' | 'applicant' | 'claim';
  title: string; body: string; at: string; when?: string; conversationId?: string; unread?: boolean;
}

/** Fired on window when messages were sent or read, so badges can refresh. */
export const INBOX_EVENT = 'scout:inbox';
const changed = () => window.dispatchEvent(new Event(INBOX_EVENT));

export const messageService = {
  list: () => api<{ conversations: Conversation[]; unread: number }>('/api/messages'),
  async open(id: string) {
    const r = await api<{ conversation: Conversation; messages: Message[] }>(`/api/messages/${encodeURIComponent(id)}`);
    changed();
    return r;
  },
  async reply(id: string, text: string) {
    const r = await api<{ conversationId: string }>(`/api/messages/${encodeURIComponent(id)}`, { body: { text } });
    changed();
    return r;
  },
  /** Start (or continue) a conversation with a member. */
  async start(to: string, text: string, topic?: string) {
    const r = await api<{ conversationId: string }>('/api/messages', { body: { to, text, topic } });
    changed();
    return r;
  },
  activity: () => api<{ items: ActivityItem[] }>('/api/activity'),
};
