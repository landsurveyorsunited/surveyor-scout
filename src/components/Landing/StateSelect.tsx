import React, { useEffect, useId, useRef, useState } from 'react';
import { StateFlag } from '../StateFlag.tsx';
import { STATES } from '../../utils/globeTarget.js';

/**
 * State picker with flags (a native <select> can't show images).
 * Keyboard: Arrow keys / Home / End move, Enter or Space picks, Escape closes, typing letters jumps to a state.
 */
/** "Any state" shows the United States flag. */
export const UsFlag: React.FC = () => (
  <span className="inline-flex w-6 h-4 shrink-0 rounded-[3px] overflow-hidden ring-1 ring-white/25" aria-hidden="true">
    <img src="./flags/countries/us.png" alt="" width={24} height={16} className="w-full h-full object-cover" />
  </span>
);

const OPTIONS: { code: string; name: string }[] = [
  { code: '', name: 'Any state' },
  ...Object.entries(STATES).map(([code, v]) => ({ code, name: (v as any)[2] as string })).sort((a, b) => a.name.localeCompare(b.name)),
];

export const StateSelect: React.FC<{ value: string; onChange: (code: string) => void; className?: string }> = ({ value, onChange, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const selectedIndex = Math.max(0, OPTIONS.findIndex((o) => o.code === value));
  const current = OPTIONS[selectedIndex];

  useEffect(() => {
    if (!open) return;
    setActive(selectedIndex);
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    requestAnimationFrame(() => list.current?.focus({ preventScroll: true }));
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const pick = (i: number) => { onChange(OPTIONS[i].code); setOpen(false); button.current?.focus(); };

  const onListKey = (e: React.KeyboardEvent) => {
    const last = OPTIONS.length - 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(last); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active); }
    else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); setOpen(false); button.current?.focus(); }
    else if (/^[a-z]$/i.test(e.key)) {
      const now = Date.now();
      const t = typeahead.current;
      t.text = (now - t.at < 700 ? t.text : '') + e.key.toLowerCase();
      t.at = now;
      const i = OPTIONS.findIndex((o, k) => k > 0 && o.name.toLowerCase().startsWith(t.text));
      if (i >= 0) setActive(i);
    }
  };

  const options = OPTIONS.map((o, i) => (
    <li key={o.code || 'any'} id={`${id}-${i}`} data-i={i} role="option" aria-selected={i === selectedIndex}
      onClick={() => pick(i)} onPointerMove={() => setActive(i)}
      className={`flex items-center gap-2.5 px-3 min-h-[44px] md:min-h-[38px] cursor-pointer text-sm ${i === active ? 'bg-white/10 text-white' : 'text-gray-200'} ${i === selectedIndex ? 'font-bold' : ''}`}>
      {o.code ? <StateFlag state={o.code} size="md" /> : <UsFlag />}
      <span className="flex-1 truncate">{o.name}</span>
      {o.code && <span className="text-xs text-gray-400 tabular-nums">{o.code}</span>}
    </li>
  ));

  return (
    <div ref={root} className={`relative ${className}`}>
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`State: ${current.name}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); } }}
        className="w-full h-full min-h-[44px] flex items-center gap-2 px-3 rounded-lg bg-gray-900 border border-gray-700 text-white text-base md:text-sm hover:border-gray-500 focus:border-brand-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50">
        {current.code ? <StateFlag state={current.code} size="md" /> : <UsFlag />}
        <span className="truncate sm:hidden">{current.code || 'State'}</span>
        <span className="truncate hidden sm:inline flex-1 text-left">{current.code ? current.name : 'Any state'}</span>
        <svg viewBox="0 0 20 20" className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="currentColor" aria-hidden="true"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z" /></svg>
      </button>
      {open && (
        <ul ref={list} role="listbox" tabIndex={-1} aria-label="State" aria-activedescendant={`${id}-${active}`} onKeyDown={onListKey}
          className="absolute z-50 left-0 mt-1 w-[min(18rem,calc(100vw-1.5rem))] max-h-[min(22rem,55dvh)] overflow-y-auto overscroll-contain rounded-xl bg-brand-secondary border border-gray-700 shadow-2xl py-1 outline-none">
          {options}
        </ul>
      )}
    </div>
  );
};

export default StateSelect;
