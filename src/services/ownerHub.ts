/** Owner Hub: insights, lead pipeline, quotes, clients, alerts, crew and plan interest for a firm. */
import { api } from './api.ts';

export type LeadStage = 'received' | 'acknowledged' | 'needs_info' | 'quote_sent' | 'site_visit' | 'won' | 'lost' | 'closed' | 'withdrawn';

/** Firm-side labels for each stage of a quote request. */
export const STAGE_LABELS: Record<LeadStage, string> = {
  received: 'New', acknowledged: 'Contacted', needs_info: 'Needs info', quote_sent: 'Quoted', site_visit: 'Site visit',
  won: 'Won', lost: 'Lost', closed: 'Closed', withdrawn: 'Withdrawn',
};
/** Which stages a request can move to next (mirrors INQUIRY_FLOW in server.js). */
export const STAGE_NEXT: Partial<Record<LeadStage, LeadStage[]>> = {
  received: ['acknowledged', 'needs_info', 'quote_sent', 'site_visit', 'lost', 'closed'],
  acknowledged: ['needs_info', 'quote_sent', 'site_visit', 'won', 'lost', 'closed'],
  needs_info: ['acknowledged', 'quote_sent', 'site_visit', 'lost', 'closed'],
  quote_sent: ['needs_info', 'site_visit', 'won', 'lost', 'closed'],
  site_visit: ['quote_sent', 'won', 'lost', 'closed'],
  lost: ['acknowledged'],
};

export interface Numbers { profileViews: number; jobViews: number; applyClicks: number; leads: number; quotes: number }
export interface GettingStartedStep { key: string; label: string; done: boolean; tab: string }
export interface Insights {
  /** Present when the viewer has the 'stats' capability. Last 30 days vs the 30 before. */
  numbers?: Numbers & { prev: Numbers };
  /** Present when the viewer can read quote requests. Counts by stage, all time. */
  pipeline?: Record<LeadStage, number>;
  roi?: { wonCount: number; wonValue: number; wonCount365: number; wonValue365: number; openQuotedValue: number };
  response?: { medianMinutes: number | null; sampleSize: number; stateMedianMinutes: number | null; state: string | null };
  scout?: { offered: number; headStartLost: number; claimed: number; lostToOthers: number; passed: number; expired: number; winnerMedianMinutes: number | null };
  followUps?: { inquiryId: string; reference: string; projectLabel: string; followUpAt: string; overdue: boolean }[];
  reviews: { count: number; average: number | null; last30: number };
  /** Counties in the firm's states with recent requests (90 days) that the firm's coverage does not include. */
  demand: { state: string; county: string; requests: number; lat?: number; lng?: number }[];
  /** The firm's listed office, for centring the demand map. */
  home?: { lat: number; lng: number };
  gettingStarted: { score: number; steps: GettingStartedStep[] };
  plan: { name: 'free' | 'pro'; featured: boolean; interest: { plan: string; at: string }[] };
}

export interface AlertSettings {
  email: string; scoutEmail: boolean; quoteEmail: boolean; digest: boolean;
  /** Firm-wide automatic first reply to new quote requests (owners and managers can change it). */
  autoReply: string; canEditAutoReply: boolean;
  /** False when the site has no email provider configured: alerts then arrive only as websim notifications. */
  emailAvailable: boolean;
  /** Text-message alerts (Pro): the confirmed mobile number and what to text about. */
  phone: string; phoneVerified: boolean; smsScout: boolean; smsQuote: boolean;
  /** False when the site has no text-message provider; isPro: whether this firm is on Pro. */
  smsAvailable: boolean; isPro: boolean;
}

export type PaidPlan = 'pro' | 'featured';
export interface PlanState {
  plan: PaidPlan; status: string; active: boolean; area: string; renewsAt: string | null; cancelAtPeriodEnd: boolean; pastDue: boolean; manageable: boolean;
}
export interface PlanStatus {
  pro: PlanState | null; featured: PlanState | null; prices: Record<PaidPlan, number>;
  /** False until an admin adds the Stripe key: plans then show a waiting list. */
  checkoutAvailable: boolean; smsAvailable: boolean; canChange: boolean; headStartMinutes: number; waitlist: string[];
}

export interface QuoteItem { label: string; amount: number }
export interface Quote {
  id: string; inquiryId: string; items: QuoteItem[]; total: number; note: string; validUntil: string;
  status: 'sent' | 'accepted' | 'declined' | 'expired'; createdAt: string; respondedAt: string | null;
}
export interface LeadNote { id: string; username: string; text: string; at: string }
/** Extra fields the server adds to each firm-side inquiry in GET /api/org/:id/inquiries. */
export interface PipelineFields {
  value: number | null; followUpAt: string | null; lostReason: string | null; notes: LeadNote[]; quotes: Quote[];
  reviewRequestedAt: string | null; responseMinutes: number | null;
}

