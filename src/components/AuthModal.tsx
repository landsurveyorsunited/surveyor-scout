import React, { useEffect, useState } from 'react';
import { XIcon } from './icons.tsx';
import { useAuth } from '../hooks/useAuth.ts';
import { UserType } from '../types.ts';
import { session } from '../services/session.ts';
import { useDialog } from '../hooks/useDialog.ts';
import { Link } from 'react-router-dom';
import { suggestedRole, hasSuggestedRole } from '../services/door.ts';
import { StateMultiSelect } from './Landing/StateSelect.tsx';
import { FIRM_ROLES } from '../data/onboarding.ts';
import { LsuSignIn } from './LsuSignIn.tsx';
import { OFF_WEBSIM, WEBSIM_APP } from '../services/authService.ts';
import { ShareRoleLink } from './Welcome/ShareRoleLink.tsx';
import type { WelcomeRole } from '../data/welcomeRoles.ts';

interface AuthModalProps {
  onClose: () => void;
  /** Why sign-in is needed, shown under the title. */
  reason?: string;
  /** The visitor just came back from Land Surveyors United's sign-in. */
  fromLsu?: boolean;
}

/** After sign-up: two or three first steps for the role picked. */
const NEXT: Record<string, { label: string; hint: string; to: string }[]> = {
  client: [
    { label: 'Find a surveyor', hint: 'Search by the property address', to: '/find' },
    { label: 'Track your requests', hint: 'Quotes and replies from firms', to: '/my-requests' },
  ],
  'Land Surveyor': [
    { label: 'Build your résumé', hint: 'Firms and recruiters can find you', to: '/resume' },
    { label: 'Join your firm\'s crew', hint: 'Show where you work', to: '/find?as=surveyor' },
    { label: 'Browse jobs', hint: 'Openings near you', to: '/jobs' },
  ],
  'Seeking Employment': [
    { label: 'Build your résumé', hint: 'Get found by firms that are hiring', to: '/resume' },
    { label: 'Browse jobs', hint: 'Openings near you', to: '/jobs' },
    { label: 'Your job search', hint: 'Applications and alerts', to: '/my-jobs' },
  ],
  'Company Owner / Manager': [
    { label: 'Claim or list your firm', hint: 'It may already be listed', to: '/list' },
    { label: 'Post a job', hint: 'Reach surveyors looking for work', to: '/post-job' },
    { label: 'Firm dashboard', hint: 'Leads, jobs and reviews', to: '/org' },
  ],
  Recruiter: [
    { label: 'Post a job', hint: 'For a client or your agency', to: '/post-job' },
    { label: 'Browse jobs', hint: 'See what firms are hiring for', to: '/jobs' },
  ],
};

/** The four doors at sign-up. "Looking for work" is a checkbox under the surveying one, not a role of its own. */
type Door = 'surveying' | 'owner' | 'recruiter' | 'client';
const DOORS: { value: Door; label: string; hint: string }[] = [
  { value: 'client', label: 'I need a survey', hint: 'Find and review surveyors' },
  { value: 'surveying', label: 'I work in surveying', hint: 'Licensed, in training, field or office' },
  { value: 'owner', label: 'I run a surveying firm', hint: 'Claim your listing, post jobs' },
  { value: 'recruiter', label: 'Recruiter', hint: 'Hire for surveying roles' },
];
/** Each door's shareable welcome link (/welcome/<role>). Recruiters have none. */
const DOOR_LINK: Partial<Record<Door, WelcomeRole>> = { client: 'public', surveying: 'surveyor', owner: 'firm' };
const doorFor = (t: UserType): Door => (t === 'Company Owner / Manager' ? 'owner' : t === 'Recruiter' ? 'recruiter' : t === 'client' ? 'client' : 'surveying');

const LEVELS: { value: string; label: string; licensed?: string }[] = [
  { value: 'PLS', label: 'Licensed surveyor (PLS / PS)', licensed: 'Licensed in' },
  { value: 'SIT', label: 'Surveyor in training (SIT / LSIT)', licensed: 'Certified in' },
  { value: 'field', label: 'Field crew or party chief' },
  { value: 'office', label: 'CAD or office tech' },
  { value: 'student', label: 'Student or new to surveying' },
];

const chip = (on: boolean) => `min-h-[36px] px-3 rounded-full border text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${on ? 'border-brand-accent bg-brand-accent/10 text-white font-semibold' : 'border-gray-700 text-gray-300 hover:border-gray-500'}`;

/**
 * Accounts are websim accounts. Signed-out visitors are told to sign in to
 * websim; signed-in visitors without a profile pick how they use the app once.
 */
