import { api, fileToDataUrl, MAX_UPLOAD_BYTES } from './api.ts';
import { loadCompanies } from './database.ts';

export interface ClaimRequest {
  companyId: string;
  contactName: string;
  role?: string;
  phone?: string;
  email?: string;
  licenseNumber: string;
  licenseState: string;
  note?: string;
  document?: File | null;
  /** The claimant confirms they may manage this firm. */
  attest?: boolean;
}

export interface Claim {
  emailVerified?:boolean;
  emailVerifiedAt?:string;
  id: string;
  userId: string;
  username: string;
  companyId: string;
  companyName: string;
  companyLocation: string;
  status: 'pending' | 'approved' | 'rejected';
  kind?: 'claim' | 'verification';
  reason?: string;
  contactName?: string;
  role?: string;
  phone?: string;
  email?: string;
  licenseNumber?: string;
  licenseState?: string;
  note?: string;
  aiCheck?: string;
  signals?: { emailMatchesWebsite: boolean; emailMatchesListing: boolean; phoneMatchesListing: boolean; licenseStateMatches: boolean; freeEmail: boolean };
  documentUrl: string | null;
  createdAt: string;
  reviewedAt?: string;
}

/**
 * Claiming a firm = asking an admin to confirm you run it. Nothing changes on the
 * listing until an admin approves; "Verified" additionally needs the license checked.
 */
export const claimService = {
  submitClaim: async (req: ClaimRequest): Promise<void> => {
    let document;
    if (req.document) {
      if (req.document.size > MAX_UPLOAD_BYTES) throw new Error('Document is too large (max 2 MB).');
      document = { name: req.document.name, type: req.document.type, dataUrl: await fileToDataUrl(req.document) };
    }
    await api('/api/claims', { body: { ...req, document } });
    await loadCompanies(true);
  },
  withdraw: async (claimId: string): Promise<void> => {
    await api(`/api/claims/${encodeURIComponent(claimId)}`, { method: 'DELETE' });
    await loadCompanies(true);
  },
  myClaims: async (): Promise<Claim[]> => (await api<{ claims: Claim[] }>('/api/claims?mine=1')).claims,
  /** Admin queue. */
  listClaims: async (status?: 'pending' | 'approved' | 'rejected'): Promise<Claim[]> =>
    (await api<{ claims: Claim[] }>(`/api/claims${status ? `?status=${status}` : ''}`)).claims,
  /** Admin decision: approve ownership, approve + mark license verified, or reject. */
  decide: async (claimId: string, decision: 'approve' | 'approve_verify' | 'reject', reason?: string): Promise<void> => {
    await api(`/api/claims/${encodeURIComponent(claimId)}/decision`, { body: { decision, reason } });
    await loadCompanies(true);
  },
};
