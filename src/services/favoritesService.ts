// services/favoritesService.ts
import { userSync } from './userSync.ts';
const FAVORITES_KEY = 'surveyorScoutFavorites';

const getFavorites = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const item = window.localStorage.getItem(FAVORITES_KEY);
    return item ? JSON.parse(item) : [];
  } catch (error) {
    console.error('Error reading favorites from localStorage', error);
    return [];
  }
};

const saveFavorites = (favorites: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const value = JSON.stringify(Array.from(new Set(favorites))); // Ensure no duplicates
    window.localStorage.setItem(FAVORITES_KEY, value);
    userSync.touch('surveyorScoutFavorites');
  } catch (error) {
    console.error('Error saving favorites to localStorage', error);
  }
};

const addFavorite = (companyId: string): void => {
  const currentFavorites = getFavorites();
  if (!currentFavorites.includes(companyId)) {
    saveFavorites([...currentFavorites, companyId]);
  }
};

const removeFavorite = (companyId: string): void => {
  const currentFavorites = getFavorites();
  saveFavorites(currentFavorites.filter(id => id !== companyId));
};

const isFavorite = (companyId: string): boolean => {
  return getFavorites().includes(companyId);
};

export const favoritesService = {
  getFavorites,
  addFavorite,
  removeFavorite,
  isFavorite,
};
