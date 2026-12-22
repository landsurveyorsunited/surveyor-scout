
import { AppEvent } from '../types.ts';
import { userSync, onUserDataChange } from './userSync.ts';
import { db, collection, doc, getDocs, setDoc, updateDoc, deleteDoc } from './docStore.ts';
import { geocodeCache } from './database.ts';
import { getStateFlagUrl } from '../utils/flags.ts';
import { auth } from './session.ts';
import { handleFirestoreError, OperationType } from './firestoreUtils.ts';
import { safeFetch, API_URL, resilientFetch } from '../utils/apiUtils.ts';
import { events2027 } from '../data/events2027.ts';

const RSVP_KEY = 'surveyorScout_RSVPs';
const GOOGLE_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRJEGD6AnrO5Y81Gdoa-qAsAHiJd4GEYf6JOv_QapAUjBTYldZ8j5bDCIifNQsNwOO9XgsSbu23ISzz/pub?gid=2060212565&single=true&output=csv';

// Initial static data
const staticEvents: AppEvent[] = [

    // 2026 EVENTS
    { 
        id: 'nsps-spring-26', 
        title: 'NSPS Spring Business Meeting 2026', 
        organizer: 'NSPS',
        date: '2026-04-12', 
        endDate: '2026-04-15',
        location: 'Arlington, VA', 
        city: 'Arlington',
        state: 'VA',
        coordinates: { lat: 38.8799, lng: -77.1067 },
        type: 'Meeting',
        credits: '8 PDH', 
        description: 'Annual Spring business meetings for the National Society of Professional Surveyors. Includes Lobby Day on Capitol Hill.', 
        attendees: [],
        link: 'https://www.nsps.us.com/',
        imageUrl: getStateFlagUrl('VA'),
        slug: 'nsps-spring-business-meeting-2026'
    },
    { 
        id: 'nsps-student-26', 
        title: 'NSPS Student Competition 2026', 
        organizer: 'NSPS',
        date: '2026-04-13', 
        location: 'Washington, DC', 
        city: 'Washington',
        state: 'DC',
        coordinates: { lat: 38.8951, lng: -77.0364 },
        type: 'Social',
        description: 'Annual student competition featuring field exercises and computing challenges for surveying programs nationwide.', 
        attendees: [],
        imageUrl: getStateFlagUrl('DC'),
        slug: 'nsps-student-competition-2026'
    },
    // 2027 EVENTS
    ...events2027.map((e): AppEvent => ({ ...e, attendees: [], imageUrl: e.state ? getStateFlagUrl(e.state) : undefined })),
];

// Same event from two sources (e.g. the Google Sheet and the built-in list) — match on title.
const titleKey = (t?: string) => (t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isDuplicate = (candidate: AppEvent) =>
    events.some(e => e.id === candidate.id || (titleKey(e.title) === titleKey(candidate.title) && e.date === candidate.date));

// Helper to load persistent RSVPs
const loadPersistedRSVPs = (): Record<string, string[]> => {
    if (typeof window === 'undefined') return {};
    try {
        const stored = window.localStorage.getItem(RSVP_KEY);
        return stored ? JSON.parse(stored) : {};
    } catch {
        return {};
    }
};

const saveRSVPs = (data: Record<string, string[]>) => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(RSVP_KEY, JSON.stringify(data));
    userSync.touch('surveyorScout_RSVPs');
};

let events: AppEvent[] = [...staticEvents];
let listeners: ((events: AppEvent[]) => void)[] = [];

