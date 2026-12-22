import React from 'react';
import type { User } from '../../types.ts';

/** Member type shown on the card's badge. */
export function memberType(user: User, admin: boolean): { label: string; icon: React.ReactNode } {
  if (admin) return { label: 'Administrator', icon: <path d="M12 3l7 3v5c0 4.5-3 8.3-7 9.5C8 19.3 5 15.5 5 11V6l7-3z" /> };
  switch (user.userType) {
    case 'Land Surveyor':
    case 'surveyor':
      // Tripod and instrument.
      return { label: 'Land Surveyor', icon: <><rect x="9" y="3" width="6" height="5" rx="1" /><path d="M12 8v3M12 11l-5 9M12 11l5 9M12 11v9" /></> };
    case 'Company Owner / Manager':
      return { label: 'Company Owner', icon: <><path d="M4 20V8l8-4 8 4v12" /><path d="M9 20v-6h6v6" /></> };
    case 'Recruiter':
      return { label: 'Recruiter', icon: <><circle cx="10" cy="10" r="5" /><path d="M14 14l6 6" /></> };
    case 'Seeking Employment':
      return { label: 'Job Seeker', icon: <><rect x="4" y="8" width="16" height="11" rx="2" /><path d="M9 8V6a2 2 0 012-2h2a2 2 0 012 2v2" /></> };
    default:
      return { label: 'Property Owner', icon: <><path d="M4 11l8-6 8 6" /><path d="M6 10v9h12v-9" /></> };
  }
}

// A stable, card-style member number from the account id.
const memberNo = (id: string) => {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const n = String(h % 100000000).padStart(8, '0');
  return `${n.slice(0, 4)} ${n.slice(4)}`;
};

/** The member's card: gold lettering on a dark, contour-lined card, with a badge for their member type. */
export const MemberCard: React.FC<{ user: User; admin: boolean }> = ({ user, admin }) => {
  const type = memberType(user, admin);
  const since = user.createdAt && !Number.isNaN(Date.parse(user.createdAt)) ? new Date(user.createdAt).getFullYear() : null;
  return (
    <div className="member-card" aria-label={`Member card: ${user.name}, ${type.label}`}>
      <div className="relative flex items-start justify-between gap-2">
        <span className="gold-text text-xs font-black tracking-[0.28em]">SURVEYOR SCOUT</span>
        <span className="member-badge">
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{type.icon}</svg>
          {type.label}
        </span>
      </div>
      <div className="relative mt-3 flex items-center gap-3">
        <img src={user.avatarUrl} alt="" className="w-12 h-12 rounded-full object-cover bg-gray-800 ring-2 ring-[#d4af37]/70 shrink-0" />
        <div className="min-w-0">
          <p className="gold-text text-lg font-black leading-tight truncate">{user.name}</p>
          <p className="text-xs text-[#e9d58a]/60 truncate">@{user.slug}{user.isVerified ? ' · Verified' : ''}</p>
          {user.crew?.[0] && <p className="text-xs text-[#e9d58a]/80 truncate">Crew at {user.crew[0].name}</p>}
        </div>
      </div>
      <div className="relative mt-3 flex items-end justify-between text-xs uppercase tracking-[0.2em] text-[#e9d58a]/55">
        <span>Member no.<span className="block gold-text text-xs font-black tracking-[0.18em] tabular-nums">{memberNo(user.id)}</span></span>
        {since && <span className="text-right">Since<span className="block gold-text text-xs font-black">{since}</span></span>}
      </div>
    </div>
  );
};
