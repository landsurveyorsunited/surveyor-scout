import { useCallback, useMemo } from 'react';
import { useSyncedState } from './useSyncedState.ts';
import { EMPTY_RESUME, RESUME_KEY, type ResumeData, normalizeResume } from '../utils/resumeBasics.ts';

/** The signed-in user's Scout résumé, always in the current shape, synced to their account. */
export function useResume() {
  const [raw, setRaw] = useSyncedState<ResumeData>(RESUME_KEY, EMPTY_RESUME);
  const resume = useMemo(() => normalizeResume(raw), [raw]);
  const setResume = useCallback((next: ResumeData | ((prev: ResumeData) => ResumeData)) => {
    setRaw((prev) => (typeof next === 'function' ? next(normalizeResume(prev)) : next));
  }, [setRaw]);
  return [resume, setResume] as const;
}
