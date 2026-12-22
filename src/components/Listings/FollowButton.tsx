import React, { useEffect, useState } from 'react';
import { UserPlus, UserCheck } from 'lucide-react';
import type { User } from '../../types.ts';
import { listingService, type FollowStats } from '../../services/listingService.ts';
import { useToast } from '../../hooks/useToast.ts';

/** Follow / Following toggle for a member. */
export const FollowButton: React.FC<{
  userId: string; initial: boolean; user: User | null; onSignIn: () => void; onChange?: (s: FollowStats) => void; className?: string;
}> = ({ userId, initial, user, onSignIn, onChange, className = '' }) => {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();
  useEffect(() => setOn(initial), [initial]);

  const toggle = async () => {
    if (!user) { onSignIn(); return; }
    setBusy(true);
    try {
      const s = await listingService.follow(userId, !on);
      setOn(s.isFollowing);
      onChange?.(s);
    } catch (e: any) { showToast(e.message || 'Could not update.', 'error'); }
    finally { setBusy(false); }
  };

  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={on}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold border transition-colors disabled:opacity-60 ${
        on ? 'bg-gray-800 border-gray-600 text-white hover:border-red-400 hover:text-red-200' : 'bg-brand-accent border-brand-accent text-black hover:brightness-110'} ${className}`}>
      {on ? <UserCheck size={15} /> : <UserPlus size={15} />} {on ? 'Following' : 'Follow'}
    </button>
  );
};
