import { scoutShareLink } from '../utils/scoutRoutes.ts';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AppEvent, User } from '../types.ts';
import { eventService } from '../services/eventService.ts';
import { PlusIcon, ListIcon, MapIcon, XIcon, GlobeAltIcon, CalendarIcon, ArrowDownTrayIcon, ShareIcon } from './icons.tsx';
import { EventMap } from './EventMap.tsx';
import { getCardStyle } from '../utils/gradients.ts';
import { parseLocalDate, isUpcomingOrOngoing, formatEventRange, todayISO } from '../utils/today.ts';
import { useBreakpoint } from '../hooks/useBreakpoint.ts';
import { EventCard } from './Events/EventCard.tsx';
import { EventDetailsSheet } from './Events/EventDetailsSheet.tsx';
import { costLabel, creditsLabel, isUnconfirmed, statusOf, wantsTravel } from './Events/eventMeta.ts';
import { EventTravel, HotelArea, TRAVEL_ANCHOR } from './Events/EventTravel.tsx';
import { VendorBooths } from './Studio/vendor/VendorBooths.tsx';
import { tripNoteLines } from '../utils/tripNotes.ts';

const SPLIT_MIN = 22, SPLIT_MAX = 70, SPLIT_DEFAULT = 36;

const EVENT_TYPES: AppEvent['type'][] = ['Conference', 'Seminar', 'Workshop', 'CE Course', 'Webinar', 'Meeting', 'Exam', 'Social'];
// Filter fields: 16px text and 44px tall on phones (no iOS zoom-on-focus, easy to tap); compact from md up.
const FIELD = 'bg-gray-700 text-white border border-gray-600 rounded px-2 py-1.5 text-base md:text-sm min-h-[44px] md:min-h-0 focus:border-brand-accent outline-none';

// Monthly Themes (Dark Mode Gradients)
const getMonthTheme = (date: Date): string => {
    const month = date.getMonth(); // 0-11
    const themes = [
        'bg-gradient-to-br from-slate-900 to-blue-900 border-blue-800/50', // Jan: Icy Blue
        'bg-gradient-to-br from-slate-900 to-pink-900 border-pink-800/50', // Feb: Pink/Love
        'bg-gradient-to-br from-slate-900 to-green-900 border-green-800/50', // Mar: Spring Green
        'bg-gradient-to-br from-slate-900 to-indigo-900 border-indigo-800/50', // Apr: Rainy/Pastel
        'bg-gradient-to-br from-slate-900 to-emerald-900 border-emerald-800/50', // May: Floral/Bright
        'bg-gradient-to-br from-slate-900 to-yellow-900 border-yellow-800/50', // Jun: Sunny
        'bg-gradient-to-br from-blue-950 to-red-950 border-red-800/50', // Jul: Patriotic
        'bg-gradient-to-br from-slate-900 to-orange-800 border-orange-700/50', // Aug: Heat
        'bg-gradient-to-br from-slate-900 to-amber-900 border-amber-800/50', // Sep: Harvest
        'bg-gradient-to-br from-slate-900 to-purple-900 border-purple-800/50', // Oct: Spooky
        'bg-gradient-to-br from-slate-900 to-amber-950 border-amber-900/50', // Nov: Cozy
        'bg-gradient-to-br from-slate-900 to-cyan-900 border-cyan-800/50' // Dec: Festive/Ice
    ];
    return themes[month] || themes[0];
};

interface EventCalendarProps {
    user: User | null;
    selectedEventId?: string | null;
    onEventSelect?: (id: string | null) => void;
}

