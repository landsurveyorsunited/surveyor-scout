import type { UserType } from '../types.ts';

/**
 * The role a visitor's path suggests: the first-screen door they chose ("Find a surveyor" /
 * "I'm a surveyor") or the role page they opened. Kept on this device so sign-up can preselect it.
 */
const KEY = 'scoutDoor';
const ROLES: UserType[] = ['Land Surveyor', 'Seeking Employment', 'Company Owner / Manager', 'Recruiter', 'client'];

export function rememberRole(role: UserType) {
  try { localStorage.setItem(KEY, role); } catch { /* private mode */ }
}

/** True when the visitor's path picked a role (a first-screen door or a role page), not just the default. */
export function hasSuggestedRole(): boolean {
  try { return (ROLES as string[]).includes(localStorage.getItem(KEY) || ''); } catch { return false; }
}

export function suggestedRole(): UserType {
  let role: string | null = null;
  try { role = localStorage.getItem(KEY); } catch { /* private mode */ }
  return (ROLES as string[]).includes(role || '') ? (role as UserType) : 'client';
}

/** Role pages (/for/<role>) and the role each suggests. */
export const PERSONA_ROLE: Record<string, UserType> = {
  'property-owners': 'client',
  'land-surveyor-near-me': 'client',
  'state-government': 'client',
  'company-owners': 'Company Owner / Manager',
  'company-managers': 'Company Owner / Manager',
  'job-seekers': 'Seeking Employment',
  'recruiters': 'Recruiter',
  'for-surveyors': 'Land Surveyor',
  'educators': 'Land Surveyor',
};
