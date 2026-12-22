/**
 * Runtime settings an admin manages in the dashboard (Admin → API keys).
 * The Google Maps key set there overrides the default in env.js; until it loads,
 * and if the server has none, the env.js value is used.
 *
 * The same /api/config response carries the corner button setting:
 *   cornerButtonMode: 'websim' | 'hidden' | 'passport'  (server default 'passport')
 *   passportUrl:      https URL for the Data Reef Passport button, or null
 */
const env = () => ((globalThis as any).__ENV__ ||= {});

export type CornerButtonMode = 'websim' | 'hidden' | 'passport';
export interface CornerConfig { mode: CornerButtonMode; passportUrl: string | null }

// Until the published config arrives, leave websim's button alone.
let corner: CornerConfig = { mode: 'websim', passportUrl: null };
const listeners = new Set<(c: CornerConfig) => void>();

export const getCornerConfig = (): CornerConfig => corner;

/** Passport mode only takes effect once a Passport destination exists. */
export const effectiveCornerMode = (c: CornerConfig = corner): CornerButtonMode =>
  c.mode === 'passport' && !c.passportUrl ? 'websim' : c.mode;

export const setCornerConfig = (mode: unknown, passportUrl: unknown) => {
  corner = {
    mode: mode === 'websim' || mode === 'hidden' || mode === 'passport' ? mode : 'websim',
    passportUrl: typeof passportUrl === 'string' && /^https:\/\//i.test(passportUrl) ? passportUrl : null,
  };
  listeners.forEach((fn) => fn(corner));
};

export const onCornerConfig = (fn: (c: CornerConfig) => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};

export const configReady: Promise<void> = fetch('/api/config', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((c) => {
    if (c?.mapsKey) env().VITE_GOOGLE_MAPS_API_KEY = c.mapsKey;
    if (c) setCornerConfig(c.cornerButtonMode, c.passportUrl);
    if (typeof c?.profileBase === 'string' && /^https:\/\//.test(c.profileBase)) profileBase = c.profileBase;
  })
  .catch(() => {});

/** The public profile domain (Admin → API keys); firm links use <domain>/surveyor/<slug> once it is set. */
let profileBase: string | null = null;
export const getProfileBase = (): string | null => profileBase;

export const getMapsKey = (): string => env().VITE_GOOGLE_MAPS_API_KEY || '';
