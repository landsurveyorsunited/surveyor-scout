import { companies, loadCompanies, notifyCompaniesChanged } from './database.ts';
import { Job } from '../types.ts';
import { api } from './api.ts';
import { notify } from './notify.ts';

/**
 * Jobs live on the server and belong to a firm. Only the firm's approved owner
 * (or an admin) can post, edit or remove them — the server enforces this.
 * Local state changes only after the server confirms the write.
 */
const findCompany = (companyId: string) => companies.find((c) => c.id === companyId);
const syncFailed = (err: any) => {
  notify(err?.message || 'Could not save the job.', 'error');
  loadCompanies(true);
};

export const jobService = {
  getJobsByCompany: (companyId: string): Job[] => findCompany(companyId)?.jobs || [],

  /** Posts a job; resolves with the saved job (or null if the server refused). */
  addJob: async (companyId: string, jobData: Omit<Job, 'id' | 'postedDate'>): Promise<Job | null> => {
    try {
      const res = await api<{ job: Job }>(`/api/companies/${encodeURIComponent(companyId)}/jobs`, { body: jobData });
      const company = findCompany(companyId);
      if (company) {
        company.jobs = [res.job, ...company.jobs];
        notifyCompaniesChanged();
      }
      return res.job;
    } catch (err) {
      syncFailed(err);
      return null;
    }
  },

  updateJob: async (companyId: string, jobId: string, updatedFields: Partial<Job>): Promise<Job | null> => {
    const company = findCompany(companyId);
    const idx = company ? company.jobs.findIndex((j) => j.id === jobId) : -1;
    if (!company || idx === -1) return null;
    try {
      const { job } = await api<{ job: Job }>(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'PATCH', body: updatedFields });
      company.jobs[idx] = job;
      notifyCompaniesChanged();
      return job;
    } catch (err) { syncFailed(err); return null; }
  },

  removeJob: async (companyId: string, jobId: string): Promise<boolean> => {
    const company = findCompany(companyId);
    if (!company || !company.jobs.some((j) => j.id === jobId)) return false;
    try {
      await api(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
      company.jobs = company.jobs.filter((j) => j.id !== jobId);
      notifyCompaniesChanged();
      return true;
    } catch (err) { syncFailed(err); return false; }
  },

  removeJobs: async (jobIds: string[]): Promise<void> => {
    for (const id of jobIds) await api(`/api/jobs/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadCompanies(true);
  },

  onJobsChange: (callback: (newJobs: Job[]) => void): (() => void) => {
    callback(companies.flatMap((c) => c.jobs));
    return () => {};
  },
};
