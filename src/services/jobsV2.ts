/** Structured jobs, search, seeker tools and recommendations (server.js jobs v2). */
import { api } from './api.ts';
import type { PartnerJob } from './affiliateService.ts';

export const ROLE_FAMILY_LABELS: Record<string, string> = {
  party_chief: 'Party chief', instrument_operator: 'Instrument operator', rod_chain: 'Rod / chain person', survey_technician: 'Survey technician',
  cad_technician: 'CAD technician', project_surveyor: 'Project surveyor', licensed_surveyor: 'Licensed surveyor (PLS)', survey_manager: 'Survey manager',
  gis_mapping: 'GIS / mapping', uas_lidar: 'UAS / LiDAR', hydrographic: 'Hydrographic', construction_layout: 'Construction layout', other: 'Other',
};
export const SENIORITY_LABELS: Record<string, string> = { entry: 'Entry', mid: 'Mid', senior: 'Senior', lead: 'Lead' };
export const PROJECT_LABELS: Record<string, string> = {
  boundary: 'Boundary', alta: 'ALTA/NSPS', topographic: 'Topographic', construction: 'Construction', subdivision: 'Subdivision', route_corridor: 'Route / corridor',
  utility: 'Utility', transportation: 'Transportation', energy: 'Energy', hydrographic: 'Hydrographic', geodetic_control: 'Geodetic control', mining: 'Mining',
  elevation_certificate: 'Elevation certificates', as_built: 'As-built', mapping_gis: 'Mapping / GIS', cadastral: 'Cadastral', other: 'Other',
};
export const WORK_STYLE_LABELS: Record<string, string> = { field: 'Field', office: 'Office', hybrid: 'Field + office', remote: 'Remote' };
export const TRAVEL_LABELS: Record<string, string> = { none: 'No travel', occasional: 'Occasional travel', frequent: 'Frequent travel', extensive: 'Extensive travel' };
export const RELOCATION_LABELS: Record<string, string> = { none: 'Not offered', partial: 'Partial assistance', full: 'Fully paid', negotiable: 'Negotiable' };
export type Relocation = { level: string; amount?: number; note?: string };
export const relocationOffered = (r?: Relocation | null) => !!r && ['partial', 'full', 'negotiable'].includes(r.level);
export function relocationText(r?: Relocation | null) {
  if (!r || r.level === 'unknown') return 'Not stated';
  const base = RELOCATION_LABELS[r.level] || r.level;
  return `${base}${r.amount ? ` · up to $${r.amount.toLocaleString('en-US')}` : ''}${r.note ? ` · ${r.note}` : ''}`;
}
/** Short label for a job card badge, or null when the job doesn't pay to move a hire. */
export const relocationBadge = (r?: Relocation | null) => (relocationOffered(r) ? (r!.level === 'full' ? 'Relocation paid' : r!.level === 'partial' ? 'Relocation help' : 'Relocation negotiable') : null);
export const CRED_LABELS: Record<string, string> = {
  PLS: 'Professional Land Surveyor (PLS/PSM/RPLS)', SIT: 'Surveyor in training (SIT/LSIT)', CST: 'Certified Survey Technician', PE: 'Professional Engineer',
  FAA_PART_107: 'FAA Part 107 drone pilot', CFEDS: 'Certified Federal Surveyor', GISP: 'GISP', CDL: "Commercial driver's license", OSHA_10: 'OSHA 10', OTHER: 'Other',
};
export const STATE_CREDS = new Set(['PLS', 'SIT', 'PE', 'CDL']);
export const CRED_REQ_LABELS: Record<string, string> = { required_at_start: 'Required at start', preferred: 'Preferred', obtainable_after_hire: 'Can be earned after hire' };
export const REASON_TEXT: Record<string, string> = {
  ROLE_MATCH: 'Matches a role you chose', SENIORITY_MATCH: 'Matches your seniority', SENIORITY_ADJACENT: 'Close to your seniority', WITHIN_RADIUS: 'Within your radius',
  REMOTE: 'Remote role', PAY_MEETS_MINIMUM: 'Pay meets your minimum', WORK_STYLE_MATCH: 'Your preferred work style', PREFERRED_CREDENTIAL_HELD: 'You hold a preferred credential',
  PROJECT_TYPE_MATCH: 'Project types you like', CROSS_STATE: 'Across the state line', NO_CREDENTIAL_REQUIRED_AT_START: 'No license required to start',
  CREDENTIAL_OBTAINABLE_AFTER_HIRE: 'A credential can be earned after hire', ROLE_UNKNOWN: 'Role family not stated', SENIORITY_UNKNOWN: 'Seniority not stated',
  PAY_UNKNOWN: 'Pay not stated', WORK_STYLE_UNKNOWN: 'Work style not stated', LOCATION_UNKNOWN: 'Exact location not stated', CREDENTIALS_UNKNOWN: 'Credentials not stated',
  YOUR_CREDENTIALS_UNKNOWN: 'Add your licenses to check requirements',
  SKILL_MATCH: 'Uses equipment or software you know', PREFERRED_CREDENTIAL_NOT_HELD: 'A preferred credential you don\'t list (not required)', OVERNIGHT_UNKNOWN: 'Overnight travel not stated',
};

