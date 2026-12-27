
import { useState, useEffect, useCallback } from 'react';
import { TrackedApplication, ApplicationStatus, ApplicationReminder } from '../types.ts';
import { applicationTrackerService } from '../services/applicationTrackerService.ts';
import { applicationService } from '../services/applicationService.ts';
import { onUserDataChange } from '../services/userSync.ts';

const toTrackerStatus = (s: string): ApplicationStatus => {
  if (s === 'Hired') return 'Offer';
  if (s === 'Screening') return 'Interviewing';
  if (['Applied', 'Interviewing', 'Offer', 'Rejected', 'Withdrawn'].includes(s)) return s as ApplicationStatus;
  const k = (s || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  if (k === 'withdrawn' || k === 'withdrew') return 'Withdrawn';
  if (k === 'rejected' || k === 'not selected' || k === 'declined' || k === 'closed') return 'Rejected';
  return 'Applied';
};

export const useApplicationTracker = (userId?: string) => {
  const [trackedApplications, setTrackedApplications] = useState<TrackedApplication[]>([]);

  useEffect(() => onUserDataChange('surveyorScoutApplications', () => setTrackedApplications(applicationTrackerService.getApplications())), []);

  useEffect(() => {
    setTrackedApplications(applicationTrackerService.getApplications());
    if (!userId) return;
    // Pull the employer's latest stage for every application this account sent.
    let active = true;
    applicationService.getApplicationsByUser(userId).then((serverApps) => {
      if (!active || serverApps.length === 0) return;
      for (const app of serverApps) {
        const tracked = applicationTrackerService.getApplications().find((t) => t.jobId === app.jobId);
        if (!tracked) applicationTrackerService.trackApplication(app.jobId, app.jobTitle, app.companyName, toTrackerStatus(app.status));
        else if (app.status !== 'Applied') applicationTrackerService.updateApplicationStatus(tracked.id, toTrackerStatus(app.status));
      }
      setTrackedApplications(applicationTrackerService.getApplications());
    });
    return () => { active = false; };
  }, [userId]);

  const trackApplication = useCallback((jobId: string, jobTitle: string, companyName: string) => {
    applicationTrackerService.trackApplication(jobId, jobTitle, companyName);
    setTrackedApplications(applicationTrackerService.getApplications());
  }, []);

  const updateApplicationStatus = useCallback((jobId: string, status: ApplicationStatus) => {
    applicationTrackerService.updateApplicationStatus(jobId, status);
    setTrackedApplications(applicationTrackerService.getApplications());
  }, []);

  const updateApplicationNotes = useCallback((jobId: string, notes: string) => {
    applicationTrackerService.updateApplicationNotes(jobId, notes);
    setTrackedApplications(applicationTrackerService.getApplications());
  }, []);

  const updateApplicationReminders = useCallback((jobId: string, reminders: ApplicationReminder[]) => {
    applicationTrackerService.updateApplicationReminders(jobId, reminders);
    setTrackedApplications(applicationTrackerService.getApplications());
  }, []);

  const untrackApplication = useCallback((jobId: string) => {
    applicationTrackerService.untrackApplication(jobId);
    setTrackedApplications(applicationTrackerService.getApplications());
  }, []);

  return {
    trackedApplications,
    trackApplication,
    updateApplicationStatus,
    updateApplicationNotes,
    updateApplicationReminders,
    untrackApplication,
  };
};
