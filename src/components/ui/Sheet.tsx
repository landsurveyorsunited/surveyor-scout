import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDialog } from '../../hooks/useDialog.ts';
import { useIsPhone } from '../../hooks/useBreakpoint.ts';

/**
 * One dialog surface for the whole app.
 *  - Phone: a bottom sheet with peek / half / full heights. Drag the handle or header up to grow it,
 *    down to shrink or close. Body scrolls on its own; the footer stays pinned above the safe area.
 *  - Tablet/desktop: a centred modal with the same header / body / footer layout.
 *
 * Usage:
 *   <Sheet onClose={close} title={<h2>…</h2>} footer={<button>Apply</button>} size="lg">…</Sheet>
 *
 * `modal={false}` (phone only) leaves the page behind interactive — e.g. a pin preview over the map.
 */
export type SheetSnap = 'peek' | 'half' | 'full';
type SheetSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl' | '5xl';

interface SheetProps {
  onClose: () => void;
  children: React.ReactNode;
  title?: React.ReactNode;
  footer?: React.ReactNode;
  ariaLabel?: string;
  size?: SheetSize;
  /** Starting height on phones. Default 'full' for modal sheets, 'peek' for non-modal. */
  snap?: SheetSnap;
  onSnapChange?: (snap: SheetSnap) => void;
  modal?: boolean;
  /** Passed to useDialog: back:false for dialogs with their own URL, escape:false if handled inside. */
  dialogOptions?: { back?: boolean; escape?: boolean };
  /** Hide the built-in close button (when the title supplies its own). */
  hideClose?: boolean;
  bodyClassName?: string;
  panelClassName?: string;
  zIndex?: number;
}

const SIZE: Record<SheetSize, string> = {
  sm: 'md:max-w-sm', md: 'md:max-w-md', lg: 'md:max-w-lg', xl: 'md:max-w-xl', '2xl': 'md:max-w-2xl', '4xl': 'md:max-w-4xl', '5xl': 'md:max-w-5xl',
};
const HEIGHT: Record<SheetSnap, string> = { peek: 'max-h-[40dvh]', half: 'h-[58dvh]', full: 'max-h-[92dvh]' };
const ORDER: SheetSnap[] = ['peek', 'half', 'full'];

export const Sheet: React.FC<SheetProps> = ({
  onClose, children, title, footer, ariaLabel, size = '2xl', snap: initialSnap, onSnapChange,
  modal = true, dialogOptions, hideClose, bodyClassName = '', panelClassName = '', zIndex = 60,
}) => {
  const isPhone = useIsPhone();
  const nonModal = isPhone && !modal;
  const [snap, setSnapState] = useState<SheetSnap>(initialSnap || (nonModal ? 'peek' : 'full'));
  const setSnap = (s: SheetSnap) => { setSnapState(s); onSnapChange?.(s); };
  useEffect(() => { if (initialSnap) setSnapState(initialSnap); }, [initialSnap]);

  const dialogRef = useDialog(nonModal ? undefined : onClose, dialogOptions);
  // Non-modal sheets don't trap focus, but Escape still closes them.
  useEffect(() => {
    if (!nonModal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [nonModal, onClose]);

  // Drag to resize / dismiss (phone only). Only the handle + header start a drag, so the body scrolls normally.
  const [dragY, setDragY] = useState(0);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const moved = useRef(false);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!isPhone) return;
    if ((e.target as HTMLElement).closest('button:not([data-sheet-handle]), a, input, select, textarea')) return;
    moved.current = false;
    drag.current = { y: e.clientY, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    if (Math.abs(dy) > 6) moved.current = true;
    setDragY(dy);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    const v = dy / Math.max(1, performance.now() - drag.current.t); // px per ms
    drag.current = null;
    setDragY(0);
    const i = ORDER.indexOf(snap);
    if (dy > 80 || v > 0.6) {
      if (i === 0 || dy > 260) onClose(); else setSnap(ORDER[i - 1]);
    } else if (dy < -60 || v < -0.6) {
      if (i < ORDER.length - 1) setSnap(ORDER[i + 1]);
    }
  };
  const toggleSnap = () => moved.current ? (moved.current = false) : setSnap(snap === 'full' ? (nonModal ? 'peek' : 'half') : 'full');

  const header = (title || !hideClose) && (
    <div className="flex items-start gap-3 px-4 md:px-6 pt-1 md:pt-5 pb-3 border-b border-gray-700/70 shrink-0">
      <div className="min-w-0 flex-1">{title}</div>
      {!hideClose && (
        <button type="button" onClick={onClose} aria-label="Close"
          className="shrink-0 -mr-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
          <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}
    </div>
  );

  const phoneHeight = HEIGHT[snap];
  // Rendered at the end of <body> so no transformed or layered ancestor (like the phone list sheet) can box it in.
  return createPortal(
    <div
      ref={nonModal ? undefined : dialogRef}
      role="dialog"
      aria-modal={nonModal ? undefined : true}
      aria-label={ariaLabel}
      style={{ zIndex }}
      className={`fixed inset-0 flex justify-center items-end md:items-center md:p-4 ${nonModal ? 'pointer-events-none' : 'bg-black/70 backdrop-blur-sm'}`}
      onClick={nonModal ? undefined : (e) => { e.stopPropagation(); onClose(); }}
    >
      <div
        className={`pointer-events-auto relative w-full ${SIZE[size]} ${phoneHeight} md:h-auto md:max-h-[90dvh] flex flex-col bg-brand-secondary border border-white/10 rounded-t-2xl md:rounded-2xl shadow-2xl scout-sheet-in ${dragY ? '' : 'transition-[height,max-height,transform] duration-200 ease-out'} ${panelClassName}`}
        style={dragY > 0 ? { transform: `translateY(${dragY}px)` } : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="md:contents touch-none"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        >
          <button type="button" data-sheet-handle onClick={toggleSnap} aria-label={snap === 'full' ? 'Shrink panel' : 'Expand panel'}
            className="md:hidden w-full flex justify-center pt-2 pb-1.5 outline-none focus-visible:ring-2 focus-visible:ring-brand-accent rounded-t-2xl">
            <span className="block w-10 h-1.5 rounded-full bg-gray-500" aria-hidden="true" />
          </button>
          {header}
        </div>
        <div className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${bodyClassName}`}>{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-gray-700/70 bg-brand-secondary px-4 md:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4 rounded-b-none md:rounded-b-2xl">
            {footer}
          </div>
        )}
        {!footer && <div className="md:hidden shrink-0 h-[env(safe-area-inset-bottom)]" />}
      </div>
    </div>,
    document.body
  );
};

export default Sheet;