export const EventCalendar: React.FC<EventCalendarProps> = ({ user, selectedEventId: externalSelectedId, onEventSelect }) => {
    const [events, setEvents] = useState<AppEvent[]>(eventService.getEvents());
    const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
    const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
    const breakpoint = useBreakpoint();
    const isPhone = breakpoint === 'phone';
    const isTablet = breakpoint === 'tablet';
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [datesOpen, setDatesOpen] = useState(false);
    // Inline messages (instead of alert pop-ups), tied to the event they're about.
    const [notice, setNotice] = useState<{ id: string; text: string } | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    useEffect(() => {
        if (!notice) return;
        const t = window.setTimeout(() => setNotice(null), 4000);
        return () => window.clearTimeout(t);
    }, [notice]);
    useEffect(() => {
        if (!copiedId) return;
        const t = window.setTimeout(() => setCopiedId(null), 2000);
        return () => window.clearTimeout(t);
    }, [copiedId]);
    
    // Internal state if uncontrolled, but prioritizing prop if available
    const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
    const activeSelectedEventId = externalSelectedId !== undefined ? externalSelectedId : internalSelectedId;
    const isDetailOpen = !!activeSelectedEventId;
    
    const [showAddModal, setShowAddModal] = useState(false);
    // The hotel search area from the Travel section, drawn as a ring on the map.
    const [hotelArea, setHotelArea] = useState<HotelArea>(null);
    useEffect(() => { if (!activeSelectedEventId) setHotelArea(null); }, [activeSelectedEventId]);
    
    // Filters
    const [filterType, setFilterType] = useState<string>('all');
    const [filterStartDate, setFilterStartDate] = useState<string>('');
    const [filterEndDate, setFilterEndDate] = useState<string>('');
    const [filterState, setFilterState] = useState<string>('all');
    const [isFetching, setIsFetching] = useState(false);

    // Today's date; re-checked when the tab regains focus so a page left open overnight rolls over.
    const [todayKey, setTodayKey] = useState(todayISO);
    useEffect(() => {
        const refresh = () => setTodayKey(todayISO());
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('focus', refresh);
        const timer = window.setInterval(refresh, 60 * 1000);
        return () => {
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('focus', refresh);
            window.clearInterval(timer);
        };
    }, []);

    // List of states for dropdown
    const availableStates = useMemo(() => {
        const states = new Set<string>();
        events.forEach(e => {
            if (e.state) states.add(e.state);
            else if (e.location) {
                const parts = e.location.split(',');
                if (parts.length > 1) states.add(parts[parts.length - 1].trim());
            }
        });
        return Array.from(states).sort();
    }, [events]);

    useEffect(() => {
        const loadExternal = async () => {
            setIsFetching(true);
            await Promise.all([
                eventService.fetchExternalEvents(),
                eventService.fetchNSPSEvents()
            ]);
            setEvents([...eventService.getEvents()]);
            setIsFetching(false);
        };
        loadExternal();
    }, []);

    const [newEvent, setNewEvent] = useState<Partial<AppEvent>>({ title: '', date: '', location: '', type: 'Conference', description: '', imageUrl: '' });

    const handleSelectEvent = (id: string | null) => {
        if (onEventSelect) {
            onEventSelect(id);
        } else {
            setInternalSelectedId(id);
        }
    };

    const handleRSVP = (id: string) => {
        if (!user) { setNotice({ id, text: 'Sign in to RSVP.' }); return; }
        const isAttending = eventService.rsvp(id, user.id);
        setEvents([...eventService.getEvents()]);
        setNotice(isAttending ? { id, text: "RSVP confirmed — see you there." } : null);
    };

    const handleShare = async (event: AppEvent) => {
        const url = scoutShareLink('event', event.slug);
        try {
            await navigator.clipboard.writeText(url);
            setCopiedId(event.id);
        } catch {
            setNotice({ id: event.id, text: `Copy this link: ${url}` });
        }
    };

    const handleAddEventSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if(!user) return;
        eventService.addEvent(newEvent as any);
        setEvents([...eventService.getEvents()]);
        setShowAddModal(false);
        setNewEvent({ title: '', date: '', location: '', type: 'Conference', description: '', imageUrl: '' });
    };

    const downloadICS = (event: AppEvent) => {
        // All-day event; in iCalendar the end date is the day after the last day.
        const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const startStr = ymd(parseLocalDate(event.date));
        const dayAfter = parseLocalDate(event.endDate || event.date);
        dayAfter.setDate(dayAfter.getDate() + 1);
        const endDateStr = ymd(dayAfter);
        const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
        // iCalendar text: escape backslashes, commas, semicolons and line breaks.
        const esc = (t: string) => String(t || '').replace(/\\/g, '\\\\').replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
        const description = [event.description, ...tripNoteLines(event.id)].filter(Boolean).join('\n\n');
        
        const icsContent = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Surveyor Scout//NONSGML v1.0//EN
BEGIN:VEVENT
UID:${event.id}@surveyorscout.com
DTSTAMP:${stamp}
DTSTART;VALUE=DATE:${startStr}
DTEND;VALUE=DATE:${endDateStr}
SUMMARY:${esc(event.title)}
DESCRIPTION:${esc(description)}
LOCATION:${esc(event.location)}
URL:${event.link || ''}
END:VEVENT
END:VCALENDAR`;

        const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
        const link = document.createElement('a');
        link.href = window.URL.createObjectURL(blob);
        link.setAttribute('download', `${event.title.replace(/\s+/g, '_')}.ics`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const [showPast, setShowPast] = useState(false);
    const hasFilters = filterType !== 'all' || filterState !== 'all' || !!filterStartDate || !!filterEndDate;
    const clearFilters = () => { setFilterType('all'); setFilterState('all'); setFilterStartDate(''); setFilterEndDate(''); };
    const filteredEvents = useMemo(() => {
        const today = parseLocalDate(todayKey);

        return events.filter(e => {
            const matchesType = filterType === 'all' || e.type === filterType;
            const matchesState = filterState === 'all' || e.state === filterState || (e.location && e.location.includes(filterState));
            const eventDate = parseLocalDate(e.date);

            // An event stays upcoming until its last day is over.
            const isUpcoming = isUpcomingOrOngoing(e, today);

            const matchesStart = filterStartDate ? eventDate >= parseLocalDate(filterStartDate) : true;
            const matchesEnd = filterEndDate ? eventDate <= parseLocalDate(filterEndDate) : true;
            return matchesType && matchesState && matchesStart && matchesEnd && (showPast ? !isUpcoming : isUpcoming);
        }).sort((a, b) => showPast
            ? parseLocalDate(b.date).getTime() - parseLocalDate(a.date).getTime()
            : parseLocalDate(a.date).getTime() - parseLocalDate(b.date).getTime());
    }, [events, filterType, filterState, filterStartDate, filterEndDate, showPast, todayKey]);

    const nextUpcomingEventId = useMemo(() => {
        if (filteredEvents.length === 0 || showPast) return null;
        const today = parseLocalDate(todayKey);
        // "Next up" is the first event that hasn't started yet; running events get "Happening now".
        return filteredEvents.find(e => parseLocalDate(e.date) > today)?.id ?? null;
    }, [filteredEvents, showPast, todayKey]);

    const groupedEvents = useMemo<{ [key: string]: AppEvent[] }>(() => {
        const groups: { [key: string]: AppEvent[] } = {};
        filteredEvents.forEach(event => {
            if(!event.date) return;
            const date = parseLocalDate(event.date);
            if(isNaN(date.getTime())) return; 
            const monthYear = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
            if (!groups[monthYear]) groups[monthYear] = [];
            groups[monthYear].push(event);
        });
        return groups;
    }, [filteredEvents]);

    const selectedEvent = useMemo(() => events.find(e => e.id === activeSelectedEventId), [events, activeSelectedEventId]);
    const todayDate = useMemo(() => parseLocalDate(todayKey), [todayKey]);
    // Tablet keeps the desktop side-by-side layout, but at fixed widths: the 25% "details open" list is too narrow there.

    // List / map split: drag the divider (or use arrow keys on it); double-click resets. Remembered per browser.
    const splitRef = useRef<HTMLDivElement>(null);
    const [listPct, setListPct] = useState<number>(() => {
        try { const n = Number(localStorage.getItem('scoutEventsSplit')); return n >= SPLIT_MIN && n <= SPLIT_MAX ? n : SPLIT_DEFAULT; } catch { return SPLIT_DEFAULT; }
    });
    const [dragging, setDragging] = useState(false);
    useEffect(() => { try { localStorage.setItem('scoutEventsSplit', String(Math.round(listPct))); } catch { /* ignore */ } }, [listPct]);
    const clampPct = (n: number) => Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, n));
    const startDrag = (e: React.PointerEvent) => {
        e.preventDefault();
        const box = splitRef.current?.getBoundingClientRect();
        if (!box) return;
        setDragging(true);
        const move = (ev: PointerEvent) => setListPct(clampPct(((ev.clientX - box.left) / box.width) * 100));
        const up = () => { setDragging(false); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
    };
    const listStyle: React.CSSProperties = isPhone ? { width: '100%', display: mobileView === 'map' ? 'none' : 'block' } : { width: `${listPct}%` };
    const mapStyle: React.CSSProperties = isPhone ? { width: '100%', display: mobileView === 'map' ? 'block' : 'none' } : { width: `${100 - listPct}%` };

    return (
        <div className="flex flex-col h-full bg-brand-primary w-full overflow-hidden">
            {/* Header */}
            <div className="p-3 md:p-4 border-b border-gray-700 bg-brand-secondary flex-shrink-0 z-20">
                <div className="flex flex-row justify-between items-center gap-3 md:gap-4 mb-3 md:mb-4">
                    <div className="flex items-center gap-4 min-w-0">
                        <h2 className="text-xl md:text-2xl font-bold text-white flex items-center gap-2 md:gap-3 truncate">
                            <CalendarIcon className="w-6 h-6 md:w-7 md:h-7 text-brand-accent flex-shrink-0"/>
                            Events & CEU
                        </h2>
                        <span className="bg-gray-800 text-gray-300 text-xs font-bold px-3 py-1 rounded-full border border-gray-600 hidden sm:inline-block whitespace-nowrap">
                            {filteredEvents.length} Events
                        </span>
                    </div>
                    {isFetching && <p className="text-xs text-brand-accent animate-pulse hidden md:block">Syncing live events...</p>}
                    
                    <div className="flex items-center gap-2 md:gap-3 flex-shrink-0 justify-end">
                        {/* Phone: list / map toggle */}
                        <div className="md:hidden bg-gray-800 p-1 rounded-lg flex border border-gray-600">
                            <button onClick={() => setMobileView('list')} aria-pressed={mobileView === 'list'} className={`p-2 rounded transition-colors ${mobileView === 'list' ? 'bg-brand-primary text-white shadow' : 'text-gray-400'}`} title="List View" aria-label="List view"><ListIcon className="w-5 h-5"/></button>
                            <button onClick={() => setMobileView('map')} aria-pressed={mobileView === 'map'} className={`p-2 rounded transition-colors ${mobileView === 'map' ? 'bg-brand-primary text-white shadow' : 'text-gray-400'}`} title="Map View" aria-label="Map view"><MapIcon className="w-5 h-5"/></button>
                        </div>

                        {/* Tablet/desktop: list / grid toggle */}
                        <div className="hidden md:flex bg-gray-800 p-1 rounded-lg">
                            <button onClick={() => setViewMode('list')} className={`p-2 rounded transition-colors ${viewMode === 'list' ? 'bg-brand-primary text-white shadow' : 'text-gray-400 hover:text-white'}`} title="List View"><ListIcon className="w-5 h-5"/></button>
                            <button onClick={() => setViewMode('calendar')} className={`p-2 rounded transition-colors ${viewMode === 'calendar' ? 'bg-brand-primary text-white shadow' : 'text-gray-400 hover:text-white'}`} title="Grid View"><CalendarIcon className="w-5 h-5"/></button>
                        </div>

                        {user && (
                            <button onClick={() => setShowAddModal(true)} className="bg-blue-600 text-white font-bold py-2 px-3 text-sm rounded-md hover:bg-blue-500 flex items-center gap-1 transition-colors flex-shrink-0">
                                <PlusIcon className="w-4 h-4"/> <span className="hidden sm:inline">Add Event</span>
                            </button>
                        )}
                    </div>
                </div>
                
                {/* Filters */}
                <div className="bg-gray-800 p-2 md:p-3 rounded-lg border border-gray-700">
                    <div className="flex flex-col sm:flex-row flex-wrap gap-2 md:gap-3 items-stretch sm:items-center text-sm">
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto flex-grow">
                            <select aria-label="State" value={filterState} onChange={e => setFilterState(e.target.value)} className={`${FIELD} min-w-0 sm:flex-grow-0`}>
                                <option value="all">All States</option>
                                {availableStates.map(state => <option key={state} value={state}>{state}</option>)}
                            </select>
                            <select aria-label="Event type" value={filterType} onChange={e => setFilterType(e.target.value)} className={`${FIELD} min-w-0 sm:flex-grow-0`}>
                                <option value="all">All Types</option>
                                {EVENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPast(p => !p)}
                                aria-pressed={showPast}
                                className={`flex-1 sm:flex-none min-h-[44px] md:min-h-0 px-3 py-1.5 rounded border text-sm md:text-xs font-bold transition-colors ${showPast ? 'bg-brand-accent text-black border-brand-accent' : 'bg-gray-700 text-gray-200 border-gray-600 hover:border-brand-accent'}`}
                            >
                                {showPast ? 'Showing past events' : 'Past events'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setDatesOpen(o => !o)}
                                aria-expanded={datesOpen}
                                className={`md:hidden flex-1 min-h-[44px] px-3 rounded border text-sm font-bold transition-colors ${filterStartDate || filterEndDate ? 'bg-gray-700 text-brand-accent border-brand-accent' : 'bg-gray-700 text-gray-200 border-gray-600'}`}
                            >
                                {filterStartDate || filterEndDate ? 'Dates ✓' : 'Dates'} <svg viewBox="0 0 20 20" className={`inline w-4 h-4 transition-transform ${datesOpen ? 'rotate-180' : ''}`} fill="currentColor" aria-hidden="true"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4z"/></svg>
                            </button>
                            {hasFilters && (
                                <button onClick={clearFilters} className="md:hidden min-h-[44px] px-2 text-red-400 hover:text-red-300 text-sm font-bold">Clear</button>
                            )}
                        </div>
                        <div className={`${datesOpen ? 'flex' : 'hidden'} md:flex items-center gap-2 w-full sm:w-auto`}>
                            <input type="date" aria-label="From date" value={filterStartDate} onChange={e => setFilterStartDate(e.target.value)} className={`${FIELD} min-w-0 flex-grow sm:w-auto`}/>
                            <span className="text-gray-400">-</span>
                            <input type="date" aria-label="To date" value={filterEndDate} onChange={e => setFilterEndDate(e.target.value)} className={`${FIELD} min-w-0 flex-grow sm:w-auto`}/>
                            {hasFilters && (
                                <button onClick={clearFilters} className="hidden md:inline text-red-400 hover:text-red-300 text-xs font-bold ml-2">Clear</button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Main Content Area */}
            <div ref={splitRef} className={`flex-grow flex flex-col md:flex-row overflow-hidden relative ${dragging ? 'select-none cursor-col-resize' : ''}`}>
                
                {/* Event List/Grid */}
                <div
                    style={listStyle}
                    className="h-full overflow-y-auto p-3 md:p-4 space-y-4 scroll-smooth bg-brand-primary flex-shrink-0"
                    id="event-list-container"
                >
                    {Object.entries(groupedEvents).map(([month, monthEvents]) => {
                        const monthDate = parseLocalDate(monthEvents[0].date);
                        const monthTheme = viewMode === 'calendar' ? getMonthTheme(monthDate) : '';

                        return (
                        <div key={month}>
                            <h3 className={`text-base font-bold text-brand-accent mb-2 sticky top-0 backdrop-blur py-1.5 z-10 border-b border-gray-800 ${viewMode === 'calendar' ? 'bg-transparent text-white pl-2' : 'bg-brand-primary/95'}`}>
                                {month}
                            </h3>
                            <div className={viewMode === 'calendar' ? "grid grid-cols-1 xl:grid-cols-2 gap-2" : "space-y-2"}>
                                {(monthEvents as AppEvent[]).map(event => (
                                    <EventCard
                                        key={event.id}
                                        event={event}
                                        user={user}
                                        isSelected={activeSelectedEventId === event.id}
                                        status={statusOf(event, todayDate, nextUpcomingEventId, showPast)}
                                        // Monthly theme in grid view, per-state dark gradient in list view
                                        cardStyle={viewMode === 'calendar' ? `${monthTheme} shadow-lg` : getCardStyle(event.location || event.state)}
                                        notice={notice?.id === event.id && !(selectedEvent?.id === event.id) ? notice.text : null}
                                        onSelect={() => {
                                            handleSelectEvent(event.id);
                                            if (isPhone) setMobileView('map');
                                        }}
                                        onHover={isPhone ? undefined : setHoveredId}
                                        onRSVP={() => handleRSVP(event.id)}
                                        onAddToCalendar={() => downloadICS(event)}
                                    />
                                ))}
                            </div>
                        </div>
                    )})}
                </div>

                {/* Divider: drag to resize the list and map */}
                {!isPhone && (
                    <div
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Resize event list"
                        aria-valuemin={SPLIT_MIN}
                        aria-valuemax={SPLIT_MAX}
                        aria-valuenow={Math.round(listPct)}
                        tabIndex={0}
                        title="Drag to resize · double-click to reset"
                        onPointerDown={startDrag}
                        onDoubleClick={() => setListPct(SPLIT_DEFAULT)}
                        onKeyDown={(e) => {
                            if (e.key === 'ArrowLeft') { e.preventDefault(); setListPct((p) => clampPct(p - 3)); }
                            if (e.key === 'ArrowRight') { e.preventDefault(); setListPct((p) => clampPct(p + 3)); }
                        }}
                        className="group relative w-1.5 -mx-[3px] z-30 flex-shrink-0 cursor-col-resize outline-none touch-none"
                    >
                        <div className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${dragging ? 'bg-[#d4af37] w-0.5' : 'bg-gray-700 group-hover:bg-[#d4af37] group-focus-visible:bg-[#d4af37]'}`} />
                        <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-1.5 rounded-full transition-colors ${dragging ? 'bg-[#d4af37]' : 'bg-gray-600 group-hover:bg-[#d4af37]'}`} />
                    </div>
                )}

                {/* Map Area */}
                <div
                    style={mapStyle}
                    className="h-full bg-gray-900 relative isolate overflow-hidden flex-shrink-0"
                >
                    <div className="absolute top-4 left-4 z-10 bg-gray-900/80 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-xs font-bold shadow-lg flex items-center border border-gray-600 pointer-events-none">
                        <MapIcon className="w-3 h-3 mr-1.5 text-brand-accent"/> Event Map
                    </div>
                    <EventMap 
                        events={filteredEvents} 
                        selectedEventId={activeSelectedEventId} 
                        hoveredEventId={hoveredId}
                        onEventSelect={(e) => handleSelectEvent(e.id)} 
                        hotelArea={hotelArea}
                    />
                </div>

                {/* Phone: details in a half-height sheet over the map */}
                {isPhone && selectedEvent && (
                    <EventDetailsSheet
                        event={selectedEvent}
                        user={user}
                        notice={notice?.id === selectedEvent.id ? notice.text : null}
                        shareLabel={copiedId === selectedEvent.id ? 'Link copied' : 'Share event'}
                        onClose={() => handleSelectEvent(null)}
                        onRSVP={() => handleRSVP(selectedEvent.id)}
                        onAddToCalendar={() => downloadICS(selectedEvent)}
                        onShare={() => handleShare(selectedEvent)}
                        onHotelArea={setHotelArea}
                    />
                )}

                {/* Tablet/desktop detail panel */}
                <AnimatePresence>
                    {!isPhone && selectedEvent && (
                        <motion.div
                            initial={{ y: "100%" }}
                            animate={{ y: 0 }}
                            exit={{ y: "100%" }}
                            transition={{ type: "spring", stiffness: 300, damping: 30 }}
                            style={isTablet ? undefined : { left: 'auto', width: `${Math.max(100 - listPct, 45)}%` }}
                            className="absolute bottom-0 left-0 right-0 z-40 max-h-[85vh] flex flex-col pointer-events-none"
                        >
                            <div className="mx-4 mb-4 bg-gray-900/90 backdrop-blur-xl border border-gray-600 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-full pointer-events-auto">
                                {/* Panel Header */}
                                <div className="p-4 border-b border-gray-700 flex justify-between items-start bg-gray-800/50">
                                    <div className="pr-4">
                                        <h2 className="text-xl md:text-2xl font-bold text-white mb-1 line-clamp-2">{selectedEvent.title}</h2>
                                        <p className="text-brand-accent text-sm font-semibold">{formatEventRange(selectedEvent)} • {selectedEvent.location}</p>
                                        {isUnconfirmed(selectedEvent) && <p className="text-xs font-bold text-amber-300 mt-1">Expected dates — not yet confirmed by the organizer</p>}
                                    </div>
                                    <button onClick={() => handleSelectEvent(null)} aria-label="Close details" className="p-2 bg-gray-700/50 rounded-full hover:bg-gray-600 text-white transition-colors flex-shrink-0">
                                        <XIcon className="w-6 h-6"/>
                                    </button>
                                </div>

                                {/* Panel Content */}
                                <div className="p-6 overflow-y-auto">
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                        <div className="md:col-span-2 space-y-6">
                                            <div>
                                                <h3 className="text-sm font-bold text-gray-400 uppercase mb-2">Description</h3>
                                                <p className="text-gray-300 leading-relaxed text-sm md:text-base">{selectedEvent.description}</p>
                                            </div>
                                            
                                            <div className="flex flex-wrap gap-2">
                                                {selectedEvent.keywords?.map(kw => (
                                                    <span key={kw} className="bg-gray-800 text-gray-400 px-2 py-1 rounded text-xs">#{kw}</span>
                                                ))}
                                            </div>
                                            <VendorBooths eventId={selectedEvent.id} />
                                            {wantsTravel(selectedEvent) && <EventTravel event={selectedEvent} user={user} onHotelArea={setHotelArea} />}
                                        </div>

                                        <div className="space-y-4">
                                            <div className="bg-gray-800/50 p-4 rounded-lg border border-gray-700">
                                                <h4 className="text-sm font-bold text-white mb-3">Event Details</h4>
                                                <div className="space-y-2 text-sm text-gray-300">
                                                    <div className="flex justify-between"><span>Type:</span> <span className="text-white">{selectedEvent.type}</span></div>
                                                    <div className="flex justify-between"><span>Credits:</span> <span className={creditsLabel(selectedEvent) ? 'text-green-400 font-bold' : 'text-gray-400'}>{creditsLabel(selectedEvent) || 'Not listed'}</span></div>
                                                    <div className="flex justify-between"><span>Cost:</span> <span className="text-white">{costLabel(selectedEvent)}</span></div>
                                                    <div className="flex justify-between"><span>Organizer:</span> <span className="text-white">{selectedEvent.organizer || 'Not listed'}</span></div>
                                                </div>
                                                <div className="mt-4 pt-4 border-t border-gray-700 flex flex-col gap-2">
                                                    {selectedEvent.link && (
                                                        <a href={selectedEvent.link} target="_blank" rel="noreferrer" className="w-full bg-gray-700 hover:bg-gray-600 text-white py-2 rounded text-center font-bold text-sm transition-colors flex items-center justify-center gap-2">
                                                            <GlobeAltIcon className="w-4 h-4"/> Official Website
                                                        </a>
                                                    )}
                                                    <button onClick={() => downloadICS(selectedEvent)} className="w-full bg-gray-700 hover:bg-gray-600 text-white py-2 rounded text-center font-bold text-sm transition-colors flex items-center justify-center gap-2">
                                                        <ArrowDownTrayIcon className="w-4 h-4"/> Add to Calendar
                                                    </button>
                                                    <button 
                                                        onClick={() => handleShare(selectedEvent)}
                                                        className="w-full bg-gray-700 hover:bg-gray-600 text-white py-2 rounded text-center font-bold text-sm transition-colors flex items-center justify-center gap-2"
                                                    >
                                                        <ShareIcon className="w-4 h-4"/> {copiedId === selectedEvent.id ? 'Link copied' : 'Share Event'}
                                                    </button>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => handleRSVP(selectedEvent.id)}
                                                className={`w-full py-3 rounded text-center font-bold shadow-lg text-lg transition-transform hover:scale-105 ${user && selectedEvent.attendees.includes(user.id) ? 'bg-green-600 text-white' : 'btn-gold-shimmer text-black'}`}
                                            >
                                                {user && selectedEvent.attendees.includes(user.id) ? 'You are going!' : 'RSVP Now'}
                                            </button>
                                            {notice?.id === selectedEvent.id && <p role="status" className="text-sm text-amber-300 text-center">{notice.text}</p>}
                                            {user && selectedEvent.attendees.includes(user.id) && wantsTravel(selectedEvent) && (
                                                <button type="button" onClick={() => document.getElementById(TRAVEL_ANCHOR)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                                                    className="w-full text-sm font-bold text-amber-300 hover:underline">Need a hotel or flight?</button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Add Event Modal */}
            {showAddModal && (
                <div className="fixed inset-0 bg-black bg-opacity-75 flex justify-center items-center z-50 p-4">
                    <div className="bg-brand-secondary rounded-xl shadow-2xl w-full max-w-md p-6 relative animate-fade-in-up border border-gray-700">
                        <button onClick={() => setShowAddModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white"><XIcon className="w-6 h-6"/></button>
                        <h3 className="text-xl font-bold text-white mb-4">Submit an Event</h3>
                        <form onSubmit={handleAddEventSubmit} className="space-y-4">
                            <input required value={newEvent.title} onChange={e => setNewEvent({...newEvent, title: e.target.value})} placeholder="Event Title" className="w-full bg-gray-800 text-white p-2 rounded border border-gray-600"/>
                            <div className="grid grid-cols-2 gap-4">
                                <input type="date" required value={newEvent.date} onChange={e => setNewEvent({...newEvent, date: e.target.value})} className="w-full bg-gray-800 text-white p-2 rounded border border-gray-600"/>
                                <select value={newEvent.type} onChange={e => setNewEvent({...newEvent, type: e.target.value as any})} className="w-full bg-gray-800 text-white p-2 rounded border border-gray-600">
                                    {EVENT_TYPES.map(t => <option key={t}>{t}</option>)}
                                </select>
                            </div>
                            <input required value={newEvent.location} onChange={e => setNewEvent({...newEvent, location: e.target.value})} placeholder="Location" className="w-full bg-gray-800 text-white p-2 rounded border border-gray-600"/>
                            <textarea required value={newEvent.description} onChange={e => setNewEvent({...newEvent, description: e.target.value})} placeholder="Description" className="w-full bg-gray-800 text-white p-2 rounded border border-gray-600 h-24"/>
                            <button type="submit" className="w-full bg-brand-accent text-black font-bold py-2 rounded hover:bg-orange-400 transition-colors">Submit Event</button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
