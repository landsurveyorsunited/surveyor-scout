import React, { useRef } from 'react';

/**
 * Phone-only grab handle at the top of a list that sits over its map.
 * Expanded: a slim bar — drag down (or tap) to reveal the map.
 * Collapsed: a 56px peek strip above the bottom nav — drag up (or tap) to bring the list back.
 * The list itself never unmounts, so its scroll position, filters and selection survive the switch.
 */
export const LIST_PEEK = 'calc(7.5rem + env(safe-area-inset-bottom))'; // 4rem bottom nav + 3.5rem strip

export const listSheetStyle = (isPhone: boolean, expanded: boolean): React.CSSProperties | undefined =>
  isPhone ? { transform: expanded ? 'none' : `translateY(calc(100% - ${LIST_PEEK}))` } : undefined;

export const ListSheetHandle: React.FC<{
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  summary: string;
}> = ({ expanded, onExpandedChange, summary }) => {
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  return (
    <button
      type="button"
      className={`md:hidden w-full shrink-0 flex flex-col items-center justify-start touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-t-2xl ${expanded ? 'h-5 pt-1.5' : 'h-14 pt-2'}`}
      aria-label={expanded ? 'Show map' : `Show list, ${summary}`}
      aria-expanded={expanded}
      onPointerDown={(e) => { start.current = e.clientY; dragged.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => {
        if (start.current === null) return;
        const dy = e.clientY - start.current;
        if (Math.abs(dy) < 30) return;
        dragged.current = true;
        start.current = null;
        onExpandedChange(dy < 0);
      }}
      onPointerUp={() => { start.current = null; }}
      onPointerCancel={() => { start.current = null; }}
      onClick={() => { if (dragged.current) { dragged.current = false; return; } onExpandedChange(!expanded); }}
    >
      <span className="block w-10 h-1.5 rounded-full bg-gray-500" aria-hidden="true" />
      {!expanded && <span className="mt-2 text-sm font-bold text-white">{summary}</span>}
    </button>
  );
};