const notifyListeners = () => {
    const sorted = [...events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    listeners.forEach(l => l(sorted));
};

// Apply persisted RSVPs to in-memory events on load
const applyRSVPs = () => {
    if (typeof window === 'undefined') return;
    const rsvps = loadPersistedRSVPs();
    events.forEach(e => {
        if (rsvps[e.id]) {
            e.attendees = [...new Set([...e.attendees, ...rsvps[e.id]])];
        }
    });
};
if (typeof window !== 'undefined') {
    applyRSVPs();
    // When the account's RSVPs arrive from the server, show them.
    onUserDataChange('surveyorScout_RSVPs', () => { applyRSVPs(); notifyListeners(); });
}

// CSV Parser Helper
const parseCSV = (text: string) => {
    const lines = text.split('\n').filter(line => line.trim() !== '');
    if (lines.length < 2) return [];

    // Simple CSV parser handling quotes
    const parseLine = (line: string) => {
        const result = [];
        let start = 0;
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            if (line[i] === '"') {
                inQuotes = !inQuotes;
            } else if (line[i] === ',' && !inQuotes) {
                result.push(line.substring(start, i).replace(/^"|"$/g, '').trim());
                start = i + 1;
            }
        }
        result.push(line.substring(start).replace(/^"|"$/g, '').trim());
        return result;
    };

    // Header mapping based on request:
    // event_id, event_name, organizer, start_date, end_date, state, city, venue, in_person, registration_url, source_url, ce_credits, cost, contact, keywords, scrape_date, confidence, notes
    
    // Skip header row and parse
    const parsedEvents: AppEvent[] = lines.slice(1).map((line, index) => {
        const cols = parseLine(line);
        // Safety check for column length
        if (cols.length < 5) return null;

        const city = cols[6];
        const state = cols[5];
        const locationStr = `${cols[7] ? cols[7] + ', ' : ''}${city}, ${state}`;
        
        // Attempt to geocode based on cache
        let coordinates = undefined;
        if (city && state) {
            const geoKey = `${city}, ${state}`;
            coordinates = geocodeCache[geoKey];
            // Fallback: try finding state center if city not found
            if (!coordinates && geocodeCache[`Center, ${state}`]) {
                coordinates = geocodeCache[`Center, ${state}`];
            }
        }

        return {
            id: cols[0] || `csv-evt-${index}`,
            title: cols[1] || 'Untitled Event',
            organizer: cols[2],
            date: cols[3], // Expecting ISO or parseable date string
            endDate: cols[4],
            state: cols[5],
            city: cols[6],
            venue: cols[7],
            inPerson: cols[8]?.toLowerCase() === 'true' || cols[8]?.toLowerCase() === 'yes',
            link: cols[9],
            sourceUrl: cols[10],
            credits: cols[11],
            cost: cols[12],
            contact: cols[13],
            keywords: cols[14] ? cols[14].split(',').map(s => s.trim()) : [],
            scrapeDate: cols[15],
            confidence: cols[16],
            description: cols[17] || '',
            location: locationStr,
            coordinates: coordinates,
            type: (cols[1]?.toLowerCase().includes('conference') ? 'Conference' : 'Meeting') as any, // Simple inference
            attendees: [],
            imageUrl: getStateFlagUrl(state || locationStr), // Dynamic Flag URL
            slug: (cols[1] || 'untitled-event').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
        };
    }).filter(e => e !== null) as AppEvent[];

    return parsedEvents;
};



// Events members add in the app are stored on the server ('events' collection, public read).
const communityEventIds = new Set<string>();
const loadCommunityEvents = async () => {
    try {
        const snap = await getDocs(collection(db, 'events'));
        let changed = false;
        snap.docs.forEach((d: any) => {
            const data = d.data() as AppEvent;
            communityEventIds.add(d.id);
            if (!events.find(e => e.id === d.id)) {
                events.push({ ...data, id: d.id, attendees: Array.isArray(data.attendees) ? data.attendees : [] });
                changed = true;
            }
        });
        if (changed) { applyRSVPs(); notifyListeners(); }
    } catch (e) {
        console.warn('Could not load community events.', e);
    }
};
if (typeof window !== 'undefined') loadCommunityEvents();

let externalFetch: Promise<AppEvent[]> | null = null;
let externalFetchAt = 0;

