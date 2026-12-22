import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Inbox, Users, Building2, MapPinned, Bot, TrendingUp, History, Handshake, KeyRound, LayoutGrid } from 'lucide-react';
import { adminService, type AdminCounts } from '../../services/adminService.ts';

// The admin tools people reach for most, straight from the top bar.
const LINKS = [
  { tab: 'queue', label: 'Review queue', icon: Inbox, count: (c: AdminCounts) => c.claims + c.verifications + c.reviews + c.matches + (c.listings || 0) },
  { tab: 'users', label: 'Users', icon: Users },
  { tab: 'firms', label: 'Firms', icon: Building2 },
  { tab: 'directory', label: 'Directory import', icon: MapPinned },
  { tab: 'programs', label: 'Recruiters & vendors', icon: Handshake, count: (c: AdminCounts) => c.recruiters || 0 },
  { tab: 'marvin', label: 'Marvin', icon: Bot },
  { tab: 'usage', label: 'Usage', icon: TrendingUp },
  { tab: 'activity', label: 'Activity log', icon: History },
  { tab: 'keys', label: 'API keys', icon: KeyRound },
] as const;

/** Gold "Admin" badge in the top bar: what's waiting for review, and shortcuts to the admin tools. */
export const AdminQuickBadge: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<AdminCounts | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Pending work, refreshed every minute while the tab is visible.
  useEffect(() => {
    let live = true;
    const load = () => { if (document.visibilityState === 'visible') adminService.counts().then((c) => live && setCounts(c)).catch(() => { /* badge shows no count */ }); };
    load();
    const t = window.setInterval(load, 60000);
    return () => { live = false; window.clearInterval(t); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const pending = counts ? LINKS[0].count(counts) + (counts.recruiters || 0) : 0;

  return (
    <div ref={root} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={`Admin quick access${pending ? ` (${pending} waiting for review)` : ''}`}
        className="admin-badge relative inline-flex items-center gap-1.5 h-8 pl-2 pr-2.5 rounded-full text-xs font-black tracking-[0.14em] uppercase">
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        <span className="hidden sm:inline">Admin</span>
        {pending > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-xs font-black tracking-normal flex items-center justify-center tabular-nums" aria-hidden="true">
            {pending > 99 ? '99+' : pending}
          </span>
        )}
      </button>
      {open && (
        <div role="menu" aria-label="Admin quick access"
          className="absolute right-0 mt-2 w-60 rounded-xl bg-brand-secondary border border-[#d4af37]/40 shadow-2xl py-1.5 z-[70]">
          <p className="px-3 pt-1 pb-1.5 text-xs font-black tracking-[0.2em] uppercase text-[#e9d58a]/70">Quick access</p>
          {LINKS.map(({ tab, label, icon: Icon, ...rest }) => {
            const n = counts && 'count' in rest ? (rest as any).count(counts) : 0;
            return (
              <Link key={tab} to={`/admin/${tab}`} role="menuitem" onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 min-h-[40px] text-sm text-gray-200 hover:bg-white/5 hover:text-white">
                <Icon className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                <span className="flex-1">{label}</span>
                {n > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500/90 text-white text-xs font-bold flex items-center justify-center tabular-nums">{n}</span>}
              </Link>
            );
          })}
          <div className="my-1 border-t border-gray-700" />
          <Link to="/admin" role="menuitem" onClick={() => setOpen(false)}
            className="flex items-center gap-2.5 px-3 min-h-[40px] text-sm font-semibold text-[#f3d77a] hover:bg-white/5">
            <LayoutGrid className="w-4 h-4" aria-hidden="true" /> All admin tools
          </Link>
        </div>
      )}
    </div>
  );
};
