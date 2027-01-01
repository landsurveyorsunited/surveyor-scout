import { WELCOME_ROLES, welcomeRoleFrom, type WelcomeRole } from '../data/welcomeRoles.ts';
import { rememberRole } from './door.ts';
import { getProfileBase } from './appConfig.ts';

/** Same as SITE in lpBlocks.ts, kept here so startup doesn't load that module. */
const SITE = 'https://www.surveyorscout.com';

let pending: WelcomeRole | null = null;
const SEEN = 'scoutWelcomeSeen:';

/**
 * Runs before the router starts. Turns a welcome link into a normal app address (the hash router would
 * read #firm as a page called "firm"), preselects the role for sign-up and queues the welcome sheet.
 */
export function takeWelcomeLink() {
  const { pathname, search, hash } = window.location;
  const role = welcomeRoleFrom(pathname, search, hash);
  if (!role) return;
  rememberRole(WELCOME_ROLES[role].userType);
  const sp = new URLSearchParams(search);
  sp.delete('welcome');
  const rest = sp.toString();
  const path = /^\/welcome\//i.test(pathname) ? '/' : pathname;
  const keepHash = hash && !/^#[a-z]+$/i.test(hash) && hash !== '#/';
  window.history.replaceState(null, '', `${path}${rest ? `?${rest}` : ''}${keepHash ? hash : `#${WELCOME_ROLES[role].start}`}`);
  try { if (sessionStorage.getItem(SEEN + role)) return; } catch { /* private mode */ }
  pending = role;
}

/** The sheet to show on this load, once. */
export function pendingWelcome(): WelcomeRole | null { return pending; }

export function markWelcomeSeen(role: WelcomeRole) {
  pending = null;
  try { sessionStorage.setItem(SEEN + role, '1'); } catch { /* private mode */ }
}

/** The link to share: always the crawlable site, where each role has its own preview. */
export function welcomeShareUrl(role: WelcomeRole): string {
  return `${(getProfileBase() || SITE).replace(/\/+$/, '')}/welcome/${role}`;
}

/** Phone share sheet when there is one, otherwise copy. Resolves to what happened. */
export async function shareWelcome(role: WelcomeRole): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const url = welcomeShareUrl(role);
  const { title, description } = WELCOME_ROLES[role].share;
  const phone = window.matchMedia?.('(pointer: coarse)').matches;
  if (phone && typeof navigator.share === 'function') {
    try { await navigator.share({ title, text: description, url }); return 'shared'; }
    catch (e: any) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}
