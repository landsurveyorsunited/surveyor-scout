import { Company, JobWithCompanyInfo } from "../types.ts";
import { companyService } from "./companyService.ts";
import { safeFetch } from "../utils/apiUtils.ts";
import { handleError } from "../utils/errorHandling.ts";

import { API_URL } from '../utils/apiUtils.ts';

export const searchService = {
    semanticSearchCompanies: async (query: string, companies: Company[]): Promise<Company[]> => {
        if (typeof window === 'undefined') return companies;
        if (!query) return companies;
        try {
            // Use the companyService's semantic search which uses vector embeddings
            return await companyService.searchCompaniesSemantically(query);
        } catch (e) {
            handleError(e, 'searchService:semanticSearchCompanies');
            // Fallback to basic string match
            const lowerQuery = query.toLowerCase();
            return companies.filter(c => 
                c.name.toLowerCase().includes(lowerQuery) || 
                c.services.some(s => s.toLowerCase().includes(lowerQuery)) ||
                c.address.city.toLowerCase().includes(lowerQuery) ||
                c.address.state.toLowerCase().includes(lowerQuery)
            );
        }
    },

    semanticSearchJobs: async (query: string, jobs: JobWithCompanyInfo[]): Promise<JobWithCompanyInfo[]> => {
        if (typeof window === 'undefined') return jobs;
        if (!query) return jobs;
        try {
            const prompt = `
            Extract search intent from: "${query}".
            Return JSON:
            {
              "role": string | null,
              "location": string | null,
              "skills": string[]
            }
            `;
            
            const data = await safeFetch<any>(`${API_URL}/ai/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    prompt,
                    config: { responseMimeType: "application/json" }
                })
            });

            if (!data) throw new Error("Search API failed");
            const filters = JSON.parse(data.text || '{}');

            return jobs.map(job => {
                let relevance = 0;
                const jobText = (job.title + " " + job.description + " " + job.location).toLowerCase();
                
                if (filters.role && jobText.includes(filters.role.toLowerCase())) relevance += 10;
                if (filters.location && job.location.toLowerCase().includes(filters.location.toLowerCase())) relevance += 10;
                if (filters.skills) {
                    filters.skills.forEach((s: string) => {
                        if (jobText.includes(s.toLowerCase())) relevance += 5;
                    });
                }
                // Basic text match fallback
                if (jobText.includes(query.toLowerCase())) relevance += 2;

                return { ...job, relevanceScore: relevance };
            }).filter(j => (j.relevanceScore || 0) > 0).sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));

        } catch (e) {
            handleError(e, 'searchService:semanticSearchJobs');
            return jobs.filter(j => j.title.toLowerCase().includes(query.toLowerCase()));
        }
    }
};
