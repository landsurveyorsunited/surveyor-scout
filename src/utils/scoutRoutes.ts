import type { ViewMode } from '../types.ts';
import { getProfileBase } from '../services/appConfig.ts';

/** The ten role portals, each served at /for/<role>. */
export const PERSONAS = ['property-owners', 'land-surveyor-near-me', 'company-owners', 'job-seekers', 'recruiters', 'vendors',
    'company-managers', 'educators', 'state-government', 'for-surveyors'] as const;

const viewsByPath: Record<string, ViewMode> = {
    '/': 'property-search',
    '/find': 'property-search',
    '/my-requests': 'my-requests',
    '/directory': 'directory',
    '/privacy': 'privacy-policy',
    '/terms': 'terms-of-service',
    '/sitemap': 'sitemap',
    '/shortlist': 'shortlist',
    '/employer': 'org-dashboard', // the old employer dashboard is part of the company hub now
    '/list': 'onboarding',
    '/list-your-company': 'onboarding',
    '/org': 'org-dashboard',
    '/post-job': 'post-job',
    '/my-jobs': 'seeker-hub',
    '/admin': 'admin-dashboard',
    '/admin-dashboard': 'admin-dashboard',
    '/favorites': 'favorites',
    '/my-favorites': 'favorites',
    '/jobs': 'jobs',
    '/events': 'events',
    '/marketplace': 'marketplace',
    '/smarketplace': 'marketplace',
    // Signed-in career tools.
    '/resume': 'resume',
    '/resume-tailor': 'resume',
    '/pdh': 'pdh-tracking',
    '/talent': 'candidates',
    '/candidates': 'candidates',
    '/mentorship': 'mentorship',
    '/inbox': 'inbox',
    '/studio': 'studio',
    '/talent-invites': 'talent-invites',
    '/messages': 'inbox',
    // Signed-in tools.
    '/pinproof': 'pinproof',
    '/boundary-ai': 'boundary-analysis',
    '/boundary-analysis': 'boundary-analysis',
    // Role portals (/for/<role>).
    '/for/property-owners': 'property-owners',
    '/for/land-surveyor-near-me': 'land-surveyor-near-me',
    '/for/company-owners': 'company-owners',
    '/for/job-seekers': 'job-seekers',
    '/for/recruiters': 'recruiters',
    '/for/vendors': 'vendors',
    '/for/company-managers': 'company-managers',
    '/for/educators': 'educators',
    '/for/state-government': 'state-government',
    '/for/for-surveyors': 'for-surveyors',
};

export const pathsByView: Partial<Record<ViewMode, string>> = {
    directory: '/directory',
    'privacy-policy': '/privacy',
    'terms-of-service': '/terms',
    sitemap: '/sitemap',
    shortlist: '/shortlist',
    'employer-dashboard': '/employer',
    onboarding: '/list',
    'org-dashboard': '/org',
    'post-job': '/post-job',
    'seeker-hub': '/my-jobs',
    'property-search': '/find',
    'my-requests': '/my-requests',
    'admin-dashboard': '/admin',
    favorites: '/my-favorites',
    jobs: '/jobs',
    events: '/events',
    marketplace: '/marketplace',
    resume: '/resume',
    'pdh-tracking': '/pdh',
    candidates: '/talent',
    mentorship: '/mentorship',
    inbox: '/inbox',
    studio: '/studio',
    'talent-invites': '/talent-invites',
    pinproof: '/pinproof',
    'boundary-analysis': '/boundary-ai',
    'property-owners': '/for/property-owners',
    'land-surveyor-near-me': '/for/land-surveyor-near-me',
    'company-owners': '/for/company-owners',
    'job-seekers': '/for/job-seekers',
    'recruiters': '/for/recruiters',
    'vendors': '/for/vendors',
    'company-managers': '/for/company-managers',
    'educators': '/for/educators',
    'state-government': '/for/state-government',
    'for-surveyors': '/for/for-surveyors',
};

