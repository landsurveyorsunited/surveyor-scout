import { JobAlert } from '../types.ts';
import { userSync } from './userSync.ts';

const ALERTS_KEY = 'surveyorScoutJobAlerts';

const getAlerts = (): JobAlert[] => {
  if (typeof window === 'undefined') return [];
  try {
    const item = window.localStorage.getItem(ALERTS_KEY);
    return item ? JSON.parse(item) : [];
  } catch (error) {
    console.error('Error reading job alerts from localStorage', error);
    return [];
  }
};

const saveAlerts = (alerts: JobAlert[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
    userSync.touch('surveyorScoutJobAlerts');
  } catch (error) {
    console.error('Error saving job alerts to localStorage', error);
  }
};

const addAlert = (alertData: Omit<JobAlert, 'id' | 'createdDate'>): JobAlert => {
  const currentAlerts = getAlerts();
  const newAlert: JobAlert = {
    ...alertData,
    id: `alert-${Date.now()}`,
    createdDate: new Date().toISOString(),
  };
  saveAlerts([...currentAlerts, newAlert]);
  return newAlert;
};

const removeAlert = (alertId: string): void => {
  const currentAlerts = getAlerts();
  saveAlerts(currentAlerts.filter(alert => alert.id !== alertId));
};

export const jobAlertService = {
  getAlerts,
  addAlert,
  removeAlert,
  onAlertsChange: (callback: (newAlerts: JobAlert[]) => void): () => void => {
    callback(getAlerts());
    return () => {};
  },
  add: addAlert,
  remove: removeAlert,
};
