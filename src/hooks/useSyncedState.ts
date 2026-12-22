import { useCallback, useEffect, useState } from 'react';
import { userSync, onUserDataChange, SyncedKey, USER_DATA_EVENT } from '../services/userSync.ts';

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
};

/**
 * A JSON object kept in localStorage and synced to the signed-in account
 * (same mechanism as favorites and the application tracker).
 */
export function useSyncedState<T extends object>(key: SyncedKey, fallback: T) {
  const [value, setValue] = useState<T>(() => read(key, fallback));

  useEffect(() => onUserDataChange(key, () => setValue(read(key, fallback))), [key]);

  const update = useCallback((next: T | ((prev: T) => T)) => {
    setValue((prev) => {
      const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      try {
        const json = JSON.stringify(v);
        if (localStorage.getItem(key) !== json) {
          localStorage.setItem(key, json);
          userSync.touch(key);
          // Other screens reading the same key (e.g. job matching reads the résumé) pick up the change.
          queueMicrotask(() => window.dispatchEvent(new CustomEvent(USER_DATA_EVENT, { detail: [key] })));
        }
      } catch { /* storage full */ }
      return v;
    });
  }, [key]);

  return [value, update] as const;
}