export function readScoutRoute(pathname: string, search: string): { viewMode: ViewMode; slug?: string } {
    const path = pathname.replace(/\/$/, '') || '/';
    const [, section, encodedSlug] = path.split('/');
    if (encodedSlug) {
        const detailViews: Record<string, ViewMode> = { surveyor: 'surveyor-profile', job: 'jobs', event: 'events', item: 'marketplace', admin: 'admin-dashboard', shortlist: 'shortlist', join: 'partner-program',
            studio: 'studio', recruiters: 'recruiter-page', vendors: 'vendor-page', tool: 'tool-page', lp: 'landing-page' };
        const viewMode = Object.hasOwn(detailViews, section) ? detailViews[section] : undefined;
        if (viewMode) {
            try {
                return { viewMode, slug: decodeURIComponent(encodedSlug) };
            } catch {
                return { viewMode, slug: encodedSlug };
            }
        }
    }

    const params = new URLSearchParams(search);
    const details = [
        { paths: ['/', '/directory'], param: 'company', viewMode: 'surveyor-profile' },
        { paths: ['/', '/jobs'], param: 'job', viewMode: 'jobs' },
        { paths: ['/', '/events'], param: 'event', viewMode: 'events' },
        { paths: ['/', '/marketplace'], param: 'item', viewMode: 'marketplace' },
        { paths: ['/'], param: 'profile', viewMode: 'profile' },
    ] as const;
    for (const detail of details) {
        const slug = params.get(detail.param);
        if (slug && detail.paths.some(candidate => candidate === path)) {
            return { viewMode: detail.viewMode, slug };
        }
    }

    // Websim notification links restore their destination through query parameters.
    const notificationViews: Record<string, ViewMode> = {
        employer: 'org-dashboard', jobs: 'jobs', inbox: 'inbox',
        events: 'events', mentorship: 'mentorship', list: 'onboarding', org: 'org-dashboard', seeker: 'seeker-hub', 'post-job': 'post-job', requests: 'my-requests', find: 'property-search', marketplace: 'marketplace',
    };
    const mode = params.get('mode') || '';
    if (path === '/' && /^studio-(recruiter|vendor)$/.test(mode)) return { viewMode: 'studio', slug: mode.slice(7) };
    if (path === '/' && /^join-(recruiters|vendors)$/.test(mode)) return { viewMode: 'partner-program', slug: mode.slice(5) };
    if (path === '/' && mode === 'talent-invites') return { viewMode: 'talent-invites' };
    if (path === '/' && Object.hasOwn(notificationViews, mode)) return { viewMode: notificationViews[mode] };

    return { viewMode: Object.hasOwn(viewsByPath, path) ? viewsByPath[path] : 'directory' };
}

export function scoutShareLink(kind: 'company' | 'job' | 'event' | 'item', slug: string): string {
    // Firms have one public URL on the profile domain; everything else stays in the app.
    const profileBase = kind === 'company' ? getProfileBase() : null;
    if (profileBase) return `${profileBase}/surveyor/${encodeURIComponent(slug)}`;
    const { hostname, pathname, origin } = window.location;
    const projectId = hostname.match(/^([a-z0-9]+)\.c\.websim\.com$/i)?.[1];
    const url = projectId ? new URL(`https://websim.com/p/${projectId}`) : new URL(pathname, origin);
    url.searchParams.set(kind, slug);
    return url.href;
}

/** Shareable link to a member's profile (built from their résumé). */
export function profileShareLink(username: string): string {
    const { hostname, pathname, origin } = window.location;
    const projectId = hostname.match(/^([a-z0-9]+)\.c\.websim\.com$/i)?.[1];
    const url = projectId ? new URL(`https://websim.com/p/${projectId}`) : new URL(pathname, origin);
    url.searchParams.set('profile', username);
    return url.href;
}

/** Stable public SEO address. Never derive a canonical from a preview, transient Websim host or query string. */
export const PUBLIC_SCOUT_ORIGIN = 'https://www.surveyorscout.com';
export function scoutCanonical(kind: 'company' | 'job' | 'event' | 'item', slug: string): string {
    const section = {company:'surveyor',job:'jobs',event:'event',item:'item'}[kind];
    return `${PUBLIC_SCOUT_ORIGIN}/${section}/${encodeURIComponent(slug)}`;
}
