/** Admin → Affiliate connections, and the public partner backfill (server.js "AFFILIATE JOB BACKFILL"). */
import { api } from './api.ts';

export type Tri = 'pending' | 'allowed' | 'denied';
export interface AffConfig {
  hosts: string[]; endpoint: string; format: '' | 'xml' | 'json'; itemTag: string; itemsPath: string; map: Record<string, string>;
  pagination: { type: 'none' | 'page' | 'cursor'; param?: string; start?: number; maxPages?: number; cursorPath?: string };
  snapshot: boolean; auth: { placement: string; name?: string }; method: 'GET' | 'POST'; requestBody: string; query: Record<string, string>;
  searches: { keywords: string; location: string }[]; markets: string[] | null; autoPublish: boolean; maxAgeDays: number | null; refreshHours: number | null;
}
export interface AffRun { id: string; at: string; status: 'success' | 'partial' | 'failed'; error: string | null; counts: Record<string, number> }
export interface AffProvider {
  id: string; name: string; issuedPortalUrl: string; issuedDocsUrl: string; notes: string;
  onboarding: 'not_started' | 'applied' | 'approved' | 'declined'; health: 'unconfigured' | 'ready_to_test' | 'connected' | 'error' | 'stale'; healthError: string;
  publishing: 'disabled' | 'preview' | 'live' | 'paused'; mode: 'none' | 'xml' | 'json' | 'live_search' | 'widget';
  config: AffConfig; permissions: Record<string, Tri>; terms: Record<string, string>; runs: AffRun[];
  lastSyncAt: string | null; lastSuccessAt: string | null; failures: number; firstApprovedAt: string | null;
  credential: { status: 'none' | 'set' | 'revoked'; kind?: string; hint?: string; createdAt?: string; rotatedAt?: string | null };
  stats: { stored?: number; pending?: number; available?: number; expired?: number };
}
export interface AffSettings { backfillEnabled: boolean; minDirect: number; partnerCap: number; markets: string[]; freshDays: number }
export interface AffJobRow { id: string; provider_id: string; status: string; relevance: string; role: string | null; region: string | null; quality: number;
  posted_at: string | null; expires_at: string | null; dup_group: string | null; dup_of_direct: string | null; first_seen: string; last_seen: string; data: string }

/** The server stores only what an admin set; fill the rest so screens can rely on every field. */
export function withDefaults(p: any): AffProvider {
  const c = p.config || {};
  return {
    issuedPortalUrl: '', issuedDocsUrl: '', notes: '', healthError: '', runs: [], lastSyncAt: null, lastSuccessAt: null, failures: 0, firstApprovedAt: null, stats: {}, ...p,
    permissions: p.permissions || {}, terms: p.terms || {},
    config: { hosts: [], endpoint: '', format: '', itemTag: '', itemsPath: '', map: {}, snapshot: false, method: 'GET', requestBody: '', query: {}, searches: [], markets: null,
      autoPublish: false, maxAgeDays: null, refreshHours: null, ...c, auth: { placement: 'none', ...(c.auth || {}) }, pagination: { type: 'none', ...(c.pagination || {}) } },
  };
}
const P = (id: string, op: string) => `/api/admin/aff/p/${encodeURIComponent(id)}/${op}`;
const one = async (r: Promise<{ provider: any; paused?: boolean }>) => { const x = await r; return { ...x, provider: withDefaults(x.provider) }; };
export const affiliateService = {
  list: async () => { const r = await api<{ providers: any[]; settings: AffSettings }>('/api/admin/aff'); return { ...r, providers: r.providers.map(withDefaults) }; },
  detail: (id: string) => one(api(P(id, 'detail'))),
  update: (id: string, body: any) => one(api(P(id, 'update'), { method: 'PATCH', body })),
  setCredential: (id: string, kind: string, value: string) => one(api(P(id, 'credential'), { method: 'PUT', body: { kind, value } })),
  revokeCredential: (id: string) => one(api(P(id, 'credential'), { method: 'DELETE' })),
  publishing: async (id: string, body: { publishing?: string; action?: 'disconnect'; confirm?: boolean }) => {
    const r = await api<{ needsConfirm?: boolean; impact?: { approved: number; liveNow: number; backfillEnabled: boolean }; provider?: any }>(P(id, 'publishing'), { body });
    return { ...r, provider: r.provider ? withDefaults(r.provider) : undefined };
  },
  importReport: (id: string, body: { periodStart: string; periodEnd: string; currency: string; source: string; rows: any[]; hash: string }) =>
    api<{ rows: number; replaced?: boolean; duplicate?: boolean }>(P(id, 'report'), { body }),
  saveSettings: (body: Partial<AffSettings>) => api<{ settings: AffSettings }>('/api/admin/aff/settings', { method: 'PUT', body }),
  jobs: (provider = '', all = false) => api<{ jobs: AffJobRow[] }>(`/api/admin/aff/jobs?provider=${encodeURIComponent(provider)}${all ? '&status=all' : ''}`),
  decide: (body: { decision: 'approve' | 'reject' | 'restage'; ids: string[]; reason?: string }) => api<{ count: number }>('/api/admin/aff/decide', { body }),
  perf: (since: string) => api<{ clicks: { provider_id: string; market: string; kind: string; n: number }[]; reports: any[]; sessions: number }>(`/api/admin/aff/perf?since=${since}`),
};
export { api as affApi };

