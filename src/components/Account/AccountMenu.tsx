import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { viewAs, VIEW_ROLES, type ViewRole } from '../../services/viewAs.ts';
import { NotifyToggle } from '../NotifyToggle.tsx';
import { MarvinIcon } from '../icons.tsx';
import { MemberCard } from './MemberCard.tsx';
import { ExchangeSummary } from '../Exchange/ExchangeSummary.tsx';

interface Props {
  user: User;
  /** Admin as the interface currently treats them (false while previewing a role). */
  isAdmin: boolean;
  realIsAdmin: boolean;
  viewAsRole: ViewRole | null;
  ownsFirm: boolean;
  inboxCount: number;
  favoriteCount: number;
  onClose: () => void;
  onAdminClick: () => void;
  onViewProfile: (u: User) => void;
  onDashboardClick: () => void;
  onEnableMarvin: () => void;
  onInstallApp?: () => void;
}
type Tab = 'following' | 'profile' | 'company' | 'account';
const TABS: { id: Tab; label: string }[] = [
  { id: 'following', label: 'Following' }, { id: 'profile', label: 'Profile' }, { id: 'company', label: 'Company' }, { id: 'account', label: 'Account' },
];
type Followed = { userId: string; username: string; name: string; avatarUrl: string; userType: string | null; slug: string };
let followingCache: { userId: string; list: Followed[] } | null = null;
let lastTab: Tab = 'profile';

const item = 'flex items-center justify-between w-full text-left px-3 py-2 rounded-lg text-sm text-gray-200 hover:bg-white/5 hover:text-white focus-visible:ring-2 focus-visible:ring-brand-accent outline-none';
const group = 'px-3 pt-2 pb-1 text-xs font-bold uppercase tracking-wider text-gray-400';

