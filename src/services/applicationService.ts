import { JobWithCompanyInfo, StoredApplication, ApplicationStatus } from '../types.ts';
import { api, ApiError, fileToDataUrl, MAX_UPLOAD_BYTES } from './api.ts';
import { saveOfflineApplication, getOfflineApplications, deleteOfflineApplication } from './indexedDbUtils.ts';
import { validators } from '../utils/validators.ts';

/**
 * Job applications are stored on the server. Applicants must be signed in;
 * the firm's approved owner sees applicants and moves them through stages;
 * résumés are private files only the applicant, the firm owner and admins can open.
 */
function applyKeyFor(jobId: string): string {
  const k = `surveyorScoutApplyKey:${jobId}`;
  try {
    const existing = localStorage.getItem(k);
    if (existing) return existing;
    const fresh = `${jobId}:${crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)}`;
    localStorage.setItem(k, fresh);
    return fresh;
  } catch { return `${jobId}:session`; }
}

export const applicationService = {
  submitApplication: async (
    job: JobWithCompanyInfo,
    formData: { name: string; email: string; phone?: string; resume: File; coverLetter?: string; userId?: string }
  ): Promise<{ success: true; offline: boolean; application: StoredApplication }> => {
    const fileValidation = await validators.validateResumeFile(formData.resume, formData.resume.name);
    if (!fileValidation.valid) throw new Error(fileValidation.error || 'Invalid resume file.');
    if (formData.resume.size > MAX_UPLOAD_BYTES) throw new Error('Résumé is too large (max 2 MB).');

    const isJson = formData.resume.type === 'application/json' || formData.resume.name.endsWith('.json');
    const resumeText = isJson ? (await formData.resume.text()).slice(0, 20000) : '';
    const body = {
        // The same key is reused for every retry of this application (double clicks, dropped connections,
        // the offline queue), so the server returns the first submission instead of creating a second.
        idempotencyKey: applyKeyFor(job.id),
        name: validators.sanitizeText(formData.name),
        email: validators.sanitizeText(formData.email),
        phone: formData.phone ? validators.sanitizeText(formData.phone) : undefined,
        coverLetter: validators.sanitizeText(formData.coverLetter || ''),
        resumeText,
        resume: {
          name: validators.sanitizeFileName(formData.resume.name),
          type: formData.resume.type || 'application/octet-stream',
          dataUrl: await fileToDataUrl(formData.resume),
        },
    };
    const queueOffline = async () => {
      const id = `offline-${Date.now()}`;
      await saveOfflineApplication({
        id, jobId: job.id, jobTitle: job.title, companyName: job.companyName,
        applicantName: body.name, applicantEmail: body.email,
        resumeFileName: body.resume.name, resumeFileType: body.resume.type,
        coverLetter: body.coverLetter, date: new Date().toISOString(), status: 'pending', payload: body,
      });
      return { success: true as const, offline: true, application: { id, jobId: job.id, jobTitle: job.title, companyName: job.companyName, status: 'Applied', date: new Date().toISOString() } as any };
    };
    if (typeof navigator !== 'undefined' && !navigator.onLine) return queueOffline();
    try {
      const res = await api<{ application: StoredApplication }>(`/api/jobs/${encodeURIComponent(job.id)}/apply`, { body });
      return { success: true, offline: false, application: res.application };
    } catch (e) {
      // A dropped connection (not a refusal from the server) queues the application to send later.
      if (!(e instanceof ApiError) && e instanceof TypeError) return queueOffline();
      throw e;
    }
  },

  /** Firm owner / admin: everyone who applied to this firm's jobs. */
  getApplicationsByCompany: async (companyId: string, _companyName?: string): Promise<StoredApplication[]> => {
    try {
      return (await api<{ applications: StoredApplication[] }>(`/api/companies/${encodeURIComponent(companyId)}/applications`)).applications;
    } catch {
      return [];
    }
  },

  /** The signed-in applicant's own applications, with the employer's current stage. */
  getApplicationsByUser: async (_userId?: string, _email?: string): Promise<StoredApplication[]> => {
    try {
      return (await api<{ applications: StoredApplication[] }>('/api/applications/mine')).applications;
    } catch {
      return [];
    }
  },

  updateApplicationStage: async (
    applicationId: string,
    status: ApplicationStatus,
    employerNotes?: string,
    interviewDate?: string,
    interviewLabel?: string
  ): Promise<void> => {
    await api(`/api/applications/${encodeURIComponent(applicationId)}`, {
      method: 'PATCH',
      body: { status, employerNotes, interviewDate, interviewLabel },
    });
  },

  /** Sends applications that were written while offline. Runs on load and whenever the browser comes back online. */
  syncPendingApplications: async (): Promise<{ syncedCount: number }> => {
    let syncedCount = 0;
    let queued: Awaited<ReturnType<typeof getOfflineApplications>> = [];
    try { queued = await getOfflineApplications(); } catch { return { syncedCount }; }
    for (const app of queued) {
      if (app.status === 'failed' || !app.payload) continue;
      try {
        await api(`/api/jobs/${encodeURIComponent(app.jobId)}/apply`, { body: app.payload });
        await deleteOfflineApplication(app.id);
        syncedCount++;
      } catch (e) {
        if (e instanceof ApiError && e.status < 500) {
          // Refused (already applied, job closed, signed out…): stop retrying, keep it for reference.
          await saveOfflineApplication({ ...app, status: 'failed', error: e.message }).catch(() => {});
        }
      }
    }
    return { syncedCount };
  },
};

if (typeof window !== 'undefined') {
  const sync = () => { applicationService.syncPendingApplications().catch(() => {}); };
  window.addEventListener('online', sync);
  setTimeout(sync, 4000);
}