export interface Reason { code: string; points?: number; detail?: string }
export interface SearchQuery { q?: string; near?: string; radius?: number | ''; minPay?: number | ''; payType?: 'hourly' | 'annual'; maxTravel?: string; workStyle?: string; roleFamily?: string; source?: string;
  seniority?: string; payBasis?: string; noOvernight?: string; projectType?: string; skill?: string; noLicenseAtStart?: string; relocation?: string }

const qs = (o: Record<string, any>) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');

export const jobsV2 = {
  search: (query: SearchQuery & { partnerOffset?: number | null }) => api<{ jobs: any[]; total: number; origin: { label: string } | null; partnerJobs?: PartnerJob[]; partnerNext?: number | null; partnerLabel?: string }>(`/api/jobs/search?${qs(query as any)}`),
  orgJobs: (firmId: string) => api<{ jobs: any[] }>(`/api/org/${encodeURIComponent(firmId)}/jobs`),
  create: (firmId: string, body: any) => api<{ job: any; problems: string[] }>(`/api/org/${encodeURIComponent(firmId)}/jobs`, { body }),
  update: (id: string, body: any) => api<{ job: any }>(`/api/jobs/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  transition: (id: string, action: string) => api<{ job: any }>(`/api/jobs/${encodeURIComponent(id)}/transition`, { body: { action } }),
  preview: (id: string) => api<{ job: any; problems: string[] }>(`/api/jobs/${encodeURIComponent(id)}/preview`),
  prefs: () => api<{ preferences: any; consent: { recommendations: boolean; alerts: boolean }; updatedAt: string | null }>('/api/seeker/preferences'),
  savePrefs: (body: any) => api<{ preferences: any; consent: { recommendations: boolean; alerts: boolean } }>('/api/seeker/preferences', { method: 'PUT', body }),
  recommendations: () => api<{ consent: boolean; recommendations: { job: any; score: number; version: string; reasons: Reason[]; why?: Reason[]; unknowns?: Reason[]; computedAt: string }[]; pending?: boolean }>('/api/seeker/recommendations'),
  savedJobs: () => api<{ saved: any[] }>('/api/seeker/saved-jobs'),
  saveJob: (jobId: string, status = 'saved', note?: string) => api(`/api/seeker/saved-jobs/${encodeURIComponent(jobId)}`, { method: 'PUT', body: { status, note } }),
  unsaveJob: (jobId: string) => api(`/api/seeker/saved-jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' }),
  searches: () => api<{ searches: { id: string; name: string; query: any; alert: boolean; createdAt: string }[] }>('/api/seeker/searches'),
  saveSearch: (name: string, query: SearchQuery, alert: boolean) => api('/api/seeker/searches', { body: { name, query, alert } }),
  setSearchAlert: (id: string, alert: boolean) => api(`/api/seeker/searches/${encodeURIComponent(id)}`, { method: 'PATCH', body: { alert } }),
  deleteSearch: (id: string) => api(`/api/seeker/searches/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  myApplications: () => api<{ applications: any[] }>('/api/applications/mine'),
  importHealth: () => api<any>('/api/imports/health'),
  unsubscribe: () => api('/api/seeker/unsubscribe', { body: {} }),
};

export function payText(c?: { type: string; min?: number; max?: number }) {
  if (!c || c.type === 'unknown') return 'Pay not stated';
  const f = (n: number) => (c.type === 'hourly' ? `$${n % 1 ? n.toFixed(2) : n}` : `$${Math.round(n / 1000)}k`);
  const range = c.min !== undefined && c.max !== undefined ? `${f(c.min)}–${f(c.max)}` : c.min !== undefined ? `from ${f(c.min)}` : `up to ${f(c.max!)}`;
  return `${range}${c.type === 'hourly' ? '/hr' : '/yr'}`;
}
export function travelText(t?: { level: string; percent?: number }) {
  if (!t || t.level === 'unknown') return 'Travel not stated';
  return `${TRAVEL_LABELS[t.level] || t.level}${t.percent !== undefined ? ` (${t.percent}%)` : ''}`;
}
