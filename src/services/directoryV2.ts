/** Property-first directory, firm pages and quote requests (server.js directory section). */
import { api } from './api.ts';

export interface Pin { id: string | null; label: string; city?: string; state?: string; lat: number; lng: number; precision: 'address' | 'approximate'; approximateReason: string | null; distanceMiles?: number }
export interface Credential { kind: string; jurisdiction: string; identifier: string; holderName?: string; source: string; sourceUrl: string; status: string; lastCheckedAt: string | null; evidence: string; evidenceLabel: string }
export interface FirmResult {
  id: string; name: string; slug: string; services: string[];
  coverage: { group: 'covered' | 'uncertain' | 'unknown' | 'outside'; basis: string; label: string; declared: boolean; updatedAt?: string | null; stale?: boolean };
  fit: { level: 'offers' | 'any' | 'unknown' | 'not_listed'; matched: string[] };
  intake: { status: string; label: string; leadTimeDays?: number | null; note?: string; updatedAt?: string; stale?: boolean };
  credentials: Credential[]; credentialEvidence: 'current' | 'lapsed' | 'unverified' | 'none';
  office: Pin | null; pins: Pin[]; contact: { phone: string; callable?: boolean; website: string; email: string; canRequestQuote: boolean };
  /** An active company owner manages this listing. */
  managed?: boolean;
  /** Someone at the firm would receive a find-me request. */
  alertable?: boolean;
  /** Current-edition State Shortlist placements. */
  shortlist?: { state: string; edition: string | null; rank: number }[];
  /** Latest current credential check in the searched property's state. */
  credentialCheck?: { state: string; checkedAt: string } | null;
}
export interface Place { kind: string; label: string; zip?: string; city?: string; county?: string; state: string; lat?: number | null; lng?: number | null }
export interface SearchParams { where?: string; project?: string; accepting?: boolean; verified?: boolean; lat?: number; lng?: number; radius?: number }

const qs = (p: SearchParams) => new URLSearchParams(Object.entries({ where: p.where, project: p.project, accepting: p.accepting ? '1' : '', verified: p.verified ? '1' : '',
  lat: p.lat !== undefined ? String(p.lat) : '', lng: p.lng !== undefined ? String(p.lng) : '', radius: p.radius ? String(p.radius) : '' }).filter(([, v]) => v) as [string, string][]).toString();