export const eventService = {
    onEventsChange: (callback: (events: AppEvent[]) => void) => {
        listeners.push(callback);
        callback([...events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()));
        return () => {
            listeners = listeners.filter(l => l !== callback);
        };
    },

    getEvents: (): AppEvent[] => {
        return [...events].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    },
    
    rsvp: (eventId: string, userId: string): boolean => {
        try {
            const event = events.find(e => e.id === eventId);
            if (event) {
                const currentRsvps = loadPersistedRSVPs();
                if (!currentRsvps[eventId]) currentRsvps[eventId] = [];

                if (!event.attendees.includes(userId)) {
                    // Add
                    event.attendees.push(userId);
                    currentRsvps[eventId].push(userId);
                    saveRSVPs(currentRsvps);
                    notifyListeners();
                    return true;
                } else {
                    // Remove (Toggle off)
                    event.attendees = event.attendees.filter(id => id !== userId);
                    currentRsvps[eventId] = currentRsvps[eventId].filter(id => id !== userId);
                    saveRSVPs(currentRsvps);
                    notifyListeners();
                    return false;
                }
            }
            return false;
        } catch (error) {
            return handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}/rsvp`);
        }
    },

    addEvent: (eventData: Omit<AppEvent, 'id' | 'attendees' | 'slug'>): AppEvent => {
        try {
            const slug = eventData.title.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
            const newEvent: AppEvent = {
                ...eventData,
                id: `evt-${Date.now()}`,
                attendees: [],
                imageUrl: getStateFlagUrl(eventData.state || eventData.location),
                slug
            };
            events.push(newEvent);
            communityEventIds.add(newEvent.id);
            notifyListeners();
            // Saved to the server so the event survives a reload and everyone can see it.
            setDoc(doc(db, 'events', newEvent.id), { ...newEvent, attendees: [] })
                .catch(e => console.warn('Event saved on this device only; could not reach the server.', e));
            return newEvent;
        } catch (error) {
            return handleFirestoreError(error, OperationType.CREATE, 'events');
        }
    },

    updateEvent: (eventId: string, updatedData: Partial<AppEvent>): AppEvent | null => {
        try {
            const index = events.findIndex(e => e.id === eventId);
            if (index !== -1) {
                // Recalculate image if location/state changed
                if (updatedData.state || updatedData.location) {
                    updatedData.imageUrl = getStateFlagUrl((updatedData.state || updatedData.location || ''));
                }
                events[index] = { ...events[index], ...updatedData };
                notifyListeners();
                if (communityEventIds.has(eventId)) {
                    const { attendees: _a, ...patch } = updatedData as any;
                    updateDoc(doc(db, 'events', eventId), patch).catch(e => console.warn('Could not save event change to the server.', e));
                }
                return events[index];
            }
            return null;
        } catch (error) {
            return handleFirestoreError(error, OperationType.UPDATE, `events/${eventId}`);
        }
    },

    deleteEvent: (eventId: string): void => {
        try {
            events = events.filter(e => e.id !== eventId);
            notifyListeners();
            if (communityEventIds.has(eventId)) {
                deleteDoc(doc(db, 'events', eventId)).catch(e => console.warn('Could not delete event on the server.', e));
            }
        } catch (error) {
            handleFirestoreError(error, OperationType.DELETE, `events/${eventId}`);
        }
    },

    // Fetch from Google Sheet CSV (via backend proxy to avoid CORS with fallback)
    // Shares one in-flight request and reuses the result for 10 minutes, so several callers
    // (App, the calendar, React StrictMode's double effects) don't download the sheet repeatedly.
    fetchExternalEvents: (): Promise<AppEvent[]> => {
        if (externalFetch && Date.now() - externalFetchAt < 10 * 60 * 1000) return externalFetch;
        externalFetchAt = Date.now();
        externalFetch = eventService._fetchExternalEventsUncached().then((list) => {
            if (!list.length) externalFetchAt = 0; // allow a retry after a failure
            return list;
        });
        return externalFetch;
    },

    _fetchExternalEventsUncached: async (): Promise<AppEvent[]> => {
        try {
            // Use relative path for the proxy endpoint
            const url = `${API_URL}/fetch-events`;
            
            const response = await resilientFetch(url, {
                headers: { 'Accept': 'text/csv, text/plain, */*' }
            });
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                console.error(`[EventService] Proxy failed: ${response.status} ${response.statusText}`, errorData);
                throw new Error(`HTTP ${response.status}: ${errorData.details || 'Failed to fetch CSV via proxy'}`);
            }
            
            const text = await response.text();
            
            const importedEvents = parseCSV(text);

            let changed = false;
            // Merge with existing events (avoiding duplicates by ID if possible, otherwise just add)
            importedEvents.forEach(imported => {
                if (!isDuplicate(imported)) {
                    events.push(imported);
                    changed = true;
                }
            });
            
            if (changed) {
                applyRSVPs(); // Re-apply RSVPs to new events if any matches
                notifyListeners();
            }
            
            return importedEvents;
        } catch (error) {
            console.error("[EventService] Error fetching events via proxy:", error);
            if (error instanceof Error) {
                console.error("[EventService] Error name:", error.name);
                console.error("[EventService] Error message:", error.message);
                if (error.stack) console.error("[EventService] Error stack:", error.stack);
            }
            return [];
        }
    },

    // Expected NSPS dates for future years. These are NOT announced dates: they are marked
    // `unconfirmed` so the calendar shows them as expected, with a link to check NSPS.
    fetchNSPSEvents: async (): Promise<AppEvent[]> => {
        return new Promise((resolve, reject) => {
            {
                try {
                    const expectedEvents: AppEvent[] = [
                        {
                            id: 'nsps-student-27',
                            title: 'NSPS Student Competition 2027',
                            organizer: 'NSPS',
                            date: '2027-04-11',
                            location: 'Houston, TX',
                            city: 'Houston',
                            state: 'TX',
                            coordinates: { lat: 29.7604, lng: -95.3698 },
                            type: 'Social',
                            description: '2027 Student Competition.',
                            attendees: [],
                            imageUrl: getStateFlagUrl('TX'),
                            slug: 'nsps-student-competition-2027'
                        },
                         {
                            id: 'nsps-spring-28',
                            title: 'NSPS Spring Business Meeting 2028',
                            organizer: 'NSPS',
                            date: '2028-04-15',
                            endDate: '2028-04-18',
                            location: 'Denver, CO',
                            city: 'Denver',
                            state: 'CO',
                            coordinates: { lat: 39.7392, lng: -104.9903 },
                            type: 'Meeting',
                            credits: '8 PDH',
                            description: 'Annual Spring business meetings for 2028. Strategic planning and advocacy sessions.',
                            attendees: [],
                            link: 'https://www.nsps.us.com/',
                            imageUrl: getStateFlagUrl('CO'),
                            slug: 'nsps-spring-business-meeting-2028'
                        }
                    ];
                    const futureEvents: AppEvent[] = expectedEvents.map(e => ({
                        ...e,
                        unconfirmed: true,
                        link: e.link || 'https://www.nsps.us.com/',
                        description: `Expected dates, not yet confirmed by NSPS — check nsps.us.com before making plans. ${e.description}`,
                    }));
                    
                    let changed = false;
                    futureEvents.forEach(e => {
                        if (!events.find(ev => ev.id === e.id)) {
                            events.push(e);
                            changed = true;
                        }
                    });
                    
                    if (changed) notifyListeners();
                    resolve(futureEvents);
                } catch (error) {
                    reject(error);
                }
            }
        });
    }
};
