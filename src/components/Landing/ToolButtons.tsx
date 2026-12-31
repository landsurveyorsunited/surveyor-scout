import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Fence, MapPinned } from 'lucide-react';
import { lnd, type Tool } from '../../services/toolsService.ts';

/** The two homeowner tools, hidden until Public Tools in the top bar drops them in. */
const TOOLS = [
  { slug: 'boundarywise', name: 'BoundaryWise', line: 'Check your property line', Icon: MapPinned },
  { slug: 'fenceline', name: 'Fenceline', line: 'Design your fence', Icon: Fence },
] as const;

// Checked once per page load: only published tools whose Websim source still exists get a button.
let shown: Promise<Set<string>> | null = null;
const loadShown = () => shown ||= Promise.all(TOOLS.map((t) => lnd.get<Tool>('tool', t.slug)
  .then((r) => (r.item && r.item.status === 'published' && !r.item.info?.unavailable ? t.slug : ''))
  .catch(() => ''))).then((s) => new Set(s.filter(Boolean)));

/** The live tools, or [] while loading or when none are published. */
export function useLiveTools() {
  const [live, setLive] = useState<Set<string> | null>(null);
  useEffect(() => { let on = true; loadShown().then((s) => on && setLive(s)); return () => { on = false; }; }, []);
  return TOOLS.filter((t) => live?.has(t.slug));
}

// Open/closed is shared between the top-bar button and the tray.
let open = false;
const subs = new Set<() => void>();
const setOpen = (v: boolean) => { if (v !== open) { open = v; subs.forEach((f) => f()); } };
export const toolDrop = {
  toggle: () => setOpen(!open),
  close: () => setOpen(false),
  use: () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => open),
};

const LIFT_MS = 420;

/** Drops the tool buttons from the top of the screen in sequence. */
export const ToolDrop: React.FC = () => {
  const tools = useLiveTools();
  const isOpen = toolDrop.use();
  // Stays mounted while the buttons fly back up.
  const [mounted, setMounted] = useState(isOpen);
  useEffect(() => {
    if (isOpen) { setMounted(true); return; }
    const t = setTimeout(() => setMounted(false), LIFT_MS + 160 * tools.length);
    return () => clearTimeout(t);
  }, [isOpen, tools.length]);
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && toolDrop.close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen]);
  if (!mounted || !tools.length) return null;

  return createPortal(
    <nav id="tool-drop" aria-label="Public Tools" aria-hidden={!isOpen} className="tool-drop-tray fixed inset-x-0 pointer-events-none flex justify-center gap-3 md:gap-6 px-3">
      {tools.map((t, i) => (
        // The wrapper falls; the button keeps its own transform for the press.
        <div key={t.slug} className={`max-md:flex-1 max-md:max-w-[220px] ${isOpen ? 'pointer-events-auto tool-drop-in' : 'tool-drop-out'}`}
          style={{ animationDelay: `${(isOpen ? i : tools.length - 1 - i) * 160}ms` }}>
          <Link to={`/tool/${t.slug}?utm_source=topbar&utm_medium=more_tools`} onClick={toolDrop.close} tabIndex={isOpen ? undefined : -1}
            className="btn-gold-3d tool-btn-3d rounded-2xl flex items-center gap-2.5 px-4 py-3 min-h-[44px] max-md:justify-center">
            <t.Icon className="w-6 h-6 shrink-0" aria-hidden="true" />
            <span className="flex flex-col leading-tight text-left">
              <span className="font-extrabold text-sm md:text-base">{t.name}</span>
              <span className="text-[11px] md:text-xs font-semibold opacity-80">{t.line}</span>
            </span>
          </Link>
        </div>
      ))}
    </nav>,
    document.body
  );
};
