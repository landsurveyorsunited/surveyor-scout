import { companies, geocodeCache, loadCompanies, notifyCompaniesChanged } from './database.ts';
import { Company } from '../types.ts';
import { generateEmbeddings } from './embedding.ts';
import { cosineSimilarity } from '../lib/vectorUtils.ts';
import { api } from './api.ts';
import { notify } from './notify.ts';

export const companyService = {
  getCompanies: (): Company[] => companies,

  /** Re-fetches the directory from the server (ratings, claims, jobs are computed there). */
  reload: () => loadCompanies(true),

  generateCompanyEmbeddings: async (companyId: string): Promise<Company | null> => {
    if (typeof window === 'undefined') return null;
    try {
      const companyIndex = companies.findIndex(c => c.id === companyId);
      if (companyIndex === -1) return null;

      const company = companies[companyIndex];
      const textToEmbed = `${company.name} ${company.tagline} ${company.services.join(' ')} ${company.cultureDescription || ''} ${company.mission || ''} ${company.specialization?.join(' ') || ''}`;
      
      // Only re-embed if text has changed
      if (company.embedding && company.lastEmbeddedText === textToEmbed) {
        return company;
      }

      const embedding = await generateEmbeddings(textToEmbed);
      if (embedding && embedding.length > 0) {
        companies[companyIndex].embedding = embedding;
        companies[companyIndex].lastEmbeddedText = textToEmbed;
        companies[companyIndex].lastEmbeddedAt = new Date().toISOString();
      }
      return companies[companyIndex];
    } catch (error) {
      console.error('Failed to generate company embeddings:', error);
      return null;
    }
  },

  generateAllCompanyEmbeddings: async (): Promise<void> => {
    if (typeof window === 'undefined') return;
    try {
      const BATCH_SIZE = 10; // Reduced from 15
      const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
      
      const companiesToEmbed = companies.filter(company => {
        const textToEmbed = `${company.name} ${company.tagline} ${company.services.join(' ')} ${company.cultureDescription || ''} ${company.mission || ''} ${company.specialization?.join(' ') || ''}`;
        return !company.embedding || company.lastEmbeddedText !== textToEmbed;
      });

      if (companiesToEmbed.length === 0) return;

      console.log(`[Embedding] Found ${companiesToEmbed.length} companies needing embedding updates.`);

      // Process in sequential batches
      for (let i = 0; i < companiesToEmbed.length; i += BATCH_SIZE) {
        // System Health Guard
        if (typeof navigator !== 'undefined' && !navigator.onLine) break;
        if (typeof document !== 'undefined' && document.hidden) break;

        const batch = companiesToEmbed.slice(i, i + BATCH_SIZE);
        console.log(`[Embedding] Processing batch ${Math.floor(i / BATCH_SIZE) + 1} of ${Math.ceil(companiesToEmbed.length / BATCH_SIZE)}`);
        
        for (const company of batch) {
          try {
            const textToEmbed = `${company.name} ${company.tagline} ${company.services.join(' ')} ${company.cultureDescription || ''} ${company.mission || ''} ${company.specialization?.join(' ') || ''}`;
            const embedding = await generateEmbeddings(textToEmbed);
            
            if (embedding && embedding.length > 0) {
              company.embedding = embedding;
              company.lastEmbeddedText = textToEmbed;
              company.lastEmbeddedAt = new Date().toISOString();
            }
          } catch (innerError) {
            console.error(`[Embedding] Failed for company ${company.id}:`, innerError);
          }
          
          // Throttled delay between individual requests
          await delay(250); // Increased from 100
        }
        
        // Larger delay between batches
        if (i + BATCH_SIZE < companiesToEmbed.length) {
          await delay(2000); // Increased from 1000
        }
      }
      
      console.log("[Embedding] All company embeddings processed.");
    } catch (error) {
      console.error("[Embedding] Bulk process failed:", error);
    }
  },

  searchCompaniesSemantically: async (query: string): Promise<Company[]> => {
    if (typeof window === 'undefined') return companies;
    try {
      const queryEmbedding = await generateEmbeddings(query);
      if (!queryEmbedding || queryEmbedding.length === 0) return companies;

      const scoredCompanies = await Promise.all(companies.map(async company => {
        const text = `${company.name} ${company.tagline} ${company.services.join(' ')} ${company.cultureDescription || ''} ${company.mission || ''} ${company.specialization?.join(' ') || ''}`;
        const embedding = company.embedding || (await generateEmbeddings(text));
        const score = embedding ? cosineSimilarity(queryEmbedding, embedding) : 0;
        return { ...company, relevanceScore: score };
      }));

      return scoredCompanies
        .filter(c => (c.relevanceScore || 0) > 0.1) // Minimum threshold
        .sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
    } catch (error) {
      console.error('Semantic search failed:', error);
      return companies;
    }
  },

  /**
   * Owner/admin edit. Apply only fields returned by the server after saving.
   */
  updateCompany: async (companyId: string, updatedFields: Partial<Company>): Promise<Company | null> => {
    const idx = companies.findIndex((c) => c.id === companyId);
    if (idx === -1) return null;
    const { company } = await api<{ company: Partial<Company> }>(`/api/companies/${encodeURIComponent(companyId)}`, { method: 'PATCH', body: updatedFields });
    const updated = { ...companies[idx], ...company } as Company;
    companies[idx] = updated;
    notifyCompaniesChanged();
    return updated;
  },

  /** Admin: flips the "license verified" status. */
  verifyCompany: async (companyId: string): Promise<Company | null> => {
    const company = companies.find((c) => c.id === companyId);
    if (!company) throw new Error('Company not found.');
    await api(`/api/companies/${encodeURIComponent(companyId)}/verify`, { body: { status: company.isVerified ? 'rejected' : 'approved' } });
    await loadCompanies(true);
    return companies.find((c) => c.id === companyId) || null;
  },

  /**
   * Owner (or claimant) asks for license verification. Goes into the admin review
   * queue; nothing is marked verified until an admin approves it.
   */
  submitVerificationRequest: async (
    companyId: string,
    documentDataUrl: string,
    details: { licenseNumber?: string; state?: string; expiryDate?: string; contactName?: string; aiCheck?: string } = {}
  ): Promise<'pending'> => {
    const company = companies.find((c) => c.id === companyId);
    await api('/api/claims', {
      body: {
        companyId,
        contactName: details.contactName,
        licenseNumber: details.licenseNumber || 'see document',
        licenseState: details.state || company?.address.state || '',
        note: details.expiryDate ? `License expires ${details.expiryDate}` : '',
        aiCheck: details.aiCheck,
        document: documentDataUrl ? { name: 'license-document', type: documentDataUrl.slice(5, documentDataUrl.indexOf(';')) || 'application/octet-stream', dataUrl: documentDataUrl } : undefined,
      },
    });
    await loadCompanies(true);
    return 'pending';
  },

  /** Admin: approve or reject a firm's license verification directly. */
  /** Admin: feature or un-feature a firm. `until` is an optional ISO date when the feature ends. */
  setFeatured: async (companyId: string, value: boolean, until?: string): Promise<void> => {
    await api(`/api/companies/${encodeURIComponent(companyId)}/feature`, { body: { value, until } });
    await loadCompanies(true);
  },

  updateVerificationStatus: async (
    companyId: string,
    status: 'approved' | 'rejected',
    reason?: string,
    details?: { licenseNumber?: string; state?: string; expiryDate?: string }
  ): Promise<Company | null> => {
    await api(`/api/companies/${encodeURIComponent(companyId)}/verify`, { body: { status, reason, ...details } });
    await loadCompanies(true);
    return companies.find((c) => c.id === companyId) || null;
  },

  /** Signed-in user adds a firm; it starts unverified with an ownership claim pending review. */
  addCompany: async (companyData: any): Promise<Company> => {
    const city = companyData.city || companyData.address?.city;
    const state = companyData.state || companyData.address?.state;
    const location = geocodeCache[`${city}, ${state}`] || geocodeCache[`Center, ${state}`] || { lat: 39.8283, lng: -98.5795 };
    const services = Array.isArray(companyData.services)
      ? companyData.services
      : companyData.services
      ? String(companyData.services).split(/[,;]/).map((s: string) => s.trim()).filter(Boolean)
      : [];
    const res = await api<{ company: Company }>('/api/companies', {
      body: {
        name: companyData.name,
        tagline: companyData.tagline || services.slice(0, 3).join(' · '),
        logoUrl: companyData.logoUrl || null,
        email: companyData.email || '',
        contactPerson: companyData.contactPerson || '',
        phone: companyData.phone || '',
        website: companyData.website || '',
        address: { street: companyData.street || companyData.address?.street || '', city, state, zip: companyData.zip || companyData.address?.zip || '' },
        location,
        services,
        certifications: Array.isArray(companyData.certifications) ? companyData.certifications : [],
        yearsInBusiness: Number(companyData.yearsInBusiness) || undefined,
        availability: 'available',
      },
    });
    await loadCompanies(true);
    return companies.find((c) => c.id === res.company.id) || res.company;
  },

  /** Admin: remove firms from the directory. */
  removeCompanies: async (companyIds: string[]): Promise<void> => {
    for (const id of companyIds) await api(`/api/companies/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadCompanies(true);
  },

  deleteCompany: (companyId: string): Promise<void> => companyService.removeCompanies([companyId]),

  onCompaniesChange: (callback: (newCompanies: Company[]) => void): () => void => {
    callback(companies);
    return () => {};
  }
};
