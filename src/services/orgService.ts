/** Organization onboarding and workspace calls (server.js /api/org, /api/onboarding, /api/moderation). */
import { api } from './api.ts';

export type FirmStatus = 'unclaimed' | 'managed' | 'claim_pending' | 'under_review';
export type Relation = 'owner' | 'claim_pending' | 'access_pending' | 'draft_creator' | null;
export interface FirmMatch { id: string; name: string; slug: string; city: string; state: string; status: FirmStatus; relation: Relation; hidden: boolean }
export interface CredentialRule { jurisdiction: string; kind: string; label: string; example: string; patternSource: string; source: string; sourceUrl: string }
export interface Office { id: string; label: string; street: string; city: string; state: string; zip: string; phone: string; isPrimary: boolean; source: string; updatedAt: string }
export interface Credential { id: string; kind: string; jurisdiction: string; identifier: string; holderName: string; source: string; sourceUrl: string; status: 'pending' | 'verified' | 'rejected' | 'expired'; lastCheckedAt: string | null; note: string | null; createdAt: string }
export interface JobDraft { id: string; title: string; description?: string; location?: string; salaryRange?: string; employmentType?: string; status: string; updatedAt: string; mine: boolean }
export interface Workspace {
  organization: { id: string; name: string; slug: string; phone: string; website: string; email: string; description: string; services: string[];
    address: { street?: string; city?: string; state?: string; zip?: string }; listingStatus: string; hiddenFromDirectory: boolean; provenance: any; ownerUsername: string | null; managed: boolean;
    hiringDefaults?: { relocation: { level: string; amount?: number; note?: string } } };
  access: { role: string | null; caps: string[] };
  offices: Office[];
  serviceAreas: { jurisdiction: string; county: string }[];
  credentials: Credential[];
  credentialRule: CredentialRule;
  jobDrafts: JobDraft[];
  team: { members: { userId: string; username: string; role: string; since: string }[]; accessRequests: { id: string; username: string; role: string; message: string; created_at: string }[] };
  myClaim: { id: string; status: string; reason: string | null; createdAt: string } | null;
}
export interface OnboardingStatus {
  organizations: { id: string; name: string; slug: string; city: string; state: string; listingStatus: string; role: string; jobDrafts: number }[];
  claims: { id: string; status: string; reason: string | null; createdAt: string; kind: 'claim' | 'new_listing'; firm: { id: string; name: string; city: string; state: string; listingStatus: string }; jobDrafts: number }[];
  accessRequests: { id: string; status: string; role: string; reason: string | null; createdAt: string; firm: { id: string; name: string; city: string; state: string } }[];
}

export type Outcome = 'claim' | 'access' | 'create';
export interface OnboardingDraft {
  intent: 'list' | 'job';
  step: 'search' | 'details' | 'done';
  query: string;
  state: string;
  outcome: Outcome | null;
  firm: FirmMatch | null;
  form: Record<string, string>;
  updatedAt: string;
  /** Where the visitor came from, when another site sent them (currently only Survey Academy). */
  source?: 'academy';
}
export const emptyDraft = (intent: 'list' | 'job' = 'list'): OnboardingDraft =>
  ({ intent, step: 'search', query: '', state: '', outcome: null, firm: null, form: {}, updatedAt: new Date(0).toISOString() });

const LOCAL_KEY = 'surveyorScoutOnboardingDraft';
export const localDraft = {
  read(): OnboardingDraft | null {
    try { const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; }
  },
  write(d: OnboardingDraft) { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(d)); } catch { /* storage full or blocked */ } },
  clear() { try { localStorage.removeItem(LOCAL_KEY); } catch { /* ignore */ } },
};

