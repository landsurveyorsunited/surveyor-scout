import { useTranslation } from 'react-i18next';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useWatchlist } from '../services/watchlist.ts';
import { UserCircleIcon, MonitorIcon, CheckIcon } from './icons.tsx';
import { AccountMenu } from './Account/AccountMenu.tsx';
import { AdminQuickBadge } from './Account/AdminQuickBadge.tsx';
import { viewAs, type ViewRole } from '../services/viewAs.ts';
import { User, ViewMode, AccessibilitySettings } from '../types.ts';
import { usePartnerPrograms } from './Studio/studioApi.ts';
import { ToolDrop, toolDrop, useLiveTools } from './Landing/ToolButtons.tsx';

interface HeaderProps {
  user: User | null;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  onLoginClick: () => void;
  onAdminClick: () => void;
  /** From the server; true even before the admin has created a profile. */
  isAdmin?: boolean;
  /** True for an admin even while they preview another member type. */
  realIsAdmin?: boolean;
  viewAsRole?: ViewRole | null;
  onDashboardClick: () => void;
  onViewProfile: (user: User) => void;
  onAddListingClick: () => void;
  onPostJobClick: () => void;
  onEnableMarvin: () => void;
  ownsFirm: boolean;
  accessibilitySettings: AccessibilitySettings;
  onAccessibilityChange: (settings: AccessibilitySettings) => void;
  favoriteCount?: number;
  /** Unread messages plus new activity. */
  inboxCount?: number;
  /** Present only when the browser offers to install the app. */
  onInstallApp?: () => void;
}

const NAV: { to: string; label: string; short?: string; mode: ViewMode }[] = [
  { to: '/find', label: 'Find a surveying company', short: 'Find a surveyor', mode: 'property-search' },
  { to: '/jobs', label: 'Find surveying jobs', short: 'Jobs', mode: 'jobs' },
  { to: '/events', label: 'Events', mode: 'events' },
  { to: '/marketplace', label: 'Marketplace', mode: 'marketplace' },
  { to: '/my-favorites', label: 'Saved', mode: 'favorites' },
];

/** Company owners hire rather than job hunt, so their Jobs tab becomes Find talent. */
const TALENT_NAV = { to: '/talent', label: 'Find talent', short: 'Talent', mode: 'candidates' as ViewMode };
export const isCompanyOwner = (user: User | null, ownsFirm: boolean) =>
  !!user && (ownsFirm || !!user.ownedCompanyIds?.length || user.userType === 'Company Owner / Manager');

type Ctx = { key: string; label: string; to?: string; onClick?: () => void; active: boolean; count?: number };

