import React, { useState } from 'react';
import { Rss, Check, Plus } from 'lucide-react';
import type { User } from '../../types.ts';
import { reader, useReader } from '../../services/readerService.ts';
import { useToast } from '../Toast.tsx';

/** RSS link plus a Follow toggle for one of the site's feeds. */
export const FeedActions: React.FC<{ feed: { id: string; path: string }; label: string; user: User | null; onSignIn: () => void; className?: string }> = ({
  feed, label, user, onSignIn, className = '',
}) => {
  const home = useReader(user?.id);
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const following = !!home?.feeds.some((f) => f.id === feed.id);
  const toggle = async () => {
    if (!user) { onSignIn(); return; }
    setBusy(true);
    try {
      if (following) await reader.unfollow(feed.id);
      else { await reader.follow({ feed: feed.id }); showToast(`Following ${label}. Read it under Watchlist → Feeds.`, 'success'); }
    } catch (e: any) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      <a href={feed.path} target="_blank" rel="noopener" title={`RSS feed: ${label}`} aria-label={`RSS feed for ${label}`}
        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#e8c766] hover:bg-[#d4af37]/10">
        <Rss className="w-4 h-4" />
      </a>
      <button type="button" onClick={toggle} disabled={busy || (!!user && !home)} aria-pressed={following}
        title={following ? `Unfollow ${label}` : `Follow ${label} in your feed reader`}
        className={`h-7 px-2 inline-flex items-center gap-1 rounded-md text-xs font-bold transition-colors disabled:opacity-50 ${
          following ? 'bg-[#d4af37] text-black' : 'border border-[#d4af37]/50 text-[#e8c766] hover:bg-[#d4af37]/10'}`}>
        {following ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}{following ? 'Following' : 'Follow feed'}
      </button>
    </span>
  );
};
