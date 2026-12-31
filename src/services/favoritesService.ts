// services/favoritesService.ts
import { userSync } from './userSync.ts';
import type { Company } from '../types.ts';
const FAVORITES_KEY = 'surveyorScoutFavorites';
/** Fired on window after this tab changes the saved list or notes. */
export const FAVORITES_EVENT = 'scout:favorites';
/** Per-firm extras: when it was saved and a private note. Firms saved before this have no date. */
const META_KEY = 'surveyorScoutFavoriteMeta';
export type FavoriteMeta = Record<string, { savedAt?: string; note?: string }>;

const getMeta = (): FavoriteMeta => {
  try {
    const m = JSON.parse(window.localStorage.getItem(META_KEY) || '{}');
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  } catch { return {}; }
};
const saveMeta = (meta: FavoriteMeta) => {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(meta));
    userSync.touch('surveyorScoutFavoriteMeta');
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  } catch (error) {
    console.error('Error saving favorite notes', error);
  }
};
const setNote = (companyId: string, note: string) => {
  const meta = getMeta();
  meta[companyId] = { ...meta[companyId], note: note.slice(0, 2000) };
  saveMeta(meta);
};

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
    window.dispatchEvent(new Event(FAVORITES_EVENT));
  } catch (error) {
    console.error('Error saving favorites to localStorage', error);
  }
};

const addFavorite = (companyId: string): void => {
  const currentFavorites = getFavorites();
  if (!currentFavorites.includes(companyId)) {
    saveFavorites([...currentFavorites, companyId]);
    const meta = getMeta();
    meta[companyId] = { ...meta[companyId], savedAt: new Date().toISOString() };
    saveMeta(meta);
  }
};

const removeFavorite = (companyId: string): void => {
  removeMany([companyId]);
};

const removeMany = (ids: string[]): void => {
  const drop = new Set(ids);
  saveFavorites(getFavorites().filter(id => !drop.has(id)));
  const meta = getMeta();
  if (ids.some((id) => id in meta)) { ids.forEach((id) => delete meta[id]); saveMeta(meta); }
};

/** Adds several at once (a shared list), keeping the ones already saved. */
const addMany = (ids: string[]): void => {
  const current = getFavorites();
  const fresh = ids.filter((id) => !current.includes(id));
  if (!fresh.length) return;
  saveFavorites([...current, ...fresh]);
  const meta = getMeta();
  const at = new Date().toISOString();
  fresh.forEach((id) => { meta[id] = { ...meta[id], savedAt: at }; });
  saveMeta(meta);
};

const isFavorite = (companyId: string): boolean => {
  return getFavorites().includes(companyId);
};

export const favoritesService = {
  getFavorites,
  addFavorite,
  removeFavorite,
  removeMany,
  addMany,
  isFavorite,
  getMeta,
  setNote,
};

const listedOk = (c?: Company) => !!c && !c.isPendingApproval && !(c as any).hiddenFromDirectory;

/** Saved ids split into firms still in the directory and ones that are gone (known only once the directory has loaded). */
export function listedFavorites(ids: string[], companies: Company[], loaded: boolean) {
  const byId = new Map(companies.map((c) => [c.id, c]));
  const listed: Company[] = [];
  const missing: string[] = [];
  ids.forEach((id) => { const c = byId.get(id); if (listedOk(c)) listed.push(c!); else if (loaded) missing.push(id); });
  return { listed, missing };
}