export interface WaitStats { firms: number; medianDays: number | null; lowDays: number | null; highDays: number | null; answers: number[]; waitlist: number; total: number }
export interface ClientInvoice { id: string; number: string; reference?: string; items: { label: string; amount: number }[]; total: number; deposit: number; paid: number; due: number; dueAt: string | null; status: 'sent' | 'partial' | 'paid' | 'void'; note: string; createdAt: string }
export interface AreaStats { listsArea: number; nearby: number; wait: WaitStats }
export const directoryV2 = {
  areaStats: (state: string) => api<{ state: string; areaStats: AreaStats }>(`/api/directory/area-stats?state=${encodeURIComponent(state)}`),
  projects: () => api<{ projects: { key: string; label: string }[] }>('/api/directory/projects'),
  search: (p: SearchParams) => api<{ place: Place; project: string; projectLabel: string; results: FirmResult[]; counts: Record<string, number>; areaStats?: AreaStats; filterEffects: any;
    fallback: { radius: number; defaultRadius: number; hiddenBeyondRadius: number; nextRadius: number | null }; scoutReach?: number; sanitized: { where: string; note: string } | null }>(`/api/directory/search?${qs(p)}`),
  watch: (where: string, project: string) => api('/api/directory/watch', { body: { where, project } }),
  replyToFirm: (id: string, message: string) => api(`/api/inquiries/${encodeURIComponent(id)}/message`, { body: { message } }),
  firmPage: (key: string) => api<any>(`/api/firms/${encodeURIComponent(key)}/page`),
  inquiryInfo: (key: string) => api<any>(`/api/firms/${encodeURIComponent(key)}/inquiry-info`),
  sendInquiry: (key: string, body: any) => api<{ inquiry: any; duplicate?: boolean }>(`/api/firms/${encodeURIComponent(key)}/inquiries`, { body }),
  myInquiries: () => api<{ inquiries: any[] }>('/api/me/inquiries'),
  withdraw: (id: string) => api(`/api/inquiries/${encodeURIComponent(id)}`, { method: 'PATCH', body: { withdraw: true } }),
  firmInbox: (firmId: string, before?: string | null) => api<{ inquiries: any[]; more?: string | null; assignable: { userId: string; username: string; role: string }[] }>(`/api/org/${encodeURIComponent(firmId)}/inquiries${before ? `?before=${encodeURIComponent(before)}` : ''}`),
  updateInquiry: (id: string, body: any) => api(`/api/inquiries/${encodeURIComponent(id)}`, { method: 'PATCH', body }),
  setCoverage: (firmId: string, areas: any[]) => api<{ coverage: any[] }>(`/api/org/${encodeURIComponent(firmId)}/coverage`, { method: 'PUT', body: { areas } }),
  setIntake: (firmId: string, body: any) => api(`/api/org/${encodeURIComponent(firmId)}/intake`, { method: 'PUT', body }),
  failedDeliveries: () => api<{ inquiries: any[] }>('/api/admin/inquiries/failed'),
  retryDelivery: (id: string) => api(`/api/admin/inquiries/${encodeURIComponent(id)}/retry`, { body: {} }),
  // "Find me a surveyor": one request alerts nearby firms; the first to claim it gets it.
  sendScoutRequest: (body: any) => api<{ request: ScoutRequest; duplicate?: boolean }>('/api/scout/requests', { body }),
  myScoutRequests: () => api<{ requests: ScoutRequest[] }>('/api/me/scout-requests'),
  withdrawScout: (id: string) => api(`/api/scout/requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: { withdraw: true } }),
  scoutOffers: (firmId: string) => api<{ offers: ScoutOffer[] }>(`/api/org/${encodeURIComponent(firmId)}/scout-offers`),
  claimScout: (id: string, companyId: string) => api<{ claimed: boolean; inquiryId: string }>(`/api/scout/requests/${encodeURIComponent(id)}/claim`, { body: { companyId } }),
  passScout: (id: string, companyId: string) => api(`/api/scout/requests/${encodeURIComponent(id)}/pass`, { body: { companyId } }),
  // Client invoices: pay through the firm's own Stripe Checkout, then confirm on return.
  payInvoice: (id: string) => api<{ url?: string; invoice?: ClientInvoice }>(`/api/invoices/${encodeURIComponent(id)}`, { body: { action: 'pay' } }),
  checkInvoice: (id: string) => api<{ invoice: ClientInvoice }>(`/api/invoices/${encodeURIComponent(id)}`, { body: { action: 'check' } }),
  // Private .ics feed of the signed-in user's interviews; reset issues a new link.
  calendarUrl: () => api<{ url: string }>('/api/me/calendar'),
  resetCalendar: () => api<{ url: string }>('/api/me/calendar', { method: 'POST' }),
};

export interface ScoutRequest {
  id: string; reference: string; status: 'open' | 'claimed' | 'expired' | 'withdrawn'; statusLabel: string; projectLabel: string; timing: string; siteArea: string; message: string;
  createdAt: string; expiresAt: string; firmsAlerted: number; firmsPassed: number; claimed: { firmName: string; firmSlug: string | null; at: string; inquiryId: string | null } | null;
}
export interface ScoutOffer {
  requestId: string; reference: string; projectLabel: string; timing: string; siteArea: string; siteNotes: string; message: string; distanceMiles: number | null; coverageLabel: string;
  sentTo: number; offerStatus: 'sent' | 'claimed' | 'too_slow' | 'passed' | 'expired' | 'withdrawn'; requestStatus: string; offeredAt: string; expiresAt: string; claimedAt: string | null;
  wonBy: 'you' | 'another' | null; inquiryId: string | null; claimMinutes: number | null;
}

export const COVERAGE_GROUPS: Record<string, { title: string; note: string }> = {
  covered: { title: 'Serve this property', note: 'These firms list this area in their service coverage.' },
  uncertain: { title: 'May serve this property', note: 'An older listing mentions this area, but the firm has not confirmed it.' },
  unknown: { title: 'Coverage not listed', note: 'Nearby firms that have not said where they work. Call to check.' },
  outside: { title: 'Nearby, but outside their stated area', note: 'These offices are close, but the firms list other areas.' },
};
export const TIMING_LABELS: Record<string, string> = { asap: 'As soon as possible', two_weeks: 'Within 2 weeks', one_month: 'Within a month', three_months: 'In 1–3 months', flexible: 'Flexible' };
export const daysAgo = (iso?: string | null) => { if (!iso) return ''; const n = Math.floor((Date.now() - Date.parse(iso)) / 864e5); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