/** Small gold text buttons that replace "List a Survey Company" on the jobs, events and marketplace sections. */
function contextButtons(viewMode: ViewMode, path: string, search: string, onPostJob: () => void, watchCount: number, owner: boolean, studios: Set<string> = new Set(), programs: Record<string, boolean> | null = null): Ctx[] | null {
  const studioBtn = (kind: string): Ctx => ({ key: `studio-${kind}`, label: 'Studio', to: `/studio/${kind}`, active: viewMode === 'studio' && path === `/studio/${kind}` });
  if (viewMode === 'studio' || viewMode === 'talent-invites') {
    if (path === '/studio/vendor') return studios.has('vendor') ? [studioBtn('vendor'), { key: 'market', label: 'Marketplace', to: '/marketplace', active: false }] : null;
    return studios.has('recruiter') ? [{ key: 'post', label: 'Post Job', onClick: onPostJob, active: false }, studioBtn('recruiter'), { key: 'talent', label: 'Find Talent', to: '/talent', active: false }] : null;
  }
  if (studios.has('recruiter') && (viewMode === 'jobs' || viewMode === 'post-job' || viewMode === 'candidates')) return [
    { key: 'post', label: 'Post Job', onClick: onPostJob, active: viewMode === 'post-job' },
    { key: 'talent', label: 'Find Talent', to: '/talent', active: viewMode === 'candidates' },
    studioBtn('recruiter'),
  ];
  if (studios.has('vendor') && (viewMode === 'marketplace' || path === '/join/vendors')) return [
    studioBtn('vendor'),
    { key: 'watch', label: 'Watchlist', to: '/marketplace?watchlist=1', active: viewMode === 'marketplace' && search.includes('watchlist=1'), count: watchCount },
  ];
  if (owner && (viewMode === 'jobs' || viewMode === 'post-job' || viewMode === 'candidates')) return [
    { key: 'post', label: 'Post Job', onClick: onPostJob, active: viewMode === 'post-job' },
    { key: 'talent', label: 'Find Talent', to: '/talent', active: viewMode === 'candidates' },
    { key: 'mine', label: 'My jobs', to: '/org?tab=hiring', active: false },
  ];
  if (viewMode === 'jobs' || viewMode === 'post-job' || path === '/join/recruiters') return [
    { key: 'post', label: 'Post Job', onClick: onPostJob, active: viewMode === 'post-job' },
    { key: 'find', label: 'Find Job', to: '/jobs', active: viewMode === 'jobs' },
    // The waiting-list pages only get a button once their program opens.
    ...(programs?.recruiter ? [{ key: 'rec', label: 'Recruiters', to: '/join/recruiters', active: path === '/join/recruiters' }] : []),
  ];
  if (viewMode === 'events' || viewMode === 'pdh-tracking' || viewMode === 'mentorship') return [
    { key: 'edu', label: 'Education', to: '/pdh', active: viewMode === 'pdh-tracking' },
    { key: 'mentor', label: 'Mentorship', to: '/mentorship', active: viewMode === 'mentorship' },
  ];
  if (viewMode === 'marketplace' || path === '/join/vendors') return [
    ...(programs?.vendor ? [{ key: 'vendors', label: 'Vendors', to: '/join/vendors', active: path === '/join/vendors' }] : []),
    { key: 'watch', label: 'Watchlist', to: '/marketplace?watchlist=1', active: viewMode === 'marketplace' && search.includes('watchlist=1'), count: watchCount },
  ];
  return null;
}

