import React from 'react';

/**
 * Land Surveyors United's own sign-in options (Facebook, X, Google, Yahoo, LinkedIn, email), the same
 * ones on its Sign in and Sign up pages. Each opens LSU with a return link back here (?from=lsu).
 * LSU (a Ning network) can't tell another site who signed in, so this site still uses the websim
 * account for anything that needs one.
 */
const LSU = 'https://landsurveyorsunited.com/main/authorization';
const RETURN_TO = 'https://websim.com/p/h7eggk0pal4mop14xi4q/?mode=find&from=lsu';
export const lsuLink = (page: 'signIn' | 'signUp') => `${LSU}/${page}?target=${encodeURIComponent(RETURN_TO)}`;

const Svg: React.FC<{ d: string; fill: string }> = ({ d, fill }) => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill={fill} aria-hidden="true"><path d={d} /></svg>
);

const OPTIONS: { key: string; label: string; icon: React.ReactNode }[] = [
  { key: 'facebook', label: 'Facebook', icon: <Svg fill="#1877F2" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z" /> },
  { key: 'x', label: 'X', icon: <Svg fill="#fff" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" /> },
  { key: 'google', label: 'Google', icon: <Svg fill="#4285F4" d="M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z" /> },
  { key: 'yahoo', label: 'Yahoo', icon: <span className="w-5 h-5 shrink-0 grid place-items-center rounded bg-[#6001D2] text-white text-[12px] font-black leading-none" aria-hidden="true">Y!</span> },
  { key: 'linkedin', label: 'LinkedIn', icon: <Svg fill="#0A66C2" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /> },
  { key: 'email', label: 'Email', icon: <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg> },
];

export const LsuSignIn: React.FC<{ mode?: 'signIn' | 'signUp'; /** Inside Surveyor Scout's own sign-in: say plainly these don't sign you in here. */ secondary?: boolean }> = ({ mode = 'signIn', secondary }) => {
  const href = lsuLink(mode);
  return (
    <section aria-labelledby="lsu-title" className="space-y-2">
      <h3 id="lsu-title" className="text-sm font-bold text-white">{secondary ? 'Also on Land Surveyors United?' : mode === 'signIn' ? 'Sign in to Land Surveyors United' : 'Join Land Surveyors United'}</h3>
      {secondary && <p className="text-xs text-gray-400">These open the Land Surveyors United community. They don't sign you in to Surveyor Scout; use websim above for that.</p>}
      <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {OPTIONS.map((o) => (
          <li key={o.key}>
            <a href={href} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 min-h-[44px] px-3 rounded-xl border border-gray-600 text-sm font-semibold text-white hover:bg-white/5 hover:border-gray-400 focus-visible:ring-2 focus-visible:ring-brand-accent outline-none">
              {o.icon}<span className="truncate">{o.label}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-400">
        Opens landsurveyorsunited.com, which brings you back here when you're done.{' '}
        {mode === 'signIn'
          ? <>New? <a href={lsuLink('signUp')} target="_blank" rel="noopener noreferrer" className="underline text-brand-accent">Join over 21,000 land surveyors</a></>
          : <>Already a member? <a href={lsuLink('signIn')} target="_blank" rel="noopener noreferrer" className="underline text-brand-accent">Sign in</a></>}
      </p>
    </section>
  );
};