export interface Client {
  key: string; name: string; email: string; phone: string; requests: number; won: number; wonValue: number;
  lastAt: string; lastStatus: LeadStage; lastReference: string;
}
export interface CrewMember { userId: string; username: string; title: string | null; since: string; hasSeat: boolean }

const enc = encodeURIComponent;
export const ownerHub = {
  insights: (firmId: string) => api<Insights>(`/api/org/${enc(firmId)}/insights`),
  alerts: (firmId: string) => api<AlertSettings>(`/api/org/${enc(firmId)}/alerts`),
  saveAlerts: (firmId: string, s: Partial<Omit<AlertSettings, 'canEditAutoReply' | 'emailAvailable' | 'smsAvailable' | 'isPro' | 'phoneVerified'>>) =>
    api<AlertSettings>(`/api/org/${enc(firmId)}/alerts`, { method: 'PUT', body: s }),

  /** Move a request to a stage. 'won' accepts a value in dollars; 'lost' a reason; any stage a message to the homeowner. */
  setStage: (inquiryId: string, status: LeadStage, extra: { message?: string; value?: number; lostReason?: string } = {}) =>
    api(`/api/inquiries/${enc(inquiryId)}`, { method: 'PATCH', body: { status, ...extra } }),
  /** Private notes, job value and follow-up date. followUpAt: ISO string, or null to clear. */
  updatePipeline: (inquiryId: string, body: { note?: string; value?: number | null; followUpAt?: string | null }) =>
    api<{ inquiry: PipelineFields & { id: string } }>(`/api/inquiries/${enc(inquiryId)}/pipeline`, { body }),
  sendQuote: (inquiryId: string, body: { items: QuoteItem[]; note?: string; validDays?: number }) =>
    api<{ quote: Quote }>(`/api/inquiries/${enc(inquiryId)}/quote`, { body }),
  requestReview: (inquiryId: string) => api<{ requestedAt: string }>(`/api/inquiries/${enc(inquiryId)}/review-request`, { body: {} }),
  /** Homeowner side: accept or decline a quote they received. Accepting marks the request Won with the quote total. */
  respondToQuote: (quoteId: string, accept: boolean) => api<{ quote: Quote }>(`/api/quotes/${enc(quoteId)}/respond`, { body: { accept } }),

  clients: (firmId: string) => api<{ clients: Client[] }>(`/api/org/${enc(firmId)}/clients`),
  clientsCsvUrl: (firmId: string) => `/api/org/${enc(firmId)}/clients?format=csv`,

  crew: (firmId: string) => api<{ crew: CrewMember[] }>(`/api/org/${enc(firmId)}/crew`),
  removeCrew: (firmId: string, userId: string) => api(`/api/org/${enc(firmId)}/crew/${enc(userId)}`, { method: 'DELETE' }),

  /** Waiting list for paid plans: plan 'pro' or 'featured'. */
  planInterest: (firmId: string, body: { plan: 'pro' | 'featured'; email: string; name?: string; area?: string; note?: string }) =>
    api<{ success: boolean; position?: number }>(`/api/org/${enc(firmId)}/plan-interest`, { body }),

  plan: (firmId: string, sync = false) => api<PlanStatus>(`/api/org/${enc(firmId)}/plan${sync ? '?sync=1' : ''}`),
  /** Starts Stripe Checkout; returns the page to send the owner to. */
  checkout: (firmId: string, body: { plan: PaidPlan; area?: string; email?: string }) => api<{ url: string }>(`/api/org/${enc(firmId)}/checkout`, { body }),
  confirmCheckout: (firmId: string, sessionId: string) => api<{ plan: PlanState }>(`/api/org/${enc(firmId)}/checkout/confirm`, { body: { sessionId } }),
  billing: (firmId: string) => api<{ url: string }>(`/api/org/${enc(firmId)}/billing`, { body: {} }),
  /** Text alerts: send a code to a mobile number, then confirm it. */
  phoneCode: (firmId: string, phone: string) => api<{ sent: boolean; phone: string }>(`/api/org/${enc(firmId)}/alerts/phone-code`, { body: { phone } }),
  phoneVerify: (firmId: string, code: string) => api<AlertSettings>(`/api/org/${enc(firmId)}/alerts/phone-verify`, { body: { code } }),

  /** Public "Verified on Surveyor Scout" badge image for a firm's own website. */
  badgeUrl: (slug: string) => `${location.origin}/api/badge/${enc(slug)}.svg`,
};

export const money = (n: number | null | undefined) =>
  n == null ? '—' : n.toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 });
export const minutesLabel = (m: number | null | undefined) =>
  m == null ? '—' : m < 60 ? `${Math.max(1, Math.round(m))} min` : m < 48 * 60 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} days`;