/** Closes a popover when clicking outside it or pressing Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  viewMode,
  setViewMode,
  onLoginClick,
  onAdminClick,
  isAdmin = false,
  realIsAdmin = false,
  viewAsRole = null,
  onDashboardClick,
  onViewProfile,
  onAddListingClick,
  onPostJobClick,
  onEnableMarvin,
  ownsFirm,
  accessibilitySettings,
  onAccessibilityChange,
  favoriteCount = 0,
  inboxCount = 0,
  onInstallApp,
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const watchCount = useWatchlist().length;
  const path = location.pathname.replace(/\/$/, '');
  const owner = isCompanyOwner(user, ownsFirm);
  const nav = owner ? NAV.map((n) => (n.mode === 'jobs' ? TALENT_NAV : n)) : NAV;
  const programs = usePartnerPrograms();
  // Approved partners see a Studio button once their program opens; admins see it while previewing that role.
  const studios = new Set((['recruiter', 'vendor'] as const).filter((k) => (programs?.[k] && user?.partnerOrgs?.some((o) => o.kind === k)) || (realIsAdmin && viewAsRole?.key === k)));
  const ctx = contextButtons(viewMode, path, location.search, onPostJobClick, watchCount, owner, studios, programs);
  const goldBtn = (on: boolean) => `shrink-0 inline-flex items-center gap-1 min-h-[44px] sm:min-h-[30px] px-2 lg:px-2.5 rounded-md text-xs font-bold tracking-wide transition-colors focus-visible:ring-2 focus-visible:ring-[#d4af37] outline-none ${
    on ? 'text-black bg-gradient-to-b from-[#f3d77a] to-[#c9a227]' : 'text-[#e8c766] hover:text-[#fff1b8] hover:bg-[#d4af37]/10'}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const menuRef = useDismiss(menuOpen, () => setMenuOpen(false));
  // "More tools" shows while Find a surveyor is the highlighted tab.
  const findActive = viewMode === 'property-search' || viewMode === 'surveyor-profile' || viewMode === 'directory';
  const toolsOpen = toolDrop.use();
  const hasTools = useLiveTools().length > 0;
  useEffect(() => { if (!findActive) toolDrop.close(); }, [findActive]);
  const a11yRef = useDismiss(a11yOpen, () => setA11yOpen(false));

  useEffect(() => {
    setMenuOpen(false);
    setA11yOpen(false);
  }, [viewMode]);

  const item = 'block w-full text-left px-4 py-2 text-sm text-gray-300 hover:bg-gray-700 hover:text-white';

  const a11yOptions: { key: keyof AccessibilitySettings; label: string }[] = [
    { key: 'highContrast', label: 'High contrast' },
    { key: 'reducedMotion', label: 'Reduce motion' },
    { key: 'listOnlyView', label: 'List only (hide maps)' },
  ];

  const ctxNav = (cls: string) => ctx && (
    <nav aria-label="Section" className={`${cls} items-center gap-0.5 rounded-lg border border-[#d4af37]/40 p-0.5`}>
      {ctx.map((c) => {
        const inner = <>{c.label}{!!c.count && <span className="text-xs opacity-80 tabular-nums">{c.count}</span>}</>;
        return c.to
          ? <Link key={c.key} to={c.to} aria-current={c.active ? 'page' : undefined} className={goldBtn(c.active)}>{inner}</Link>
          : <button key={c.key} type="button" onClick={c.onClick} aria-current={c.active ? 'page' : undefined} className={goldBtn(c.active)}>{inner}</button>;
      })}
    </nav>
  );

  return (
    <header className="bg-brand-secondary border-b border-gray-700 sticky top-0 z-50 shadow-md px-3 md:px-4 py-2">
      <div className="max-w-[1920px] mx-auto flex items-center gap-3">
        <button
          onClick={() => setViewMode('property-search')}
          className="flex items-center gap-2 shrink-0 rounded-lg p-1 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none"
          aria-label="Surveyor Scout home"
        >
          <img src="./assets/logo.png" alt="" className="h-8 w-8 object-contain" />
          <span className="text-lg md:text-xl font-bold text-white tracking-tight">
            Surveyor <span className="text-brand-accent">Scout</span>
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-1 ml-2" aria-label="Main navigation">
          {nav.map((n) => {
            const active = viewMode === n.mode || (n.mode === 'property-search' && (viewMode === 'surveyor-profile' || viewMode === 'directory'));
            return (
              <Link
                key={n.mode}
                to={n.to}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                  active ? 'btn-gold-3d' : 'text-gray-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {n.short ? <><span className="xl:hidden" aria-hidden="true">{n.short}</span><span className="sr-only xl:not-sr-only">{n.label}</span></> : n.label}
                {n.mode === 'favorites' && favoriteCount > 0 && (
                  <span className={`ml-1.5 text-xs ${active ? 'opacity-70' : 'text-brand-accent'}`}>{favoriteCount}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          {findActive && hasTools && (
            <button type="button" onClick={toolDrop.toggle} aria-expanded={toolsOpen} aria-controls="tool-drop" className={`${goldBtn(toolsOpen)} border border-[#d4af37]/40 whitespace-nowrap`}>
              <span className="sm:hidden">Tools</span><span className="hidden sm:inline">More tools</span>
              <span aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${toolsOpen ? 'rotate-180' : ''}`}>▾</span>
            </button>
          )}
          {ctx ? ctxNav('hidden sm:flex') : (
            <Link
              to="/list"
              aria-current={viewMode === 'onboarding' ? 'page' : undefined}
              aria-label="List a Survey Company"
              className="shrink-0 hidden sm:inline-flex items-center min-h-[44px] md:min-h-[36px] px-2.5 lg:px-3 rounded-lg border border-[#d4af37]/60 text-[#e8c766] hover:bg-[#d4af37] hover:text-black text-xs lg:text-sm font-bold transition-colors focus-visible:ring-2 focus-visible:ring-[#d4af37] outline-none"
            >
              <span className="xl:hidden">List a Company</span>
              <span className="hidden xl:inline">List a Survey Company</span>
            </Link>
          )}
          <div className="relative" ref={a11yRef}>
            <button
              onClick={() => setA11yOpen((o) => !o)}
              className="w-11 h-11 md:w-9 md:h-9 grid place-items-center text-gray-400 hover:text-white rounded-full focus-visible:ring-2 focus-visible:ring-brand-accent outline-none"
              aria-label="Display settings and links"
              aria-expanded={a11yOpen}
            >
              <MonitorIcon className="w-5 h-5" />
            </button>
            {a11yOpen && (
              <div className="absolute right-0 mt-2 w-56 bg-gray-800 rounded-lg shadow-xl py-1 z-50 border border-gray-700" role="menu">
                {a11yOptions.map((o) => (
                  <button
                    key={o.key}
                    role="menuitemcheckbox"
                    aria-checked={accessibilitySettings[o.key]}
                    onClick={() => onAccessibilityChange({ ...accessibilitySettings, [o.key]: !accessibilitySettings[o.key] })}
                    className={`${item} flex items-center justify-between`}
                  >
                    {o.label}
                    {accessibilitySettings[o.key] && <CheckIcon className="w-4 h-4 text-brand-accent" />}
                  </button>
                ))}
                {/* Phones have no site footer, so its links live here. */}
                <div className="md:hidden border-t border-gray-700 mt-1 pt-1">
                  {([['/marketplace', 'Marketplace'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/sitemap', 'Sitemap']] as const).map(([to, label]) => (
                    <Link key={to} to={to} role="menuitem" className={`${item} min-h-[44px] flex items-center`}>{label}</Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {user && isAdmin && <AdminQuickBadge />}
          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen((o) => !o)}
                className="relative w-11 h-11 md:w-9 md:h-9 grid place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-brand-accent outline-none"
                aria-label={`Account menu for ${user.name}${inboxCount ? ` (${inboxCount} new)` : ''}`}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
              >
                <img className="w-8 h-8 rounded-full border border-gray-600 object-cover bg-gray-700" src={user.avatarUrl} alt="" />
                {inboxCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand-accent text-black text-xs font-black flex items-center justify-center tabular-nums" aria-hidden="true">
                    {inboxCount > 9 ? '9+' : inboxCount}
                  </span>
                )}
              </button>
              {menuOpen && (
                <AccountMenu user={user} isAdmin={isAdmin || user.role === 'admin'} realIsAdmin={realIsAdmin} viewAsRole={viewAsRole} ownsFirm={ownsFirm}
                  inboxCount={inboxCount} favoriteCount={favoriteCount} onClose={() => setMenuOpen(false)} onAdminClick={onAdminClick} onViewProfile={onViewProfile}
                  onDashboardClick={onDashboardClick} onEnableMarvin={onEnableMarvin} onInstallApp={onInstallApp} />
              )}
            </div>
          ) : (
            <>
            {isAdmin && (
              <button onClick={onAdminClick} className="text-sm font-bold text-red-300 hover:text-red-200 px-2 py-1.5">
                {t('menu.admin')}
              </button>
            )}
            <button
              onClick={onLoginClick}
              className="flex items-center gap-1.5 min-h-[44px] md:min-h-[36px] bg-brand-accent hover:bg-orange-400 text-black text-sm font-bold px-3 rounded-lg transition-colors"
            >
              <UserCircleIcon className="w-5 h-5" />
              Sign in
            </button>
            </>
          )}
        </div>
      </div>
      {ctx && <div className="sm:hidden mt-1.5 flex justify-center">{ctxNav('flex')}</div>}
      {findActive && <ToolDrop />}
      {realIsAdmin && viewAsRole && (
        <div className="max-w-[1920px] mx-auto mt-2 -mb-0.5 flex items-center justify-center gap-3 rounded-lg border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-1 text-xs text-[#f5e3a1]" role="status">
          <span>Viewing as <b>{viewAsRole.label}</b></span>
          <button className="font-bold underline hover:text-white" onClick={() => viewAs.set(null)}>Back to Admin</button>
        </div>
      )}
    </header>
  );
};