export const AuthModal: React.FC<AuthModalProps> = ({ onClose, reason, fromLsu }) => {
  const dialogRef = useDialog(onClose);
  const { user, needsProfile, websimUsername, isLoading, completeProfile } = useAuth();
  const [name, setName] = useState('');
  const [firstDoor] = useState<Door>(() => doorFor(suggestedRole()));
  const [door, setDoor] = useState<Door>(firstDoor);
  // A path that picked the role (a first-screen door, a role page) shows just that one; the rest sit under "Something else?".
  const [showAllDoors, setShowAllDoors] = useState(() => !hasSuggestedRole());
  const [openToWork, setOpenToWork] = useState(() => suggestedRole() === 'Seeking Employment');
  const [level, setLevel] = useState('');
  const [licensedIn, setLicensedIn] = useState<string[]>([]);
  const [firmRole, setFirmRole] = useState('');
  const [where, setWhere] = useState('');
  // Set once this dialog finishes someone's sign-up, so it shows "what next" instead of closing.
  const [joinedAs, setJoinedAs] = useState<UserType | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    session.refresh();
  }, []);

  useEffect(() => {
    if (user && !joinedAs) onClose();
  }, [user, onClose, joinedAs]);

  useEffect(() => {
    if (websimUsername && !name) setName(websimUsername);
  }, [websimUsername]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    // People who only need a survey don't need a profile name; their websim name is used.
    const shownName = (door === 'client' ? name.trim() || websimUsername || '' : name.trim());
    if (!shownName) {
      setError('Please enter the name to show on your profile.');
      return;
    }
    const userType: UserType = door === 'owner' ? 'Company Owner / Manager' : door === 'recruiter' ? 'Recruiter' : door === 'client' ? 'client'
      : openToWork ? 'Seeking Employment' : 'Land Surveyor';
    const extra: Record<string, unknown> = {};
    if (door === 'surveying') {
      if (level) extra.credentialLevel = level;
      const lic = LEVELS.find((l) => l.value === level)?.licensed ? licensedIn : [];
      if (lic.length) { extra.licenseStates = lic; extra.licenseState = lic[0]; }
    }
    if (door === 'owner' && firmRole) extra.firmRole = firmRole;
    setSaving(true);
    setError('');
    try {
      setJoinedAs(userType);
      await completeProfile({ name: shownName, userType, ...extra });
    } catch (err: any) {
      setJoinedAs(null);
      setError(err.message || 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  // A homeowner who typed where the property is goes straight to the firms there.
  const next = (joinedAs && NEXT[joinedAs] || NEXT.client).map((n) => (joinedAs === 'client' && n.to === '/find' && where.trim()
    ? { ...n, label: `Surveyors near ${where.trim()}`, to: `/find?where=${encodeURIComponent(where.trim())}` } : n));
  const visibleDoors = showAllDoors ? [...DOORS].sort((a, b) => (a.value === firstDoor ? -1 : b.value === firstDoor ? 1 : 0)) : DOORS.filter((d) => d.value === door);
  const levelInfo = LEVELS.find((l) => l.value === level);

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" className="fixed inset-0 bg-black/80 backdrop-blur-sm flex justify-center items-end sm:items-center z-[100] sm:p-4" onClick={onClose}>
      <div
        className="bg-brand-secondary border border-white/10 rounded-t-2xl sm:rounded-2xl shadow-2xl w-full max-w-md p-6 relative max-h-[92dvh] overflow-y-auto overscroll-contain"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
      >
        <button onClick={onClose} aria-label="Close" className="absolute top-3 right-3 p-2 text-gray-400 hover:text-white rounded-full hover:bg-white/5">
          <XIcon className="w-5 h-5" />
        </button>

        {joinedAs && user ? (
          <div className="space-y-4 pr-6">
            <div>
              <h2 id="auth-title" className="text-lg font-bold text-white">You're all set, {user.name?.split(' ')[0] || 'welcome'}</h2>
              <p className="text-sm text-gray-300">Where would you like to start?</p>
            </div>
            <ul className="space-y-2">
              {next.map((n, i) => (
                <li key={n.to}>
                  <Link to={n.to} onClick={onClose}
                    className={`flex items-center justify-between gap-3 min-h-[44px] px-4 py-2.5 rounded-xl border focus-visible:ring-2 focus-visible:ring-brand-accent outline-none ${i === 0 ? 'bg-brand-accent text-black border-brand-accent hover:bg-orange-400' : 'border-gray-600 text-white hover:bg-white/5'}`}>
                    <span>
                      <span className="block text-sm font-bold">{n.label}</span>
                      <span className={`block text-xs ${i === 0 ? 'text-black/70' : 'text-gray-400'}`}>{n.hint}</span>
                    </span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>
            <button type="button" onClick={onClose} className="w-full min-h-[44px] text-sm text-gray-300 hover:text-white">Not now</button>
          </div>
        ) : isLoading ? (
          <p className="text-gray-400 text-sm py-8 text-center">Checking your account…</p>
        ) : needsProfile ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              {websimUsername && (
                <img src={`https://images.websim.com/avatar/${websimUsername}`} alt="" className="w-10 h-10 rounded-full bg-gray-800" />
              )}
              <div>
                <h2 id="auth-title" className="text-lg font-bold text-white">Welcome, @{websimUsername}</h2>
                <p className="text-xs text-gray-400">One quick step to set up your profile.</p>
              </div>
            </div>

            {door !== 'client' && <label className="block">
              <span className="text-xs font-semibold text-gray-300">Name on your profile</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                className="mt-1 w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-white focus:border-brand-accent focus:outline-none"
              />
            </label>}

            <fieldset>
              <legend className="text-xs font-semibold text-gray-300 mb-2">How will you use Surveyor Scout?</legend>
              <div className="space-y-1.5">
                {visibleDoors.map((r) => (
                  <div key={r.value} className="flex items-stretch gap-1">
                  <label
                    className={`flex-1 flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      door === r.value ? 'border-brand-accent bg-brand-accent/10' : 'border-gray-700 hover:border-gray-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name="door"
                      value={r.value}
                      checked={door === r.value}
                      onChange={() => setDoor(r.value)}
                      className="mt-1 accent-[#ff9900]"
                    />
                    <span>
                      <span className="block text-sm font-semibold text-white">{r.label}</span>
                      <span className="block text-xs text-gray-400">{r.hint}</span>
                    </span>
                  </label>
                  {DOOR_LINK[r.value] && <ShareRoleLink role={DOOR_LINK[r.value]!} />}
                  </div>
                ))}
              </div>
              {!showAllDoors && (
                <button type="button" onClick={() => setShowAllDoors(true)} className="mt-2 text-xs text-gray-300 underline hover:text-white">Something else?</button>
              )}
            </fieldset>

            {door === 'client' && (
              <label className="block">
                <span className="text-xs font-semibold text-gray-300">Where's the property? <span className="font-normal text-gray-400">(optional)</span></span>
                <input value={where} onChange={(e) => setWhere(e.target.value)} maxLength={120} placeholder="ZIP code, or city and state" autoComplete="postal-code"
                  className="mt-1 w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2.5 text-white focus:border-brand-accent focus:outline-none" />
              </label>
            )}

            {door === 'surveying' && (
              <div className="space-y-3">
                <fieldset>
                  <legend className="text-xs font-semibold text-gray-300 mb-2">Where are you in your career?</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {LEVELS.map((l) => (
                      <button key={l.value} type="button" aria-pressed={level === l.value} onClick={() => setLevel(level === l.value ? '' : l.value)} className={chip(level === l.value)}>{l.label}</button>
                    ))}
                  </div>
                </fieldset>
                {levelInfo?.licensed && (
                  <div>
                    <p className="text-xs font-semibold text-gray-300 mb-2">{levelInfo.licensed}</p>
                    <StateMultiSelect value={licensedIn} onChange={setLicensedIn} territories label={levelInfo.licensed} addLabel="Add a state" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm text-gray-200">
                    <input type="checkbox" className="accent-[#ff9900] w-4 h-4" checked={openToWork} onChange={(e) => setOpenToWork(e.target.checked)} />
                    I'm looking for work
                  </label>
                  <ShareRoleLink role="employment" />
                </div>
              </div>
            )}

            {door === 'owner' && (
              <fieldset>
                <legend className="text-xs font-semibold text-gray-300 mb-2">Your role at the firm</legend>
                <div className="flex flex-wrap gap-1.5">
                  {FIRM_ROLES.map((r) => (
                    <button key={r} type="button" aria-pressed={firmRole === r} onClick={() => setFirmRole(firmRole === r ? '' : r)} className={chip(firmRole === r)}>{r}</button>
                  ))}
                </div>
              </fieldset>
            )}

            {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-brand-accent text-black font-bold py-3 rounded-xl hover:bg-orange-400 disabled:opacity-60 transition-colors"
            >
              {saving ? 'Saving…' : 'Continue'}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1 pr-6">
              <h2 id="auth-title" className="text-lg font-bold text-white">{fromLsu ? 'Welcome back from Land Surveyors United' : 'Sign in'}</h2>
              <p className="text-sm text-gray-300">
                {fromLsu
                  ? 'One more step: Surveyor Scout saves your profile with your websim account. Sign in to websim, then come back to this tab.'
                  : reason || 'Sign in to claim your firm, post jobs, apply or leave a review.'}
              </p>
            </div>
            {OFF_WEBSIM ? (
              <>
                <p className="text-sm text-gray-400">Accounts live on Surveyor Scout's websim app. Continue there to sign in; you'll come back to this page's search or listing.</p>
                <a href={`${WEBSIM_APP}${window.location.search}`}
                  className="w-full inline-flex items-center justify-center min-h-[44px] bg-brand-accent text-black font-bold rounded-xl hover:bg-orange-400 transition-colors">
                  Continue to sign in
                </a>
              </>
            ) : <div className="flex gap-2">
              <a
                href="https://websim.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center min-h-[44px] text-center bg-brand-accent text-black font-bold rounded-xl hover:bg-orange-400 transition-colors"
              >
                Sign in with websim
              </a>
              <button
                type="button"
                onClick={() => session.refresh()}
                className="flex-1 min-h-[44px] bg-white/5 border border-white/15 text-white font-semibold rounded-xl hover:bg-white/10 transition-colors"
              >
                I've signed in
              </button>
            </div>}
            {!fromLsu && (
              <>
                <div className="h-px bg-white/10" aria-hidden="true" />
                <LsuSignIn secondary />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
