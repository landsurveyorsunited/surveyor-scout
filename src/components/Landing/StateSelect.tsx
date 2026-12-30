import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { StateFlag } from '../StateFlag.tsx';
import { STATES } from '../../utils/globeTarget.js';

/**
 * The one state picker: flag + full name, type to filter ("miss" → Mississippi, Missouri; "tx" → Texas).
 * A native <select> can't show images, so this is a small combobox.
 * Keyboard: Arrow keys / Home / End move, Enter picks, Escape closes.
 * StateSelect picks one state; StateMultiSelect picks several (licensed in, service area, places to work).
 */

/** "Any state" shows the United States flag. */
export const UsFlag: React.FC = () => (
  <span className="inline-flex w-6 h-4 shrink-0 rounded-[3px] overflow-hidden ring-1 ring-white/25" aria-hidden="true">
    <img src="./flags/countries/us.png" alt="" width={24} height={16} className="w-full h-full object-cover" />
  </span>
);

type Opt = { code: string; name: string };

/** US territories with their own surveying boards. Shown where licensing or a firm's address is picked. */
export const TERRITORIES: Opt[] = [
  { code: 'GU', name: 'Guam' },
  { code: 'PR', name: 'Puerto Rico' },
  { code: 'VI', name: 'U.S. Virgin Islands' },
];

const BASE: Opt[] = Object.entries(STATES).map(([code, v]) => ({ code, name: (v as any)[2] as string }));
const sortByName = (a: Opt, b: Opt) => a.name.localeCompare(b.name);

/** Full state or territory name for a code ("MS" → "Mississippi"); the code itself when unknown. */
export const stateLabel = (code: string) => (BASE.find((o) => o.code === code) || TERRITORIES.find((o) => o.code === code))?.name || code;

interface Common {
  /** Include Puerto Rico, Guam and the U.S. Virgin Islands. */
  territories?: boolean;
  /** Only these codes (e.g. the states that have jobs). */
  only?: string[];
  /** Extra non-state choices shown first, e.g. { code: 'ANY', name: 'National' }. */
  extra?: Opt[];
  /** Accessible name, e.g. "State" or "Licensed in". */
  label?: string;
  className?: string;
}

function useOptions({ territories, only, extra }: Common) {
  return useMemo(() => {
    // The globe's list already has Puerto Rico; add only the territories it lacks.
    let list = territories ? [...BASE, ...TERRITORIES.filter((t) => !BASE.some((b) => b.code === t.code))] : BASE;
    if (only) { const keep = new Set(only); list = list.filter((o) => keep.has(o.code)); }
    return [...(extra || []), ...[...list].sort(sortByName)];
  }, [territories, only?.join(','), extra?.map((e) => e.code).join(',')]);
}

const Flag: React.FC<{ code: string }> = ({ code }) => {
  if (!code) return <UsFlag />;
  if (TERRITORIES.some((t) => t.code === code)) {
    return (
      <span className="inline-flex w-6 h-4 shrink-0 rounded-[3px] overflow-hidden ring-1 ring-white/25" aria-hidden="true">
        <img src={`./flags/countries/${code.toLowerCase()}.png`} alt="" width={24} height={16} loading="lazy" className="w-full h-full object-cover" />
      </span>
    );
  }
  if (code.length !== 2 || !BASE.some((o) => o.code === code)) return <UsFlag />;
  return <StateFlag state={code} size="md" />;
};

