import React from 'react';
import { StateFlag } from '../StateFlag.tsx';
import type { AreaStats } from '../../services/directoryV2.ts';
import { countLines, waitLine, waitlistLine } from '../../utils/areaStats.js';

/**
 * Shown on the globe once a flight lands: the place, how many surveying firms serve it, and how long people wait.
 * Wait times come only from what firms have stated recently; with none, it says so instead of guessing.
 */
export const AreaCard: React.FC<{
  label: string;
  state: string | null;
  stats: AreaStats;
  /** A whole state picked from the dropdown (counts are statewide). */
  stateName?: string;
  onShowResults?: () => void;
  onClose: () => void;
}> = ({ label, state, stats, stateName, onShowResults, onClose }) => {
  const counts = countLines(stats, stateName);
  const wait = waitLine(stats.wait);
  const waitlist = waitlistLine(stats.wait);
  const shared = stats.wait.firms > 0;
  return (
    <section aria-label={`About ${label}`} aria-live="polite"
      className="scout-sheet-in absolute z-10 left-2 right-2 bottom-2 md:left-4 md:right-auto md:bottom-4 md:w-80 rounded-xl bg-gray-950/85 backdrop-blur-md border border-white/15 shadow-2xl px-3 py-2.5 md:px-4 md:py-3 text-white">
      <div className="flex items-start gap-2">
        {state && <StateFlag state={state} size="md" className="mt-0.5" />}
        <h2 className="flex-1 min-w-0 text-sm md:text-base font-bold leading-tight line-clamp-2">{label}</h2>
        <button type="button" onClick={onClose} aria-label="Close"
          className="-mr-1.5 -mt-1.5 shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-brand-accent">
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <p className="mt-1 text-[13px] md:text-sm leading-snug">
        {onShowResults && stats.listsArea + stats.nearby > 0
          ? <button type="button" onClick={onShowResults} className="font-semibold text-brand-accent underline-offset-2 hover:underline text-left">{counts.main}</button>
          : <span className="font-semibold">{counts.main}</span>}
        {counts.extra && <span className="text-gray-300"> · {counts.extra}</span>}
      </p>
      <p className={`mt-0.5 text-[13px] md:text-sm leading-snug ${shared ? 'text-white' : 'text-gray-400'}`}>
        {wait.text}
        {wait.detail && <span className="text-gray-400 text-xs"> · {wait.detail}</span>}
      </p>
      {waitlist && <p className="mt-0.5 text-xs text-amber-200">{waitlist}</p>}
    </section>
  );
};

export default AreaCard;
