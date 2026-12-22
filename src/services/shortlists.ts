/** Surveyor Scout State Shortlist (server.js /api/shortlists). */
import { api } from './api.ts';

export interface ShortlistSummary { state: string; stateName: string; edition: string | null; methodologyVersion: string; selectedAt: string; count: number }
export interface ShortlistFirm { rank: number; id: string; slug: string; name: string; cities: string[]; services: string[]; website: string; phone: string; managed: boolean; credentialCheckedAt: string | null }
export interface Shortlist { state: string; stateName: string; edition: string | null; methodologyVersion: string; selectedAt: string; firms: ShortlistFirm[] }

export const shortlists = () => api<{ states: ShortlistSummary[] }>('/api/shortlists');
export const shortlist = (state: string) => api<Shortlist>(`/api/shortlists/${encodeURIComponent(state.toUpperCase())}`);

/** "Mar 4, 2027" in the visitor's locale; '' for a missing or bad date. */
export const shortDate = (iso?: string | null) => {
  // A bare YYYY-MM-DD is a calendar day: read it as local so it doesn't shift a day west of UTC.
  const day = iso?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const d = day ? new Date(+day[1], +day[2] - 1, +day[3]) : new Date(iso ? Date.parse(iso) : NaN);
  return Number.isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};