/** What this runtime can and cannot do for affiliate feeds, shown in Admin. */
export const CAPABILITIES: { id: string; label: string; status: 'ok' | 'limited' | 'missing'; detail: string }[] = [
  { id: 'secrets', label: 'Secret storage', status: 'limited', detail: 'There is no secret vault here. Credentials and signed feed URLs sit in a private server-side table: never sent to the browser, logged or exported, but not encrypted at rest. Rotate or revoke them per provider.' },
  { id: 'scheduler', label: 'Automatic sync', status: 'missing', detail: 'The backend file is at its size limit, so feeds are parsed in your browser when you press Sync now; the scheduler only expires old listings. Listings not refreshed within the freshness window leave search on their own.' },
  { id: 'live_search', label: 'Live search APIs', status: 'missing', detail: 'Querying a provider at browse time is not available here. Use an approved XML or JSON feed.' },
  { id: 'static_ip', label: 'Static outbound IP', status: 'missing', detail: 'Requests leave from shared cloud IPs, so APIs that require an IP allow-list (Careerjet live search) stay disabled.' },
  { id: 'limits', label: 'Request limits', status: 'limited', detail: 'Each sync reads at most 10 requests, 3 MB per response and 6 MB in total. Larger feeds need a filtered or paginated feed from the provider.' },
];

/** Public partner listings for the board when direct results are few. Empty unless an admin published a provider. */
export const partnerJobs = (q: string, directCount: number, offset = 0) =>
  api<{ jobs: PartnerJob[]; next: number | null; label?: string; disclosure?: string }>(`/api/jobs/partners?q=${encodeURIComponent(q)}&directCount=${directCount}&offset=${offset}`);
