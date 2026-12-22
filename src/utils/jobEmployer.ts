import type { Job } from '../types.ts';

/** The employer a job seeker sees: the client for agency listings, otherwise the firm. */
export function jobEmployerName(job: Pick<Job, 'postedByAgency' | 'confidentialClient' | 'clientName'>, firmName: string): string {
  if (!job.postedByAgency) return firmName;
  return job.confidentialClient ? 'Confidential client' : job.clientName || 'Confidential client';
}

/** The directory profile a job's employer name links to; null when the client is confidential or unlisted. */
export function jobEmployerProfileId(job: Pick<Job, 'postedByAgency' | 'confidentialClient' | 'clientCompanyId' | 'companyId'>): string | null {
  if (!job.postedByAgency) return job.companyId || null;
  return job.confidentialClient ? null : job.clientCompanyId || null;
}