/** The open list with its filter box. Shared by both pickers. */
const Popup: React.FC<{
  options: Opt[]; selected: (code: string) => boolean; onPick: (code: string) => void; onClose: (refocus: boolean) => void; label: string; multi?: boolean;
}> = ({ options, selected, onPick, onClose, label, multi }) => {
  const id = useId();
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const shown = useMemo(() => {
    const t = text.trim().toLowerCase();
    if (!t) return options;
    const starts = options.filter((o) => o.name.toLowerCase().startsWith(t) || o.code.toLowerCase() === t);
    const has = options.filter((o) => !starts.includes(o) && o.name.toLowerCase().includes(t));
    return [...starts, ...has];
  }, [options, text]);
  const first = Math.max(0, shown.findIndex((o) => selected(o.code)));
  const [active, setActive] = useState(first);

  useEffect(() => { requestAnimationFrame(() => input.current?.focus({ preventScroll: true })); }, []);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' }); }, [active]);

  const onKey = (e: React.KeyboardEvent) => {
    const last = shown.length - 1;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(last, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Home' && !text) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && !text) { e.preventDefault(); setActive(last); }
    // Typing moves the highlight to the top match at once, so a fast "tex⏎" still picks Texas.
    else if (e.key === 'Enter') { e.preventDefault(); const o = shown[active] || shown[0]; if (o) { onPick(o.code); if (multi) { setText(''); setActive(0); } } }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === 'Tab') onClose(false);
  };

  return (
    // preventDefault: when the picker sits inside a <label>, a click on an option would otherwise "click" the picker's button again.
    <div onClick={(e) => e.preventDefault()} className="absolute z-50 left-0 mt-1 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl bg-brand-secondary border border-gray-700 shadow-2xl overflow-hidden">
      <div className="p-2 border-b border-gray-700">
        <input ref={input} type="text" role="combobox" aria-expanded="true" aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={shown[active] ? `${id}-${active}` : undefined} aria-label={`Search ${label.toLowerCase()}`}
          value={text} onChange={(e) => { setText(e.target.value); setActive(0); }} onKeyDown={onKey} placeholder="Type a state…" autoComplete="off"
          className="w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-base md:text-sm text-white focus:border-brand-accent focus:outline-none" />
      </div>
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} aria-multiselectable={multi || undefined}
        className="max-h-[min(20rem,50dvh)] overflow-y-auto overscroll-contain py-1">
        {shown.length === 0 && <li className="px-3 py-3 text-sm text-gray-400">No state matches “{text}”.</li>}
        {shown.map((o, i) => {
          const on = selected(o.code);
          return (
            <li key={o.code || 'any'} id={`${id}-${i}`} data-i={i} role="option" aria-selected={on}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => { onPick(o.code); if (multi) { setText(''); setActive(0); input.current?.focus(); } }} onPointerMove={() => setActive(i)}
              className={`flex items-center gap-2.5 px-3 min-h-[44px] md:min-h-[38px] cursor-pointer text-sm ${i === active ? 'bg-white/10 text-white' : 'text-gray-200'} ${on ? 'font-bold' : ''}`}>
              {o.code.length === 2 || !o.code ? <Flag code={o.code} /> : <span className="w-6 shrink-0" aria-hidden="true" />}
              <span className="flex-1 truncate">{o.name}</span>
              {on && multi ? <span className="text-brand-accent" aria-hidden="true">✓</span>
                : o.code.length === 2 && <span className="text-xs text-gray-400 tabular-nums">{o.code}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Closes on a tap outside the picker. */
function useOutside(open: boolean, root: React.RefObject<HTMLElement>, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);
}

const chevron = (open: boolean) => (
  <svg viewBox="0 0 20 20" className={`w-4 h-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="currentColor" aria-hidden="true"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z" /></svg>
);

export const StateSelect: React.FC<Common & {
  value: string;
  onChange: (code: string) => void;
  /** The "no state" choice, shown first with the US flag. null hides it. */
  emptyLabel?: string | null;
  /** Show only the code on the button (narrow columns). By default phones show the code, wider screens the name. */
  compact?: boolean;
  /** Blocks form submit until a state is picked, with the browser's usual message. */
  required?: boolean;
}> = ({ value, onChange, emptyLabel = 'Any state', compact, required, label = 'State', className = '', ...common }) => {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const base = useOptions(common);
  const options = useMemo(() => (emptyLabel != null ? [{ code: '', name: emptyLabel }, ...base] : base), [base, emptyLabel]);
  const current = options.find((o) => o.code === value) || (value ? { code: value, name: stateLabel(value) } : { code: '', name: emptyLabel || 'Choose a state' });
  useOutside(open, root, () => setOpen(false));
  const close = (refocus: boolean) => { setOpen(false); if (refocus) button.current?.focus(); };
  const short = current.code.length === 2 ? current.code : current.name;

  return (
    <div ref={root} className={`relative ${className}`}>
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${current.name}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); } }}
        className="w-full h-full min-h-[44px] flex items-center gap-2 px-3 rounded-lg bg-gray-900 border border-gray-700 text-white text-base md:text-sm hover:border-gray-500 focus:border-brand-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent/50">
        {current.code.length === 2 || !current.code ? <Flag code={current.code} /> : null}
        {compact ? <span className="truncate flex-1 text-left">{current.code ? short : (emptyLabel ? 'State' : '—')}</span> : <>
          <span className="truncate sm:hidden flex-1 text-left">{current.code ? short : (emptyLabel ? 'State' : 'Choose')}</span>
          <span className={`truncate hidden sm:inline flex-1 text-left ${current.code ? '' : 'text-gray-400'}`}>{current.name}</span>
        </>}
        {chevron(open)}
      </button>
      {required && (
        // Invisible stand-in so the browser's own "please fill in" check covers this picker.
        <input tabIndex={-1} aria-hidden="true" required value={value} onChange={() => {}}
          className="absolute inset-x-0 bottom-0 h-px opacity-0 pointer-events-none" />
      )}
      {open && <Popup options={options} label={label} selected={(c) => c === value} onPick={(c) => { onChange(c); close(true); }} onClose={close} />}
    </div>
  );
};

export const StateMultiSelect: React.FC<Common & {
  value: string[];
  onChange: (codes: string[]) => void;
  /** Text on the add button. */
  addLabel?: string;
  max?: number;
}> = ({ value, onChange, addLabel = 'Add a state', max = 15, label = 'States', className = '', ...common }) => {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = useOptions(common);
  useOutside(open, root, () => setOpen(false));
  const close = (refocus: boolean) => { setOpen(false); if (refocus) button.current?.focus(); };
  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((c) => c !== code) : value.length >= max ? value : [...value, code]);

  return (
    <div ref={root} className={`relative ${className}`} role="group" aria-label={label}>
      <ul className="flex flex-wrap gap-1.5">
        {value.map((code) => (
          <li key={code}>
            <span className="inline-flex items-center gap-1.5 min-h-[36px] pl-2 pr-1 rounded-full bg-gray-900 border border-gray-700 text-sm text-white">
              <Flag code={code} />
              <span>{stateLabel(code)}</span>
              <button type="button" onClick={() => toggle(code)} aria-label={`Remove ${stateLabel(code)}`}
                className="w-7 h-7 grid place-items-center rounded-full text-gray-400 hover:text-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">×</button>
            </span>
          </li>
        ))}
        {value.length < max && (
          <li>
            <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-dashed border-gray-600 text-sm text-gray-300 hover:text-white hover:border-gray-400 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
              <span aria-hidden="true">+</span>{value.length ? 'Add another' : addLabel}
            </button>
          </li>
        )}
      </ul>
      {open && <Popup multi options={options} label={label} selected={(c) => value.includes(c)} onPick={toggle} onClose={close} />}
    </div>
  );
};

export default StateSelect;
