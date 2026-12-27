
import { db } from './docStore.ts';
import { collection, addDoc, getDocs, query, where, updateDoc, doc, Timestamp, orderBy, serverTimestamp } from './docStore.ts';
import { ContactMessage } from '../types.ts';
import { handleFirestoreError, OperationType } from './firestoreUtils.ts';
import { api, ApiError } from './api.ts';

const COLLECTION_NAME = 'contactMessages';
const LOCAL_OUTBOX_KEY = 'surveyor_scout_contact_outbox_v1';

const getLocalOutbox = (): ContactMessage[] => {
    try {
        const raw = localStorage.getItem(LOCAL_OUTBOX_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const saveToLocalOutbox = (msg: ContactMessage): void => {
    try {
        const existing = getLocalOutbox();
        localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify([msg, ...existing].slice(0, 100)));
    } catch (err) {
        console.warn('Could not persist contact message locally:', err);
    }
};

export const contactService = {
    getMessages: async (companyId?: string): Promise<ContactMessage[]> => {
        const localMessages = getLocalOutbox().filter(m => !companyId || m.companyId === companyId);
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            return localMessages;
        }
        try {
            const messagesRef = collection(db, COLLECTION_NAME);
            let q = query(messagesRef, orderBy('createdAt', 'desc'));
            
            if (companyId) {
                q = query(messagesRef, where('companyId', '==', companyId), orderBy('createdAt', 'desc'));
            }
            
            const snapshot = await getDocs(q);
            const remote = snapshot.docs.map(doc => {
                const data = doc.data();
                return {
                    ...data,
                    id: doc.id,
                    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : data.createdAt
                } as ContactMessage;
            });
            const seenIds = new Set(remote.map(m => m.id));
            return [...remote, ...localMessages.filter(m => !seenIds.has(m.id))];
        } catch (e) {
            handleFirestoreError(e, OperationType.LIST, COLLECTION_NAME);
            return localMessages;
        }
    },

    /**
     * `hp` is the form's hidden honeypot field (bots fill it; the server then quietly drops the message).
     * Resolves with `queued: true` when offline: the message is kept on this device and sent once back online.
     */
    sendMessage: async (message: Omit<ContactMessage, 'id' | 'createdAt' | 'status'>, opts: { hp?: string } = {}): Promise<ContactMessage & { queued?: boolean }> => {
        const localFallback: ContactMessage = {
            ...message,
            id: `local_msg_${Date.now()}`,
            status: 'unread',
            createdAt: new Date().toISOString(),
        };

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            if (!opts.hp) saveToLocalOutbox(localFallback);
            return { ...localFallback, queued: true };
        }

        // Sent through the backend so signed-out visitors can reach a firm too. Only report
        // success once the server has stored the message.
        const res = await api<{ id: string }>('/api/contact', { method: 'POST', body: { ...message, hp: opts.hp || '' } });
        return {
            ...message,
            id: res.id,
            status: 'unread',
            createdAt: new Date().toISOString()
        } as ContactMessage;
    },

    /** Sends any messages that were written while offline. Called when the browser comes back online. */
    flushOutbox: async (): Promise<number> => {
        const pending = getLocalOutbox().filter(m => m.id.startsWith('local_msg_') && !(m as any).delivered);
        let sent = 0;
        for (const m of pending) {
            try {
                const { id: _id, createdAt: _c, status: _s, ...payload } = m as any;
                await api('/api/contact', { method: 'POST', body: payload });
                const rest = getLocalOutbox().filter(x => x.id !== m.id);
                localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify(rest));
                sent++;
            } catch (e) {
                if (e instanceof ApiError && e.status < 500) {
                    // The server refused it; keep it visible but stop retrying.
                    const rest = getLocalOutbox().map(x => x.id === m.id ? { ...x, delivered: false, failed: e.message } as any : x);
                    localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify(rest));
                }
            }
        }
        return sent;
    },

    markAsRead: async (id: string): Promise<void> => {
        if (!id.startsWith('local_msg_')) {
            await updateDoc(doc(db, COLLECTION_NAME, id), { status: 'read' });
        }
        try {
            const existing = getLocalOutbox();
            const updated = existing.map(m => m.id === id ? { ...m, status: 'read' as const } : m);
            localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify(updated));
        } catch {
            // ignore storage errors
        }
    },

    archiveMessage: async (id: string): Promise<void> => {
        if (!id.startsWith('local_msg_')) await updateDoc(doc(db, COLLECTION_NAME, id), { status: 'archived' });
        try { localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify(getLocalOutbox().filter(m => m.id !== id))); } catch { /* Server state is authoritative. */ }
    },

    deleteMessage: async (id: string): Promise<void> => {
        try {
            const existing = getLocalOutbox();
            const updated = existing.filter(m => m.id !== id);
            localStorage.setItem(LOCAL_OUTBOX_KEY, JSON.stringify(updated));
        } catch {
            // ignore storage errors
        }
        if (id.startsWith('local_msg_') || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
        const { deleteDoc } = await import('./docStore.ts');
        try {
            const docRef = doc(db, COLLECTION_NAME, id);
            await deleteDoc(docRef);
        } catch (e) {
            handleFirestoreError(e, OperationType.DELETE, `${COLLECTION_NAME}/${id}`);
        }
    }
};

if (typeof window !== 'undefined') {
    const flush = () => { contactService.flushOutbox().catch(() => {}); };
    window.addEventListener('online', flush);
    setTimeout(flush, 5000);
}
