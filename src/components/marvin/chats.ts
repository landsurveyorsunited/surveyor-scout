// Saved conversations: on the account for members (with a list), in this browser for guests.
import { api } from '../../services/api.ts';
import type { MarvinSource } from './stream.ts';

export type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string; pending?: boolean; photo?: boolean; photoPreview?: string; sources?: MarvinSource[] };
export type ChatSummary = { id: string; title: string; updatedAt: string; count: number };

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const MAX_SAVED = 60;

const localKey = (userId?: string | null) => `marvin-chat:${userId || 'guest'}`;
const currentKey = (userId?: string | null) => `marvin-current:${userId || 'guest'}`;
const keep = (messages: ChatMessage[]) => messages.filter((m) => !m.pending).slice(-MAX_SAVED).map(({ photoPreview, pending, ...m }) => m);

export function loadLocal(userId?: string | null): ChatMessage[] {
  try {
    const list = JSON.parse(localStorage.getItem(localKey(userId)) || '[]');
    return Array.isArray(list) ? list.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string' && !m.pending) : [];
  } catch { return []; }
}
export function saveLocal(userId: string | null | undefined, messages: ChatMessage[]) {
  try {
    const done = keep(messages);
    if (done.length) localStorage.setItem(localKey(userId), JSON.stringify(done));
    else localStorage.removeItem(localKey(userId));
  } catch { /* storage full or blocked */ }
}
export function currentChatId(userId?: string | null): string {
  try {
    const id = localStorage.getItem(currentKey(userId));
    if (id && /^[\w-]{6,60}$/.test(id)) return id;
  } catch { /* ignore */ }
  return setCurrentChatId(userId, newId());
}
export function setCurrentChatId(userId: string | null | undefined, id: string): string {
  try { localStorage.setItem(currentKey(userId), id); } catch { /* ignore */ }
  return id;
}

export const chatsApi = {
  list: () => api<{ chats: ChatSummary[] }>('/api/marvin/chats').then((r) => r.chats),
  get: (id: string) => api<{ chat: { id: string; title: string; messages: ChatMessage[] } }>(`/api/marvin/chats/${encodeURIComponent(id)}`).then((r) => r.chat),
  save: (id: string, messages: ChatMessage[]) => api(`/api/marvin/chats/${encodeURIComponent(id)}`, { method: 'PUT', body: { messages: keep(messages) } }),
  remove: (id: string) => api(`/api/marvin/chats/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  feedback: (body: { vote: 'up' | 'down'; answerId: string; question: string; answer: string; note?: string }) => api('/api/marvin/feedback', { body }),
};
