/** Admin calls for the 50-state directory import (server routes under /api/admin/dir). */
import { api } from './api.ts';

const B = '/api/admin/dir';
const enc = encodeURIComponent;

export type Issue = { companyKey?: string; path?: string; message: string };
export type StateCounts = Record<string, { selected: number; alternates: number; rejected?: number }>;
export interface Validation { valid: boolean; errors: Issue[]; errorCount: number; warnings: Issue[]; counts?: { companies: number; states: StateCounts } }
export type BatchStatus = 'staged' | 'planned' | 'approved' | 'committing' | 'committed' | 'undoing' | 'undone';
export interface BatchListItem { id: string; status: BatchStatus; counts: any; username: string; createdAt: string; committedAt?: string | null; undoneAt?: string | null }
export interface ChildRow { key: string; outcome: 'insert' | 'update' | 'same' | 'blocked'; from?: any; to?: any }
export interface Plan {
  companyKey: string; name: string; action: 'create' | 'update' | 'review' | 'rejected'; companyId?: string | null; matchedBy?: string | null; claimed?: boolean;
  candidates?: { id: string; name: string; city?: string; state?: string; claimed?: boolean; reasons: string[] }[];
  fields?: { field: string; from: any; to: any; outcome: 'set' | 'update' | 'same' | 'blocked' }[];
  offices?: ChildRow[]; credentials?: ChildRow[]; coverage?: ChildRow[];
  reviews?: { state: string; decision: string; ruleVersion?: string; recheckBy?: string }[];
  placements?: { state: string; edition: string; status: string; rank?: number | null; score?: number | null }[];
  errors?: string[]; warnings?: string[];
}
export type AiVerdict = 'verified' | 'check' | 'mismatch' | 'closed' | 'unreachable';
export interface AiCheck {
  verdict: AiVerdict; confidence: number; summary: string; issues: string[]; checkedUrl?: string | null; checkedAt?: string;
  signals?: { siteReached?: boolean; redirectedTo?: string | null; nameOnSite?: boolean; phoneOnSite?: boolean | null; emailOnSite?: boolean | null; cityOnSite?: boolean | null; surveyingWords?: boolean };
}
export interface BatchRow { companyKey: string; status: string; plan: Plan | null; resolvedCompanyId?: string | null; companyId?: string | null; report: string[]; ai?: AiCheck | null }
export interface Batch {
  id: string; status: BatchStatus; createdAt: string; username: string; approvedAt?: string | null; committedAt?: string | null; undoneAt?: string | null;
  counts: any; warnings: Issue[]; summary: { create: number; update: number; review: number; rejected: number; uniqueCompanies: number };
  states: StateCounts; rows: BatchRow[];
}
export interface StepResult { done: boolean; remaining: number; results?: any[]; batch?: Batch | null; stopped?: boolean; error?: string }
export interface StateRule {
  state: string; ruleVersion: string | null; regulator?: string; rulesUrl?: string; firmLookupUrl?: string; individualLookupUrl?: string;
  organizationFilingSource?: string; businessRegistryUrl?: string; bulkAccess?: string; notes?: string; inspectedOn?: string;
  statusMap?: Record<string, string>; recheckDays?: number; reviewedBy?: string; reviewedAt?: string;
}
export interface RuleAiField { value: string; quote?: string; url?: string; why?: string }
export interface RuleAiPage { url: string; finalUrl?: string | null; error?: string | null; moved?: boolean }
export type RuleCheckStatus = 'ok' | 'changed' | 'moved' | 'unreadable';
export interface RuleAiResult {
  pages: RuleAiPage[]; fields: Record<string, RuleAiField>; statusMap: { raw: string; mapped: string; url?: string }[];
  rejected: { field: string; value: string; reason: string }[]; error?: string;
  status?: RuleCheckStatus; summary?: string; changedPages?: string[]; checkedAt?: string;
}
export interface RuleCheck extends RuleAiResult { state: string }
export interface StatusSuggestion { raw: string; mapped: string; why: string }
export interface DueCredential { id: string; companyId: string; companyName: string; state: string; kind: string; number: string; holderName?: string; statusRaw?: string; status?: string; lastCheckedAt?: string; expiresOn?: string; sourceUrl?: string; reasons: string[] }
export interface DueReview { companyId: string; companyName: string; state: string; decision: string; recheckBy: string }
export interface Alternate { company_id: string; name: string; score: number; state: string; edition: string; openRank: number }
export interface RecheckResult { credentialId: string; reviewDecision?: string; removedPlacements: { state: string; edition: string; rank: number }[]; alternates: Alternate[] }
export interface Placement { companyId: string; name: string; claimed: boolean; edition: string; status: 'selected' | 'alternate' | 'removed'; rank: number | null; score: number | null; methodologyVersion?: string; selectedAt?: string; review?: string | null; components?: any; rationale?: any; sourceRefsByComponent?: any }
export interface Suggestion { id: string; companyId: string; companyName: string; field: string; value: any; current: any; batchId: string; createdAt: string }