export interface PartnerJob {
  id: string; partner: true; title: string; companyName: string; location: string; approximate: boolean; locationPrecision: string; postedAt: string | null;
  excerpt: string; provider: { id: string; name: string }; attribution: string; applyUrl: string; canSave: boolean; disclosure: string;
}
/** Counts an outbound click without touching the provider's tracked URL (the link itself goes straight to it). */
export function recordPartnerClick(id: string) {
  const body = JSON.stringify({ id, kind: 'outbound' });
  try { if (navigator.sendBeacon?.('/api/aff/click', new Blob([body], { type: 'application/json' }))) return; } catch { /* fall through */ }
  fetch('/api/aff/click', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

export const ONBOARDING_LABEL = { not_started: 'Not started', applied: 'Applied', approved: 'Approved', declined: 'Declined' } as const;
export const HEALTH_LABEL = { unconfigured: 'Unconfigured', ready_to_test: 'Ready to test', connected: 'Connected', error: 'Error', stale: 'Stale' } as const;
export const PUBLISHING_LABEL = { disabled: 'Disabled', preview: 'Preview only', live: 'Live', paused: 'Paused' } as const;
export const MODE_LABEL = { none: 'Not chosen', xml: 'XML import', json: 'Approved JSON import', live_search: 'Live search API', widget: 'Official widget' } as const;
export const PERM_LABEL: Record<string, string> = {
  storeListings: 'Import and store listings', searchCards: 'Search result cards', fullDescription: 'Full descriptions', localDetailPage: 'Local job detail pages',
  employerBranding: 'Employer branding / logos', trackingConfirmed: 'Tracking URL rules confirmed', liveSearch: 'Live search at browse time',
  emailAlerts: 'Email alerts', socialSharing: 'Social sharing', syndication: 'Syndication to other sites', structuredData: 'JobPosting structured data',
  aiProcessing: 'Automated rewriting / enrichment',
  matchRecommend: 'Job Matches: private on-site recommendations', matchRetain: 'Job Matches: keep derived criteria', matchExtract: 'Job Matches: automated criteria extraction',
  matchExternalAI: 'Job Matches: external AI processing', matchAlerts: 'Job Matches: include in match alerts',
};
/** Surfaces Surveyor Scout does not yet place partner jobs on, whatever the permission says. */
export const PERM_NOT_OFFERED = new Set(['liveSearch', 'localDetailPage', 'employerBranding', 'emailAlerts', 'socialSharing', 'syndication', 'structuredData', 'aiProcessing']);
export const TERM_LABEL: Record<string, string> = {
  publisherId: 'Publisher ID', feedFormat: 'Approved feed format', approvedDomains: 'Approved site domains', attributionRule: 'Attribution text shown on cards',
  placementRule: 'Placement rules', retentionDays: 'Retention limit (days)', refreshHours: 'Refresh interval (hours)', removalRule: 'Removal rules', rateLimit: 'Rate limits',
  trackingRule: 'Tracking URL rules', subIdFields: 'Approved sub-ID fields', commercialModel: 'Commercial model', payoutEvent: 'Payable event', paymentTerms: 'Payment terms',
  fees: 'Fees', contractRef: 'Contract reference', verifiedAt: 'Date last verified',
};
export const COMMERCIAL_LABEL: Record<string, string> = { '': 'Not recorded', cpc: 'CPC (per click)', qualifying_application: 'Qualifying application (CPA)', revenue_share: 'Revenue share', pending_agreement: 'Pending agreement' };

type Tone = 'good' | 'bad' | 'warn' | 'neutral';
export const healthTone = (h: string) => (h === 'connected' ? 'good' : h === 'error' || h === 'stale' ? 'bad' : h === 'ready_to_test' ? 'warn' : 'neutral') as Tone;
export const pubTone = (p: string) => (p === 'live' ? 'good' : p === 'preview' ? 'warn' : p === 'paused' ? 'bad' : 'neutral') as Tone;
export const onbTone = (o: string) => (o === 'approved' ? 'good' : o === 'applied' ? 'warn' : o === 'declined' ? 'bad' : 'neutral') as Tone;

/** Shown as Stale when a connected feed has not succeeded within twice its refresh interval. */
export const effectiveHealth = (p: AffProvider): AffProvider['health'] => {
  const hours = Number(p.config.refreshHours || p.terms.refreshHours) || 24;
  return p.health === 'connected' && ['live', 'preview'].includes(p.publishing) && p.lastSuccessAt && Date.now() - Date.parse(p.lastSuccessAt) > 2 * hours * 36e5 ? 'stale' : p.health;
};

