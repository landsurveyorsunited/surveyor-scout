
import { TrackedApplication, ApplicationStatus, ApplicationReminder } from '../types.ts';
import { userSync } from './userSync.ts';

const APPLICATIONS_KEY = 'surveyorScoutApplications';

const getApplications = (): TrackedApplication[] => {
  if (typeof window === 'undefined') return [];
  try {
    const item = window.localStorage.getItem(APPLICATIONS_KEY);
    return item ? JSON.parse(item) : [];
  } catch (error) {
    console.error('Error reading applications from localStorage', error);
    return [];
  }
};

const saveApplications = (applications: TrackedApplication[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(applications));
    userSync.touch('surveyorScoutApplications');
  } catch (error) {
    console.error('Error saving applications to localStorage', error);
  }
};

const trackApplication = (jobId: string, jobTitle: string, companyName: string, status: ApplicationStatus = 'Applied'): void => {
  const currentApps = getApplications();
  if (!currentApps.some(app => app.jobId === jobId)) {
    const newApp: TrackedApplication = {
      id: Math.random().toString(36).substring(2, 11),
      jobId,
      jobTitle,
      companyName,
      status,
      appliedDate: new Date().toISOString(),
      notes: '',
      reminders: []
    };
    saveApplications([...currentApps, newApp]);
  }
};

const updateApplicationStatus = (id: string, status: ApplicationStatus): void => {
  const currentApps = getApplications();
  const appIndex = currentApps.findIndex(app => app.jobId === id || app.id === id);
  if (appIndex !== -1) {
    currentApps[appIndex].status = status;
    saveApplications(currentApps);
  }
};

const updateApplicationNotes = (id: string, notes: string): void => {
  const currentApps = getApplications();
  const appIndex = currentApps.findIndex(app => app.jobId === id || app.id === id);
  if (appIndex !== -1) {
    currentApps[appIndex].notes = notes;
    saveApplications(currentApps);
  }
};

const updateApplicationReminders = (id: string, reminders: ApplicationReminder[]): void => {
  const currentApps = getApplications();
  const appIndex = currentApps.findIndex(app => app.jobId === id || app.id === id);
  if (appIndex !== -1) {
    currentApps[appIndex].reminders = reminders;
    saveApplications(currentApps);
  }
};

const untrackApplication = (id: string): void => {
  const currentApps = getApplications();
  saveApplications(currentApps.filter(app => app.jobId !== id && app.id !== id));
};

const getTrackedApplication = (id: string): TrackedApplication | undefined => {
  return getApplications().find(app => app.jobId === id || app.id === id);
};

export const applicationTrackerService = {
  getApplications,
  saveApplications,
  trackApplication,
  updateApplicationStatus,
  updateApplicationNotes,
  updateApplicationReminders,
  untrackApplication,
  getTrackedApplication,
  reorderApplications: (applications: TrackedApplication[]) => {
    saveApplications(applications);
  }
};