/** Signed-in account menu: member card, then four tabs. */
export const AccountMenu: React.FC<Props> = (p) => {
  const { t } = useTranslation();
  const { user, ownsFirm, onClose } = p;
  const [tab, setTabState] = useState<Tab>(lastTab);
  const setTab = (x: Tab) => { lastTab = x; setTabState(x); };
  const go = (fn: () => void) => () => { fn(); onClose(); };
  const L: React.FC<{ to: string; children: React.ReactNode; className?: string }> = ({ to, children, className = '' }) => (
    <Link role="menuitem" to={to} onClick={onClose} className={`${item} ${className}`}>{children}</Link>
  );
  const onKeyTabs = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex((x) => x.id === tab);
    const next = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i + TABS.length - 1) % TABS.length] : null;
    if (next) { e.preventDefault(); setTab(next.id); document.getElementById(`acct-tab-${next.id}`)?.focus(); }
  };

  return (
    <div className="absolute right-0 mt-2 w-[min(21rem,calc(100vw-1rem))] max-h-[calc(100dvh-4.5rem)] overflow-y-auto bg-gray-900 rounded-2xl shadow-2xl z-50 border border-[#d4af37]/30 p-3" role="menu" aria-label="Account">
      <button type="button" onClick={go(() => p.onViewProfile(user))} className="block w-full text-left rounded-[14px] focus-visible:ring-2 focus-visible:ring-brand-accent outline-none" aria-label="Open my profile">
        <MemberCard user={user} admin={p.isAdmin} />
      </button>

      <div role="tablist" aria-label="Account sections" className="mt-3 grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/40 border border-white/5" onKeyDown={onKeyTabs}>
        {TABS.map((x) => (
          <button key={x.id} id={`acct-tab-${x.id}`} role="tab" aria-selected={tab === x.id} aria-controls="acct-panel" tabIndex={tab === x.id ? 0 : -1} onClick={() => setTab(x.id)}
            className={`relative py-1.5 rounded-lg text-xs font-bold transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${tab === x.id ? 'btn-gold-3d' : 'text-gray-400 hover:text-white'}`}>
            {x.label}
            {x.id === 'account' && p.inboxCount > 0 && tab !== 'account' && <span className="absolute top-0.5 right-1 w-1.5 h-1.5 rounded-full bg-brand-accent" aria-label="New messages" />}
          </button>
        ))}
      </div>

      <div id="acct-panel" role="tabpanel" aria-labelledby={`acct-tab-${tab}`} className="mt-2 min-h-[12rem]">
        {tab === 'following' && <FollowingTab userId={user.id} favoriteCount={p.favoriteCount} onClose={onClose} />}

        {tab === 'profile' && (
          <div>
            <button role="menuitem" className={item} onClick={go(() => p.onViewProfile(user))}>{t('menu.myProfile')}</button>
            {!ownsFirm && <L to="/resume">{t('menu.resume')}</L>}
            <button role="menuitem" className={item} onClick={go(p.onDashboardClick)}>{t('menu.myApplications')}</button>
            <L to="/my-jobs">Jobs, matches &amp; alerts</L>
            <L to="/talent-invites">Recruiter invitations</L>
            <p className={group}>Career</p>
            <L to="/pdh">{t('menu.pdh')}</L>
            <L to="/mentorship">{t('menu.mentorship')}</L>
            <L to="/for/for-surveyors">{t('menu.portals')}</L>
          </div>
        )}

        {tab === 'company' && (
          <div>
            {ownsFirm ? (
              <>
                <L to="/org" className="text-emerald-300">{t('menu.myFirm')}</L>
                <L to="/post-job">{t('menu.postJob')}</L>
              </>
            ) : (
              <>
                <L to="/list" className="text-brand-accent font-bold">{t('menu.listFirm')}</L>
                <L to="/org">Company workspace</L>
              </>
            )}
            {(ownsFirm || p.isAdmin) && <L to="/talent">{t('menu.talent')}</L>}
            {(user.partnerOrgs || []).some((o) => o.kind === 'recruiter') && <L to="/studio/recruiter" className="text-[#e8c766] font-bold">Recruiter Studio</L>}
            {(user.partnerOrgs || []).some((o) => o.kind === 'vendor') && <L to="/studio/vendor" className="text-[#e8c766] font-bold">Vendor Studio</L>}
            <p className={group}>Tools</p>
            <L to="/pinproof">{t('menu.pinproof')}</L>
            <L to="/boundary-ai">{t('menu.boundaryAi')}</L>
          </div>
        )}

        {tab === 'account' && (
          <div>
            <L to="/inbox">{t('menu.inbox')}{p.inboxCount > 0 && <span className="text-xs font-black text-black bg-brand-accent rounded-full px-1.5 tabular-nums">{p.inboxCount}</span>}</L>
            <L to="/my-requests">My survey requests</L>
            <ExchangeSummary variant="menu" className={item} onNavigate={onClose} />
            <NotifyToggle variant="menu" label={ownsFirm ? 'Notify me about jobs, leads & applicants' : 'Notify me about my requests & applications'} />
            <button role="menuitem" onClick={go(p.onEnableMarvin)} className={`${item} justify-start gap-2 text-brand-accent`}><MarvinIcon className="w-4 h-4" /> {t('menu.askMarvin')}</button>
            {p.onInstallApp && <button role="menuitem" onClick={go(p.onInstallApp)} className={`${item} text-emerald-300`}>{t('menu.installApp')}</button>}
            {p.isAdmin && <button role="menuitem" onClick={go(p.onAdminClick)} className={`${item} font-bold text-red-300`}>{t('menu.admin')}</button>}
            {p.realIsAdmin && (
              <div className="mt-2 pt-2 border-t border-white/10">
                <p className={group}>View as</p>
                <div className="px-2 grid grid-cols-2 gap-1.5">
                  {VIEW_ROLES.map((r) => (
                    <button key={r.key} type="button" role="menuitemradio" aria-checked={p.viewAsRole?.key === r.key} onClick={() => viewAs.set(r.key)}
                      className={`min-h-[34px] px-2 rounded-lg text-xs font-bold border transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${p.viewAsRole?.key === r.key ? 'btn-gold-3d border-transparent' : 'border-[#d4af37]/30 text-[#e9d58a] hover:bg-[#d4af37]/10'}`}>
                      View as {r.label}
                    </button>
                  ))}
                  <button type="button" role="menuitemradio" aria-checked={!p.viewAsRole} onClick={() => viewAs.set(null)}
                    className={`min-h-[34px] px-2 rounded-lg text-xs font-bold border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${!p.viewAsRole ? 'btn-gold-3d border-transparent' : 'border-red-400/40 text-red-200 hover:bg-red-500/10'}`}>
                    {p.viewAsRole ? 'Back to Admin' : 'Admin (you)'}
                  </button>
                </div>
                <p className="px-3 mt-1.5 text-xs text-gray-400">Changes what this tab shows. Your admin access on the server is unchanged.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const FollowingTab: React.FC<{ userId: string; favoriteCount: number; onClose: () => void }> = ({ userId, favoriteCount, onClose }) => {
  const [list, setList] = useState<Followed[] | null>(followingCache?.userId === userId ? followingCache.list : null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api<{ following: Followed[] }>('/api/me/following')
      .then((r) => { followingCache = { userId, list: r.following }; if (live) setList(r.following); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [userId]);
  return (
    <div>
      <Link role="menuitem" to="/my-favorites" onClick={onClose} className={item}>Saved{favoriteCount > 0 && <span className="text-xs text-brand-accent font-bold">{favoriteCount}</span>}</Link>
      <p className={group}>People</p>
      {error && !list ? <p className="px-3 py-2 text-xs text-red-300">Couldn't load: {error}</p>
        : !list ? <div className="px-3 space-y-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-9 rounded-lg bg-white/5 animate-pulse" />)}</div>
        : !list.length ? <p className="px-3 py-2 text-xs text-gray-400">You're not following anyone yet. Follow members from their profile to see them here.</p>
        : (
          <ul className="max-h-60 overflow-y-auto">
            {list.map((f) => (
              <li key={f.userId}>
                <Link role="menuitem" to={`/?profile=${encodeURIComponent(f.username || f.slug)}`} onClick={onClose} className={`${item} justify-start gap-2.5`}>
                  <img src={f.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover bg-gray-700 shrink-0" />
                  <span className="min-w-0"><span className="block truncate font-semibold">{f.name}</span><span className="block truncate text-xs text-gray-400">@{f.username}{f.userType ? ` · ${f.userType === 'client' ? 'Property owner' : f.userType}` : ''}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
};
