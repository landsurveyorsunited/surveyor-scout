import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ResumeStudio, ResumeDocument } from './ProfileResume.tsx';
import { User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { useResume } from '../../hooks/useResume.ts';
import { profileGaps } from '../../utils/profileCompleteness.ts';
import { profileShareLink } from '../../utils/scoutRoutes.ts';
import { useToast } from '../../hooks/useToast.ts';
import { Page, Card, btnPrimary, btnGhost } from './Page.tsx';
import { MessageDialog } from './MessageDialog.tsx';
import { CheckBadgeIcon, MapPinIcon, SendIcon } from '../icons.tsx';
import { FollowButton } from '../Listings/FollowButton.tsx';
import { MarketCard } from '../MarketCard.tsx';
import { listingService, listingAsMarketItem, type Listing } from '../../services/listingService.ts';

interface Profile {
  userId: string; username: string; name: string; avatarUrl: string; isVerified: boolean;
  viewer: 'self' | 'employer' | 'public'; canMessage: boolean;
  sections: Record<string, boolean>;
  headline?: string; city?: string; state?: string; experienceYears?: number; lookingFor?: string; openToWork?: boolean;
  summary?: string;
  experience?: { title: string; company: string; location: string; start: string; end: string; details: string }[];
  licenses?: { type: string; state: string; expiry: string; verified: boolean; number?: string }[];
  skills?: string[]; equipment?: string[]; software?: string[]; certifications?: string[];
  education?: { school: string; degree: string; year: string }[];
  email?: string; phone?: string;
  credentials?: string; links?: string[];
  projects?: { name: string; client: string; type: string; size: string }[];
  publications?: string[];
  template?: string; theme?: { accent?: string; dense?: boolean; hide?: string[] };
  limited?: boolean; followers: number; following: number; isFollowing: boolean;
}

const H: React.FC<{ children: React.ReactNode }> = ({ children }) => <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">{children}</h2>;
const Chips: React.FC<{ items?: string[] }> = ({ items }) => items && items.length ? (
  <div className="flex flex-wrap gap-1.5">{items.map((s) => <span key={s} className="px-2 py-0.5 rounded-full bg-gray-800 text-gray-200 text-xs">{s}</span>)}</div>
) : null;

/** A member's profile, built from their résumé and filtered by who is looking. */
export const ProfilePage: React.FC<{ username: string; user: User | null; onSignIn?: () => void }> = ({ username, user, onSignIn = () => {} }) => {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');
  const [messaging, setMessaging] = useState(false);
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [resume] = useResume();
  const { showToast } = useToast();
  // ?resume=<template> (from a shared résumé link) opens the Résumé side.
  const location = useLocation();
  const linkTemplate = new URLSearchParams(location.search).get('resume') || new URLSearchParams(window.location.search).get('resume');
  const [tab, setTab] = useState<'profile' | 'resume'>(linkTemplate ? 'resume' : 'profile');

  useEffect(() => {
    let active = true;
    setProfile(null); setError('');
    // Give a just-edited résumé a moment to reach the server before reading it back.
    const t = setTimeout(() => {
      api<{ profile: Profile }>(`/api/profiles/${encodeURIComponent(username)}`)
        .then((r) => active && setProfile(r.profile))
        .catch((e) => active && setError(e?.message || 'Could not load this profile.'));
    }, 300);
    listingService.list({ seller: username }).then((l) => active && setListings(l)).catch(() => active && setListings([]));
    return () => { active = false; clearTimeout(t); };
  }, [username, user?.id]);

  if (error) return <div className="m-auto p-8 text-center max-w-sm"><p className="text-sm text-gray-300">{error}</p></div>;
  if (!profile) return <div className="m-auto p-8 text-sm text-gray-400" role="status">Loading…</div>;

  const p = profile;
  const self = p.viewer === 'self';
  const gaps = self ? profileGaps(resume) : null;
  const where = [p.city, p.state].filter(Boolean).join(', ');
  const tools = [...(p.equipment || []), ...(p.software || [])];
  // Mine: everything but removed, live ones first. Others: what the server allowed us to see.
  const order = ['active', 'draft', 'expired', 'sold'];
  const forSale = (listings || []).filter((l) => order.includes(l.status)).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));

  return (
    <Page title="" actions={
      <>
        {self && <Link to="/resume" className={btnGhost}>Edit résumé</Link>}
        {self && <Link to="/my-jobs?tab=preferences" className={btnGhost}>Set job preferences</Link>}
        {tab === 'profile' && <button className={btnGhost} onClick={async () => { try { await navigator.clipboard.writeText(profileShareLink(p.username)); showToast('Profile link copied.', 'success'); } catch { /* ignore */ } }}>Copy link</button>}
        {!self && <FollowButton userId={p.userId} initial={p.isFollowing} user={user} onSignIn={onSignIn}
          onChange={(s) => setProfile((cur) => cur && { ...cur, followers: s.followers, isFollowing: s.isFollowing })} />}
        {p.canMessage && <button className={btnPrimary} onClick={() => setMessaging(true)}><SendIcon className="w-4 h-4" /> Message</button>}
      </>
    }>
      <div className="space-y-4 -mt-4">
        <div className="flex items-start gap-4">
          <img src={p.avatarUrl} alt="" className="w-16 h-16 rounded-full bg-gray-700 object-cover shrink-0" />
          <div className="min-w-0">
            <h1 className="text-2xl font-black text-white flex items-center gap-1.5 flex-wrap">
              {p.name}
              {p.isVerified && <CheckBadgeIcon className="w-5 h-5 text-brand-accent" aria-label="Verified" />}
              {p.openToWork && <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Open to work</span>}
            </h1>
            {p.headline && <p className="text-brand-accent font-semibold">{p.headline}</p>}
            <p className="text-sm text-gray-400 flex items-center gap-1 flex-wrap mt-0.5">
              {where && <><MapPinIcon className="w-3.5 h-3.5" />{where}</>}
              {!!p.experienceYears && <span>{where && '· '}{p.experienceYears} yrs experience</span>}
            </p>
            {p.lookingFor && <p className="text-sm text-gray-300 mt-1"><span className="text-gray-400">Looking for:</span> {p.lookingFor}</p>}
            <p className="text-sm text-gray-400 mt-1 tabular-nums">
              <span className="font-bold text-white">{p.followers}</span> follower{p.followers === 1 ? '' : 's'} · <span className="font-bold text-white">{p.following}</span> following
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-gray-700 overflow-hidden" role="tablist" aria-label="Profile view">
          {([['profile', 'Profile'], ['resume', 'Résumé']] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`px-4 py-2 text-sm font-bold ${tab === k ? 'bg-brand-accent text-black' : 'bg-gray-900 text-gray-300 hover:text-white'}`}>{label}</button>
          ))}
        </div>

        {tab === 'resume' && (self ? <ResumeStudio username={p.username} /> : <ResumeDocument profile={p} template={linkTemplate} />)}

        {tab === 'profile' && <>
        {self && gaps && gaps.prompts.length > 0 && (
          <Card>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-gray-800 overflow-hidden"><div className="h-full bg-brand-accent" style={{ width: `${Math.round((gaps.done / gaps.total) * 100)}%` }} /></div>
              <span className="text-xs text-gray-400 tabular-nums">{gaps.done}/{gaps.total}</span>
            </div>
            <p className="text-sm text-gray-200 mt-2">{gaps.prompts[0]} <Link to="/resume" className="text-brand-accent font-bold">Edit</Link></p>
          </Card>
        )}
        {self && <p className="text-xs text-gray-400">You see every section. Each one's audience is set on your résumé.</p>}

        {forSale.length > 0 && (
          <Card title={self ? 'My listings' : 'For sale'} right={self ? <Link to="/marketplace?sell=1" className="text-sm font-bold text-brand-accent">+ Sell an item</Link> : undefined}>
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {forSale.map((l) => <li key={l.id}><MarketCard item={listingAsMarketItem(l)} /></li>)}
            </ul>
          </Card>
        )}
        {self && listings && !listings.length && (
          <Card title="For sale"><p className="text-sm text-gray-300">Selling gear? <Link to="/marketplace?sell=1" className="text-brand-accent font-bold">List an item</Link> and it shows here for your followers.</p></Card>
        )}
        {p.limited && !forSale.length && !self && <p className="text-sm text-gray-400">This member's résumé is private.</p>}

        {p.summary && <Card><H>Summary</H><p className="text-sm text-gray-200 whitespace-pre-wrap">{p.summary}</p></Card>}

        {p.licenses && p.licenses.length > 0 && (
          <Card>
            <H>Licenses</H>
            <ul className="space-y-1.5">
              {p.licenses.map((l, i) => (
                <li key={i} className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-white">{[l.type, l.state].filter(Boolean).join(' · ')}</span>
                  {l.number && <span className="text-gray-400">#{l.number}</span>}
                  {l.expiry && <span className="text-xs text-gray-400">exp. {l.expiry}</span>}
                  {l.verified && <span className="text-xs font-bold text-emerald-400">✓ Verified</span>}
                </li>
              ))}
            </ul>
          </Card>
        )}

        {p.experience && p.experience.length > 0 && (
          <Card>
            <H>Experience</H>
            <div className="space-y-4">
              {p.experience.map((j, i) => (
                <div key={i}>
                  <div className="flex justify-between gap-2">
                    <p className="font-bold text-white">{j.title}{j.company && <span className="text-gray-300 font-semibold"> — {j.company}</span>}</p>
                    <p className="text-xs text-gray-400 shrink-0">{[j.start, j.end || (j.start ? 'Present' : '')].filter(Boolean).join(' – ')}</p>
                  </div>
                  {j.location && <p className="text-xs text-gray-400">{j.location}</p>}
                  {j.details && <p className="text-sm text-gray-300 whitespace-pre-wrap mt-1">{j.details}</p>}
                </div>
              ))}
            </div>
          </Card>
        )}

        {(p.skills?.length || tools.length || p.certifications?.length) ? (
          <Card>
            <div className="space-y-3">
              {!!p.skills?.length && <div><H>Skills</H><Chips items={p.skills} /></div>}
              {tools.length > 0 && <div><H>Equipment & software</H><Chips items={tools} /></div>}
              {!!p.certifications?.length && <div><H>Certifications</H><Chips items={p.certifications} /></div>}
            </div>
          </Card>
        ) : null}

        {p.education && p.education.length > 0 && (
          <Card><H>Education</H>{p.education.map((e, i) => <p key={i} className="text-sm text-gray-200">{[e.degree, e.school, e.year].filter(Boolean).join(' · ')}</p>)}</Card>
        )}

        {(p.email || p.phone) && (
          <Card><H>Contact</H><p className="text-sm text-gray-200">{[p.email, p.phone].filter(Boolean).join(' · ')}</p></Card>
        )}
        </>}
      </div>

      {messaging && <MessageDialog toId={p.userId} toName={p.name} topic="A role at our firm" placeholder="Introduce yourself and what you have in mind." onClose={() => setMessaging(false)} />}
    </Page>
  );
};
