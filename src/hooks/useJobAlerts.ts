import { useState, useEffect, useCallback } from 'react';
import { JobAlert } from '../types.ts';
import { jobAlertService } from '../services/jobAlertService.ts';
import { onUserDataChange } from '../services/userSync.ts';

export const useJobAlerts = () => {
  const [alerts, setAlerts] = useState<JobAlert[]>([]);

  useEffect(() => {
    setAlerts(jobAlertService.getAlerts());
    return onUserDataChange('surveyorScoutJobAlerts', () => setAlerts(jobAlertService.getAlerts()));
  }, []);

  const addAlert = useCallback((alertData: Omit<JobAlert, 'id' | 'createdDate'>) => {
    jobAlertService.addAlert(alertData);
    setAlerts(jobAlertService.getAlerts());
  }, []);

  const removeAlert = useCallback((alertId: string) => {
    jobAlertService.removeAlert(alertId);
    setAlerts(jobAlertService.getAlerts());
  }, []);

  return {
    alerts,
    addAlert,
    removeAlert,
  };
};