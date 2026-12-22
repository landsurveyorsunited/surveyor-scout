/** Recruiter Studio calls (server: RECRUITER STUDIO region of server.js). */
import { api } from '../../../services/api.ts';

export interface TalentCard {
  userId: string; username: string; name: string; avatarUrl: string; isVerified: boolean; headline: string; summary: string; skills: string[]; licenses: string[];
  city: string; state: string; experienceYears: number; lookingFor: string; openToWork: boolean; willingToRelocate: boolean; preferredStates: string[];
}
export interface AgencyJob {
  id: string; title: string; slug: string; location: string; status: string; live: boolean; expiresAt: string | null; postedDate: string; clientName: string; confidential: boolean;
  relocation: boolean; matches: { strong: number; good: number }; applicants: number; newApplicants: number; inPipeline: number; placed: number; updatedAt: string;
  copy: Record<string, any>;
}
export interface Pipe { id: string; stage: string; shortlisted: boolean; hidden: boolean; response: string | null; invitedAt: string | null; note: string }
export interface Match extends TalentCard { score: number; band: 'strong' | 'good' | 'stretch'; reasons: string[]; gaps: string[]; pipeline: Pipe | null }
export interface Card {
  id: string | null; applicationId?: string; jobId: string; jobTitle: string; stage: string; shortlisted?: boolean; response?: string | null; invitedAt?: string | null; note: string;
  score?: number | null; band?: string | null; applied: boolean; interviewAt?: string | null; talent: TalentCard;
}
export interface Client { id: string | null; name: string; companyId: string | null; confidential: boolean; notes: string; jobs: number; openJobs: number; placements: number; fromJobs?: boolean }

const base = (org: string) => `/api/studio/${encodeURIComponent(org)}`;
export const recruiterApi = {
  jobs: (org: string) => api<{ jobs: AgencyJob[]; limits: { liveJobs: number }; companyId: string }>(`${base(org)}/jobs`),
  matches: (org: string, job: string, opts: { hidden?: boolean; refresh?: boolean } = {}) =>
    api<{ job: { id: string; title: string; location: string; live: boolean }; matches: Match[]; outreach: { used: number; limit: number } }>(
      `${base(org)}/jobs/${encodeURIComponent(job)}/matches?${opts.hidden ? 'hidden=1&' : ''}${opts.refresh ? 'refresh=1' : ''}`),
  summary: (org: string, job: string, user: string) => api<{ summary: string }>(`${base(org)}/jobs/${encodeURIComponent(job)}/matches/${encodeURIComponent(user)}/summary`, { body: {} }),
  act: (org: string, body: { jobId: string; userId: string; action: string; stage?: string; note?: string; message?: string; at?: string | null }) => api<{ pipeline: any }>(`${base(org)}/pipeline`, { body }),
  pipeline: (org: string, jobId?: string) => api<{ cards: Card[]; stages: string[] }>(`${base(org)}/pipeline${jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''}`),
  clients: (org: string) => api<{ clients: Client[] }>(`${base(org)}/clients`),
  addClient: (org: string, body: Partial<Client>) => api(`${base(org)}/clients`, { body }),
  saveClient: (org: string, id: string, body: Partial<Client>) => api(`${base(org)}/clients/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  removeClient: (org: string, id: string) => api(`${base(org)}/clients/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  searches: (org: string) => api<{ searches: { id: string; name: string; query: Record<string, any>; lastRunAt: string | null }[] }>(`${base(org)}/searches`),
  addSearch: (org: string, body: { name?: string; query: Record<string, any> }) => api<{ id: string; name: string; matching: number }>(`${base(org)}/searches`, { body }),
  removeSearch: (org: string, id: string) => api(`${base(org)}/searches/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  createJob: (companyId: string, body: Record<string, any>) => api<{ job: { id: string } }>(`/api/companies/${encodeURIComponent(companyId)}/jobs`, { body }),
  setJobStatus: (jobId: string, status: string) => api(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'PATCH', body: { status } }),
};

export const STAGE_LABEL: Record<string, string> = {
  matched: 'Shortlisted', contacted: 'Contacted', interested: 'Interested', submitted: 'Submitted to client', interview: 'Interview', offer: 'Offer', placed: 'Placed', not_placed: 'Not placed',
};
export const BAND_LABEL: Record<string, string> = { strong: 'Strong', good: 'Good', stretch: 'Stretch' };

/** Opens the existing "List a Job" dialog (App listens for this), which already handles agency clients. */
export const openListJob = () => window.dispatchEvent(new Event('scout:list-job'));

/** Minimal CSV reader: quoted fields, commas and new lines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || '').trim()])));
}
