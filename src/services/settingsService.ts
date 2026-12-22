
// services/settingsService.ts
import { userSync } from './userSync.ts';
const SETTINGS_KEY = 'surveyorScoutSettings';

interface AppSettings {
  marvinEnabled: boolean;
}

const getSettings = (): AppSettings => {
  if (typeof window === 'undefined') return { marvinEnabled: true };
  try {
    const item = window.localStorage.getItem(SETTINGS_KEY);
    // FIX: Default marvinEnabled to true so he isn't hidden
    const defaultSettings: AppSettings = { marvinEnabled: true };
    return item ? { ...defaultSettings, ...JSON.parse(item) } : defaultSettings;
  } catch (error) {
    console.error('Error reading settings from localStorage', error);
    return { marvinEnabled: true };
  }
};

const saveSettings = (settings: AppSettings): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    userSync.touch('surveyorScoutSettings');
  } catch (error) {
    console.error('Error saving settings to localStorage', error);
  }
};

const isMarvinEnabled = (): boolean => {
  return getSettings().marvinEnabled;
};

const setMarvinEnabled = (isEnabled: boolean): void => {
  const currentSettings = getSettings();
  saveSettings({ ...currentSettings, marvinEnabled: isEnabled });
};

export const settingsService = {
  isMarvinEnabled,
  setMarvinEnabled,
};
