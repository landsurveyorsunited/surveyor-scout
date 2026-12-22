import { useEffect, useState } from 'react';
import { messageService, INBOX_EVENT } from '../services/messageService.ts';

const SEEN_KEY = 'surveyorScout_activitySeen';

/** Unread conversations plus activity newer than the last time the Activity tab was opened. */
export function useInboxCount(userId: string | null | undefined): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!userId) { setCount(0); return; }
    let alive = true;
    const refresh = async () => {
      try {
        const seen = localStorage.getItem(SEEN_KEY) || '';
        const [{ unread }, { items }] = await Promise.all([messageService.list(), messageService.activity()]);
        const fresh = items.filter((i) => i.type !== 'message' && (!seen || i.at > seen)).length;
        if (alive) setCount(unread + fresh);
      } catch { /* offline or signed out: keep the last count */ }
    };
    refresh();
    const t = window.setInterval(refresh, 60000);
    window.addEventListener(INBOX_EVENT, refresh);
    return () => { alive = false; window.clearInterval(t); window.removeEventListener(INBOX_EVENT, refresh); };
  }, [userId]);

  return count;
}
