/** Admin calls for the 50-state directory import (server routes under /api/admin/dir). */
import { api, ApiError } from './api.ts';
import { validateDirImport, DIR_MAX_COMPANIES, DIR_MAX_FILE_COMPANIES } from '../utils/dirImportContract.js';

const B = '/api/admin/dir';
const enc = encodeURIComponent;

export type Issue = { companyKey?: string; path?: string; message: string };
export type StateCounts = Record<string, { selected: number; alternates: number; rejected?: number }>;
export interface Validation { valid: boolean; errors: Issue[]; errorCount: number; warnings: Issue[]; counts?: { companies: number; states: StateCounts }; parts?: string[] }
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
  legacyQa?: { version: number; status: 'hold' | 'candidate'; reasons: { code: string; message: string }[];
    peers: { companyKey: string; batchId: string; reasons: string[] }[]; peerCount: number;
    publicSourceCount: number; websiteEvidence: boolean; manualVerificationRequired: boolean };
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

/** Batch keys for a file staged in parts: "wave-1.p1of3", "wave-1.p2of3", … (same file → same keys, so restaging is safe). */
function partKeys(p: any): string[] {
  const n = Math.ceil((Array.isArray(p?.companies) ? p.companies.length : 0) / DIR_MAX_COMPANIES);
  return n > 1 ? Array.from({ length: n }, (_, i) => `${p.batchKey}.p${i + 1}of${n}`) : [];
}

function check(payload: unknown): Validation {
  const v = validateDirImport(payload, { maxCompanies: DIR_MAX_FILE_COMPANIES });
  const errors = [...v.errors];
  const parts = errors.length ? [] : partKeys(payload);
  const room = parts.length ? 80 - `.p${parts.length}of${parts.length}`.length : 80;
  if (parts.length && (payload as any).batchKey.length > room) errors.push({ path: '/batchKey', message: `must be at most ${room} characters so this file can be staged as ${parts.length} batches` });
  return { valid: !errors.length, errors: errors.slice(0, 500), errorCount: errors.length, warnings: v.warnings, counts: v.counts || undefined, parts: parts.length ? parts : undefined };
}

type Staged = { batch: Batch; reused?: boolean; parts?: number };

export const dirImport = {
  /** Runs the full import contract here in the browser; the server only re-checks the outline (server space). */
  validate: async (payload: unknown): Promise<Validation> => check(payload),
  /** Files over DIR_MAX_COMPANIES firms are checked whole, then staged as numbered batches in order. A retry reuses parts already staged. */
  stage: async (payload: unknown, listPublic = false, onPart?: (done: number, total: number) => void): Promise<Staged> => {
    const v = check(payload);
    if (!v.valid) throw new ApiError('The import has problems. Nothing was saved.', 422, { errors: v.errors, errorCount: v.errorCount, warnings: v.warnings });
    if (!v.parts) return api<Staged>(`${B}/batches`, { body: { payload, listPublic, counts: v.counts, warnings: v.warnings } });
    const p = payload as any, size = DIR_MAX_COMPANIES;
    let first: Staged | null = null, reused = 0;
    for (let i = 0; i < v.parts.length; i++) {
      const companies = p.companies.slice(i * size, (i + 1) * size), keys = new Set(companies.map((c: any) => c.companyKey));
      const part = { ...p, batchKey: v.parts[i], companies };
      const pv = validateDirImport(part);
      const warnings = v.warnings.filter((w) => (w.companyKey ? keys.has(w.companyKey) : i === 0));
      let r: Staged;
      try { r = await api<Staged>(`${B}/batches`, { body: { payload: part, listPublic, counts: pv.counts, warnings } }); }
      catch (e: any) { e.message = `${e.message} (stopped at batch ${i + 1} of ${v.parts.length}, ${v.parts[i]}; batches before it are staged. Stage again to continue.)`; throw e; }
      if (r.reused) reused++;
      first ||= r;
      onPart?.(i + 1, v.parts.length);
    }
    return { ...first!, reused: reused === v.parts.length, parts: v.parts.length };
  },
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
