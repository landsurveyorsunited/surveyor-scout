import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Company, User } from '../../types.ts';
import { btnPrimary } from '../Org/ui.tsx';
import { SavedJobs, Searches } from '../Seeker/SeekerHub.tsx';
import { useWatchlist } from '../../services/watchlist.ts';
import { SavedFirms, listedFavorites } from './SavedFirms.tsx';
import { SavedItems, SavedEvents, useMyEvents } from './SavedOther.tsx';

const TABS = [['firms', 'Firms'], ['jobs', 'Jobs'], ['marketplace', 'Marketplace'], ['events', 'Events'], ['searches', 'Searches']] as const;
type Tab = typeof TABS[number][0];

interface Props {
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  companies: Company[];
  directoryLoaded: boolean;
  favoriteIds: string[];
  toggleFavorite: (id: string) => void;
}

/** Everything a person saved across Surveyor Scout, one tab per kind. */
export const SavedPage: React.FC<Props> = ({ user, authLoading, onSignIn, companies, directoryLoaded, favoriteIds, toggleFavorite }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(window.location.hash ? location.search : window.location.search);
  const asked = params.get('tab');
  const tab = (TABS.some(([t]) => t === asked) ? asked : 'firms') as Tab;
  const items = useWatchlist();
  const events = useMyEvents(user?.id);
  const firmCount = listedFavorites(favoriteIds, companies, directoryLoaded).listed.length;
  const counts: Partial<Record<Tab, number>> = { firms: firmCount, marketplace: items.length, events: events.length };
  const go = (t: Tab) => navigate(t === 'firms' ? '/my-favorites' : `/my-favorites?tab=${t}`, { replace: true });

  const onKey = (e: React.KeyboardEvent) => {
    const i = TABS.findIndex(([t]) => t === tab);
    const next = e.key === 'ArrowRight' ? TABS[(i + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(i - 1 + TABS.length) % TABS.length] : null;
    if (next) { e.preventDefault(); go(next[0]); document.getElementById(`saved-tab-${next[0]}`)?.focus(); }
  };

  const signInFirst = (what: string) => (
    <div className="py-10 text-center max-w-sm mx-auto">
      <p className="text-sm text-gray-300 mb-4">Sign in to see your saved {what}. They're kept on your account, so they follow you to every device.</p>
      <button onClick={onSignIn} className={btnPrimary} disabled={authLoading}>Sign in</button>
    </div>
  );

  return (
    <div className="w-full h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 py-6 pb-28">
        <h1 className="text-2xl font-black text-white">Saved</h1>
        <div role="tablist" aria-label="Saved" className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-700" onKeyDown={onKey}>
          {TABS.map(([id, label]) => (
            <button key={id} id={`saved-tab-${id}`} role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} aria-controls="saved-panel" onClick={() => go(id)}
              className={`shrink-0 min-h-[44px] md:min-h-0 px-3 py-2 text-sm font-bold border-b-2 -mb-px focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${tab === id ? 'border-brand-accent text-white' : 'border-transparent text-gray-400 hover:text-white'}`}>
              {label}{!!counts[id] && <span className={`ml-1.5 text-xs tabular-nums ${tab === id ? 'text-brand-accent' : ''}`}>{counts[id]}</span>}
            </button>
          ))}
        </div>
        <div id="saved-panel" role="tabpanel" aria-labelledby={`saved-tab-${tab}`} className="pt-5">
          {tab === 'firms' && <SavedFirms companies={companies} directoryLoaded={directoryLoaded} favoriteIds={favoriteIds} toggleFavorite={toggleFavorite} onSignIn={onSignIn} />}
          {tab === 'jobs' && (user ? <SavedJobs /> : signInFirst('jobs'))}
          {tab === 'marketplace' && <SavedItems items={items} />}
          {tab === 'events' && (user ? <SavedEvents events={events} userId={user.id} /> : signInFirst('events'))}
          {tab === 'searches' && (user ? <Searches /> : signInFirst('job searches'))}
        </div>
      </div>
    </div>
  );
};
