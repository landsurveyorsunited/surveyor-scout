/** Recruiter and Vendor Studio: shared types and calls (server: the PARTNER STUDIOS sections of server.js). */
import { useEffect, useState } from 'react';
import { api } from '../../services/api.ts';

export type StudioKind = 'recruiter' | 'vendor';

export interface PartnerOrg {
  id: string; kind: StudioKind; name: string; slug: string; status: 'active' | 'suspended'; plan: string; planStatus: string | null; planPeriodEnd: string | null;
  companyId: string | null; ownerId: string; role: 'owner' | 'member' | 'admin' | null; logoUrl: string; about: string; website: string; email: string; phone: string;
  city: string; state: string; regions: string[]; specialties: string[]; linkedin: string; recruiterType: string; vendorType: string; categories: string[];
  brands: string[]; shipsTo: string; locations: { label: string; city: string; state: string; lat: number | null; lng: number | null }[];
  badges: { verified?: boolean; authorizedDealer?: string[] }; booths: { eventId: string; booth: string; note: string }[]; createdAt: string; ownerUsername?: string;
}

export interface StudioOverview {
  org: PartnerOrg;
  program: { open: boolean; settings: Record<string, number> };
  limits: { liveJobs?: number; firstMessagesPerWeek?: number; products?: number; sponsoredSlots?: number; paid: boolean };
  home: any;
  billing: { enabled: boolean; priceCents: number; featuredPriceCents: number; hasCustomer: boolean };
}

export const studioApi = {
  mine: () => api<{ orgs: PartnerOrg[]; programs: Record<StudioKind, boolean>; isAdmin: boolean }>('/api/studio/mine'),
  adminOrgs: (kind: StudioKind) => api<{ orgs: PartnerOrg[] }>(`/api/admin/partner-orgs?kind=${kind}`),
  overview: (orgId: string) => api<StudioOverview>(`/api/studio/${encodeURIComponent(orgId)}`),
  saveProfile: (orgId: string, body: Partial<PartnerOrg> | Record<string, unknown>) =>
    api<{ org: PartnerOrg }>(`/api/studio/${encodeURIComponent(orgId)}/profile`, { method: 'PATCH', body }),
  checkout: (orgId: string, plan: string) => api<{ url: string }>(`/api/studio/${encodeURIComponent(orgId)}/checkout`, { body: { plan } }),
  billingPortal: (orgId: string) => api<{ url: string }>(`/api/studio/${encodeURIComponent(orgId)}/billing-portal`, { body: {} }),
};

let programsCache: Promise<Record<StudioKind, boolean>> | null = null;
/** Whether each program has launched (cached for the page's life; admins flip it rarely). */
export function usePartnerPrograms(): Record<StudioKind, boolean> | null {
  const [p, setP] = useState<Record<StudioKind, boolean> | null>(null);
  useEffect(() => {
    let live = true;
    programsCache ||= api<Record<StudioKind, boolean>>('/api/partner-programs').catch(() => { programsCache = null; return { recruiter: false, vendor: false }; });
    programsCache.then((r) => live && setP(r));
    return () => { live = false; };
  }, []);
  return p;
}
export const resetPartnerPrograms = () => { programsCache = null; };

export const STUDIO_LABEL: Record<StudioKind, string> = { recruiter: 'Recruiter Studio', vendor: 'Vendor Studio' };
export const money = (cents: number) => `$${(cents / 100).toLocaleString(undefined, { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
