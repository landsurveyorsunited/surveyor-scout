/**
 * Admin "View as" preview. The interface treats the admin as the chosen member type (menus, member card, firm
 * tools) for this browser tab only. The server is not involved: the admin's real permissions are unchanged.
 */
import { useEffect, useState } from 'react';
import type { User, UserType } from '../types.ts';

export interface ViewRole { key: string; label: string; userType: UserType; ownsFirm: boolean }
export const VIEW_ROLES: ViewRole[] = [
  { key: 'public', label: 'Public', userType: 'client', ownsFirm: false },
  { key: 'surveyor', label: 'Land Surveyor', userType: 'Land Surveyor', ownsFirm: false },
  { key: 'seeker', label: 'Job Seeker', userType: 'Seeking Employment', ownsFirm: false },
  { key: 'owner', label: 'Company Owner', userType: 'Company Owner / Manager', ownsFirm: true },
  { key: 'recruiter', label: 'Recruiter', userType: 'Recruiter', ownsFirm: false },
  { key: 'vendor', label: 'Vendor', userType: 'client', ownsFirm: false },
];
const KEY = 'surveyorScoutViewAs';
const listeners = new Set<(r: ViewRole | null) => void>();
const read = (): ViewRole | null => { try { return VIEW_ROLES.find((r) => r.key === sessionStorage.getItem(KEY)) || null; } catch { return null; } };
let current = read();

export const viewAs = {
  get: () => current,
  set(key: string | null) {
    current = VIEW_ROLES.find((r) => r.key === key) || null;
    try { if (current) sessionStorage.setItem(KEY, current.key); else sessionStorage.removeItem(KEY); } catch { /* storage blocked */ }
    listeners.forEach((l) => l(current));
  },
  subscribe(cb: (r: ViewRole | null) => void) { listeners.add(cb); return () => { listeners.delete(cb); }; },
};

export function useViewAs() {
  const [role, setRole] = useState(viewAs.get);
  useEffect(() => viewAs.subscribe(setRole), []);
  return role;
}

/** The user as the interface should treat them while previewing a role. */
export function applyViewAs(user: User | null, role: ViewRole | null): User | null {
  if (!user || !role) return user;
  return { ...user, role: 'user', userType: role.userType, ownedCompanyIds: role.ownsFirm ? user.ownedCompanyIds : [], postableCompanies: role.ownsFirm || role.key === 'recruiter' ? user.postableCompanies : [],
    partnerOrgs: (user.partnerOrgs || []).filter((o) => o.kind === role.key) };
}
