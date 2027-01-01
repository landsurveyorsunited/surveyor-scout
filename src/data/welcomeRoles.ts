/**
 * Role welcome links: www.surveyorscout.com/welcome/<role> (own social preview, served by ops/lp-site.mjs),
 * plus /#<role> and ?welcome=<role> (generic preview). Each opens the golden welcome sheet for that role.
 * Plain data so both the app and the Vercel middleware can import it.
 */
export type WelcomeRole = 'public' | 'surveyor' | 'firm' | 'employment';

export const WELCOME_ROLES: Record<WelcomeRole, {
  /** The sign-up role it preselects (src/services/door.ts). */
  userType: 'client' | 'Land Surveyor' | 'Company Owner / Manager' | 'Seeking Employment';
  /** Where the app opens behind the sheet. */
  start: string;
  share: { title: string; description: string; image: string };
  sheet: { eyebrow: string; headline: string; body: string; cta: string; to: string };
}> = {
  public: {
    userType: 'client',
    start: '/',
    share: { title: 'Need a land survey? · Surveyor Scout', description: 'Find licensed land surveyors who cover your property, compare firms and request quotes.', image: '/icons/og-public.png' },
    sheet: { eyebrow: 'Welcome', headline: "Let's find your surveyor", body: 'Type the property address to see licensed firms that cover it.', cta: 'Find a surveyor', to: '/find' },
  },
  surveyor: {
    userType: 'Land Surveyor',
    start: '/find?as=surveyor',
    share: { title: 'For land surveyors · Surveyor Scout', description: 'Show where you work, build a résumé and get found by surveying firms.', image: '/icons/og-surveyor.png' },
    sheet: { eyebrow: 'Welcome, surveyor', headline: 'Your place in the profession', body: 'Join your firm’s crew, build your résumé and see who’s hiring.', cta: 'Build your résumé', to: '/resume' },
  },
  firm: {
    userType: 'Company Owner / Manager',
    start: '/',
    share: { title: 'Put your firm on the map · Surveyor Scout', description: 'Claim your surveying firm’s listing, post jobs and get survey requests from property owners.', image: '/icons/og-firm.png' },
    sheet: { eyebrow: 'Welcome, firm owner', headline: 'Put your firm on the map', body: 'Your firm may already be listed. Claim it, post jobs and get survey requests.', cta: 'Claim or list your firm', to: '/list' },
  },
  employment: {
    userType: 'Seeking Employment',
    start: '/jobs',
    share: { title: 'Find your next surveying job · Surveyor Scout', description: 'Surveying openings near you, and a résumé firms can find.', image: '/icons/og-employment.png' },
    sheet: { eyebrow: 'Welcome', headline: 'Your next surveying job', body: 'Browse openings near you and build a résumé firms can find.', cta: 'Browse jobs', to: '/jobs' },
  },
};

export const isWelcomeRole = (v: string): v is WelcomeRole => Object.prototype.hasOwnProperty.call(WELCOME_ROLES, v);

/** Which welcome role a URL asks for: /welcome/<role>, ?welcome=<role> or #<role>. */
export function welcomeRoleFrom(pathname: string, search: string, hash: string): WelcomeRole | null {
  const cands = [
    pathname.match(/^\/welcome\/([a-z]+)\/?$/i)?.[1],
    new URLSearchParams(search).get('welcome'),
    hash.match(/^#([a-z]+)$/i)?.[1],
  ];
  for (const c of cands) { const v = (c || '').toLowerCase(); if (isWelcomeRole(v)) return v; }
  return null;
}
