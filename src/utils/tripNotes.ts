// What a visitor notes about their own trip (kept on this device only), and their home city for travel.
export type TripNotes = { hotel?: string; flights?: string };
export type Place = { city: string; state: string; lat?: number; lng?: number };

const NOTES = (id: string) => `travel:notes:${id}`;
const ORIGIN = 'travel:origin';

const read = <T,>(k: string): T | null => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const write = (k: string, v: unknown) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };

export const getTripNotes = (eventId: string): TripNotes => read<TripNotes>(NOTES(eventId)) || {};
export const setTripNotes = (eventId: string, n: TripNotes) => write(NOTES(eventId), n.hotel || n.flights ? n : null);
export const getSavedOrigin = (): Place | null => read<Place>(ORIGIN);
export const setSavedOrigin = (p: Place | null) => write(ORIGIN, p);

/** "Austin, TX" → { city, state }; null if it isn't "City, ST". */
export const parsePlace = (s: string): Place | null => {
  const m = /^\s*([^,]{2,}?)\s*,\s*([A-Za-z]{2})\s*$/.exec(s || '');
  return m ? { city: m[1], state: m[2].toUpperCase() } : null;
};

/** Lines added to the downloaded calendar file. */
export const tripNoteLines = (eventId: string): string[] => {
  const n = getTripNotes(eventId);
  return [n.hotel && `Hotel: ${n.hotel}`, n.flights && `Flights: ${n.flights}`].filter(Boolean) as string[];
};