export const orgService = {
  search: (q: string, state: string) => api<{ results: FirmMatch[] }>(`/api/org/search?q=${encodeURIComponent(q)}&state=${encodeURIComponent(state)}`),
  rule: (state: string) => api<{ rule: CredentialRule }>(`/api/credential-rules/${encodeURIComponent(state || 'US')}`),
  getDraft: () => api<{ draft: OnboardingDraft | null; updatedAt: string | null }>('/api/onboarding/draft'),
  saveDraft: (draft: OnboardingDraft) => api('/api/onboarding/draft', { method: 'PUT', body: { draft } }),
  clearDraft: () => api('/api/onboarding/draft', { method: 'DELETE' }),
  status: () => api<OnboardingStatus>('/api/onboarding/status'),
  claim: (body: any) => api<{ claim: { id: string } }>('/api/onboarding/claim', { body }),
  requestAccess: (body: any) => api('/api/onboarding/access', { body }),
  createListing: (body: any) => api<{ company: { id: string; slug: string } }>('/api/onboarding/listing', { body }),
  workspace: (id: string) => api<Workspace>(`/api/org/${encodeURIComponent(id)}`),
  updateProfile: (id: string, body: any) => api(`/api/org/${encodeURIComponent(id)}/profile`, { method: 'PATCH', body }),
  addOffice: (id: string, body: any) => api<{ office: Office }>(`/api/org/${encodeURIComponent(id)}/offices`, { body }),
  updateOffice: (id: string, officeId: string, body: any) => api(`/api/org/${encodeURIComponent(id)}/offices/${encodeURIComponent(officeId)}`, { method: 'PATCH', body }),
  removeOffice: (id: string, officeId: string) => api(`/api/org/${encodeURIComponent(id)}/offices/${encodeURIComponent(officeId)}`, { method: 'DELETE' }),
  setServiceAreas: (id: string, areas: { jurisdiction: string; county: string }[]) => api(`/api/org/${encodeURIComponent(id)}/service-areas`, { method: 'PUT', body: { areas } }),
  setHiringDefaults: (id: string, relocation: { level: string; amount?: number; note?: string }) =>
    api<{ hiringDefaults: { relocation: { level: string; amount?: number; note?: string } } }>(`/api/org/${encodeURIComponent(id)}/hiring-defaults`, { method: 'PUT', body: { relocation } }),
  addCredential: (id: string, body: any) => api(`/api/org/${encodeURIComponent(id)}/credentials`, { body }),
  addJobDraft: (id: string, body: any) => api<{ draft: JobDraft }>(`/api/org/${encodeURIComponent(id)}/job-drafts`, { body }),
  updateJobDraft: (draftId: string, body: any) => api(`/api/job-drafts/${encodeURIComponent(draftId)}`, { method: 'PATCH', body }),
  deleteJobDraft: (draftId: string) => api(`/api/job-drafts/${encodeURIComponent(draftId)}`, { method: 'DELETE' }),
  publishJobDraft: (draftId: string) => api(`/api/job-drafts/${encodeURIComponent(draftId)}/publish`, { body: {} }),
  decideAccess: (id: string, reqId: string, decision: 'approve' | 'decline') => api(`/api/org/${encodeURIComponent(id)}/access-requests/${encodeURIComponent(reqId)}`, { body: { decision } }),
  moderation: () => api<{ items: any[]; credentials: (Credential & { companyId: string; firmName: string })[] }>('/api/moderation'),
  decideModeration: (id: string, body: { decision: string; reason?: string; targetId?: string }) => api(`/api/moderation/${encodeURIComponent(id)}`, { body }),
  checkCredential: (id: string, status: string, note?: string) => api(`/api/admin/credentials/${encodeURIComponent(id)}`, { body: { status, note } }),
  migration: () => api<{ counts: Record<string, number>; runs: any[] }>('/api/admin/org-migration'),
  runMigration: () => api('/api/admin/org-migration', { method: 'POST', body: {} }),
  staff: (id: string) => api<{ staff: any[]; roles: { key: string; label: string; capabilities: string[] }[] }>(`/api/org/${encodeURIComponent(id)}/staff`),
  setStaff: (id: string, userId: string, body: { role: string; officeIds: string[] }) => api(`/api/org/${encodeURIComponent(id)}/staff/${encodeURIComponent(userId)}`, { method: 'PUT', body }),
  activation: (id: string, step: 'details' | 'preview') => api(`/api/org/${encodeURIComponent(id)}/activation`, { body: { step } }),
  copyCoverage: (id: string, fromOfficeId: string, toOfficeId: string) => api<{ copied: number; skipped: number }>(`/api/org/${encodeURIComponent(id)}/coverage/copy`, { body: { fromOfficeId, toOfficeId } }),
  coveragePreview: (id: string) => api<{ examples: { search: string; project?: string; group: string; label: string; office: string | null }[] }>(`/api/org/${encodeURIComponent(id)}/coverage/preview`),
  quoteSettings: (id: string, body: { enabled: boolean; intakeOwnerId?: string; email?: string }) => api(`/api/org/${encodeURIComponent(id)}/quote-settings`, { method: 'PUT', body }),
  dispute: (key: string, reason: string) => api(`/api/firms/${encodeURIComponent(key)}/dispute`, { body: { reason } }),
  orgHealth: () => api<any>('/api/admin/org-health'),
  decideDispute: (id: string, decision: string, reason: string) => api(`/api/admin/disputes/${encodeURIComponent(id)}`, { body: { decision, reason } }),
  flagContact: (id: string, stale: boolean) => api(`/api/admin/companies/${encodeURIComponent(id)}/contact`, { body: { stale } }),
  mergeOffices: (keepId: string, dropId: string, reason: string) => api('/api/admin/offices/merge', { body: { keepId, dropId, reason } }),
  mergeCompanies: (fromId: string, toId: string, reason: string) => api('/api/admin/companies/merge', { body: { fromId, toId, reason } }),
  reverseMerge: (id: string, reason: string) => api(`/api/admin/merges/${encodeURIComponent(id)}/reverse`, { body: { reason } }),
  directoryAdmin: () => api<any>('/api/admin/directory'),
  setDirectorySettings: (fallbackRadiusMiles: number) => api('/api/admin/directory', { method: 'PUT', body: { fallbackRadiusMiles } }),
  jobsStatus: () => api<{ activeJobs: number; awaitingReview: number; importsApproved: boolean; lastImportAt: string | null }>('/api/jobs/status'),
};

export const STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];
