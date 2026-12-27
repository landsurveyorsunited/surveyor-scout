import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Fence, MapPinned } from 'lucide-react';
import { lnd, type Tool } from '../../services/toolsService.ts';

/** The two homeowner tools offered beside the landing globe. */
const TOOLS = [
  { slug: 'boundarywise', name: 'BoundaryWise', line: 'Check your property line', Icon: MapPinned, side: 'left' },
  { slug: 'fenceline', name: 'Fenceline', line: 'Design your fence', Icon: Fence, side: 'right' },
] as const;

// Checked once per page load: only published tools whose Websim source still exists get a button.
let shown: Promise<Set<string>> | null = null;
const loadShown = () => shown ||= Promise.all(TOOLS.map((t) => lnd.get<Tool>('tool', t.slug)
  .then((r) => (r.item && r.item.status === 'published' && !r.item.info?.unavailable ? t.slug : ''))
  .catch(() => ''))).then((s) => new Set(s.filter(Boolean)));

/** `placement="sides"` sits over the globe (md+); `placement="row"` sits above it on phones. */
export const ToolButtons: React.FC<{ placement: 'sides' | 'row' }> = ({ placement }) => {
  const [live, setLive] = useState<Set<string> | null>(null);
  useEffect(() => { let on = true; loadShown().then((s) => on && setLive(s)); return () => { on = false; }; }, []);
  const tools = TOOLS.filter((t) => live?.has(t.slug));
  if (!tools.length) return null;

  const button = (t: (typeof TOOLS)[number], cls = '') => (
    <Link key={t.slug} to={`/tool/${t.slug}?utm_source=globe&utm_medium=landing`}
      className={`btn-gold-3d tool-btn-3d rounded-2xl flex items-center gap-2.5 px-4 py-3 min-h-[44px] ${cls}`}>
      <t.Icon className="w-6 h-6 shrink-0" aria-hidden="true" />
      <span className="flex flex-col leading-tight text-left">
        <span className="font-extrabold text-sm md:text-base">{t.name}</span>
        <span className="text-[11px] md:text-xs font-semibold opacity-80">{t.line}</span>
      </span>
    </Link>
  );

  if (placement === 'row') {
    return <nav aria-label="Free property tools" className="md:hidden flex gap-2 px-3 mb-3">{tools.map((t) => button(t, 'flex-1 justify-center'))}</nav>;
  }
  return (
    <nav aria-label="Free property tools" className="hidden md:block pointer-events-none">
      {/* The wrapper centres; the button keeps its own transform for the press. */}
      {tools.map((t) => (
        <div key={t.slug} className={`pointer-events-auto absolute top-1/2 -translate-y-1/2 z-10 ${t.side === 'left' ? 'left-4 lg:left-10' : 'right-4 lg:right-10'}`}>{button(t)}</div>
      ))}
    </nav>
  );
};