export const MAPPED_STATUSES = ['active', 'restricted', 'expired', 'inactive', 'suspended', 'revoked', 'filed', 'unknown'] as const;

export const dirImport = {
  validate: (payload: unknown) => api<Validation>(`${B}/validate`, { body: { payload } }),
  stage: (payload: unknown, listPublic = false) => api<{ batch: Batch; reused?: boolean }>(`${B}/batches`, { body: { payload, listPublic } }),
  batches: () => api<{ batches: BatchListItem[] }>(`${B}/batches`),
  batch: (id: string) => api<{ batch: Batch }>(`${B}/batches/${enc(id)}`),
  step: (id: string, action: 'plan' | 'commit' | 'undo', restart = false) => api<StepResult>(`${B}/batches/${enc(id)}/step`, { body: restart ? { action, restart } : { action } }),
  approve: (id: string) => api<{ batch: Batch }>(`${B}/batches/${enc(id)}/approve`, { body: {} }),
  verify: (id: string, restart = false) => api<StepResult>(`${B}/batches/${enc(id)}/verify`, { body: restart ? { restart } : {} }),
  verifyOne: (id: string, key: string) => api<{ companyKey: string; ai: AiCheck }>(`${B}/batches/${enc(id)}/rows/${enc(key)}/verify`, { body: {} }),
  match: (id: string, key: string, companyId: string) => api<{ batch: Batch }>(`${B}/batches/${enc(id)}/rows/${enc(key)}/match`, { body: { companyId } }),
  rules: () => api<{ rules: StateRule[] }>(`${B}/state-rules`),
  saveRule: (state: string, rule: Partial<StateRule>) => api<{ rule: StateRule }>(`${B}/state-rules/${enc(state)}`, { method: 'PUT', body: rule }),
  ruleAi: (state: string, body: { mode: 'draft' | 'check'; urls?: string[]; pasted?: string }) => api<RuleAiResult>(`${B}/state-rules/${enc(state)}/ai`, { body }),
  ruleStatusAi: (state: string, statuses: string[]) => api<{ suggestions: StatusSuggestion[] }>(`${B}/state-rules/${enc(state)}/ai`, { body: { mode: 'status', statuses } }),
  ruleChecks: () => api<{ checks: RuleCheck[] }>(`${B}/rule-checks`),
  rechecks: () => api<{ credentials: DueCredential[]; reviews: DueReview[] }>(`${B}/rechecks`),
  recheck: (id: string, body: { status: string; statusRaw: string; expiresOn?: string } | { result: 'source_unavailable'; note: string }) => api<RecheckResult>(`${B}/credentials/${enc(id)}/recheck`, { body }),
  shortlist: (state: string) => api<{ state: string; placements: Placement[] }>(`${B}/shortlists/${enc(state)}`),
  promote: (body: { state: string; edition: string; companyId: string; rank: number }) => api<{ promoted: any }>(`${B}/placements/promote`, { body }),
  suggestions: () => api<{ suggestions: Suggestion[] }>(`${B}/suggestions`),
  resolveSuggestion: (id: string, decision: 'accept' | 'dismiss') => api<{ resolved: string }>(`${B}/suggestions/${enc(id)}`, { body: { decision } }),
  settings: () => api<{ claimFastPath: boolean }>(`${B}/settings`),
  saveSettings: (claimFastPath: boolean) => api<{ claimFastPath: boolean }>(`${B}/settings`, { method: 'PUT', body: { claimFastPath } }),
};

export const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];

/** Short display of any JSON value (field diffs, suggestions). */
export const show = (v: any): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = JSON.stringify(v);
  return s.length > 160 ? `${s.slice(0, 157)}…` : s;
};
