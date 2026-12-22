import React, { useEffect, useMemo, useState } from 'react';
import { AppEvent, User } from '../../types.ts';
import { api } from '../../services/api.ts';
import { settingsService } from '../../services/settingsService.ts';
import { openMarvin } from '../marvin/context.ts';
import { formatEventRange } from '../../utils/today.ts';
import {
  Airport, AirportRow, LatLng, directionsLink, driveEstimate, extractRoomBlock, flightLinks, formatDuration,
  hotelLinks, nearestAirports, nightsBetween, tripDates,
} from '../../utils/travel.ts';
import { Place, getSavedOrigin, getTripNotes, parsePlace, setSavedOrigin, setTripNotes } from '../../utils/tripNotes.ts';

export const TRAVEL_ANCHOR = 'event-travel';
export type HotelArea = { lat: number; lng: number; miles: number } | null;

type AskSearch = {
  kind: 'flights' | 'hotels' | 'both'; origin: { city: string; state: string } | null; travellers: number; nonstop: boolean;
  maxPrice: number | null; walk: boolean; arriveNightBefore: boolean; checkIn: string | null; checkOut: string | null;
};

let airportRows: Promise<AirportRow[]> | null = null;
const loadAirports = () => (airportRows ||= import('../../data/airports.ts').then((m) => m.AIRPORTS as AirportRow[]));
const placeCache = new Map<string, Promise<LatLng | null>>();
const geocode = (p: Place) => {
  const k = `${p.city}|${p.state}`.toLowerCase();
  if (!placeCache.has(k)) placeCache.set(k, api<{ lat: number; lng: number }>(`/api/travel/place?city=${encodeURIComponent(p.city)}&state=${p.state}`).then((r) => ({ lat: r.lat, lng: r.lng })).catch(() => null));
  return placeCache.get(k)!;
};
const fmt = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

const chip = (on: boolean) => `min-h-[36px] px-3 rounded-full text-xs font-bold border transition-colors ${on ? 'bg-amber-400 text-black border-amber-400' : 'bg-gray-800 text-gray-200 border-gray-600 hover:border-gray-400'}`;
const linkBtn = 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg bg-gray-700 hover:bg-gray-600 text-white text-sm font-bold';
const field = 'bg-gray-900 text-white border border-gray-600 rounded-lg px-2.5 min-h-[44px] md:min-h-[38px] text-base md:text-sm focus:border-amber-400 outline-none';

const homeOf = (user: User | null): Place | null => {
  const c = user?.city || user?.talent?.city, s = user?.state || user?.talent?.state;
  return c && s && /^[A-Za-z]{2}$/.test(s) ? { city: c, state: s.toUpperCase() } : null;
};

interface Props {
  event: AppEvent;
  user: User | null;
  /** Shows (or clears) the hotel search area as a ring on the event map. */
  onHotelArea?: (area: HotelArea) => void;
}

/** Hotels and flights for an in-person event: worked-out dates, airports and drive time, plus booking sites already filled in. */
export const EventTravel: React.FC<Props> = ({ event, user, onHotelArea }) => {
  const defaults = useMemo(() => tripDates(event), [event.id, event.date, event.endDate, event.description]); // eslint-disable-line react-hooks/exhaustive-deps
  const block = useMemo(() => extractRoomBlock(event.description), [event.description]);
  const [tab, setTab] = useState<'hotels' | 'flights'>('hotels');
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [radius, setRadius] = useState(3);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [travellers, setTravellers] = useState(1);
  const [nonstop, setNonstop] = useState(false);
  const [cheapest, setCheapest] = useState(false);
  const [origin, setOrigin] = useState<Place | null>(() => getSavedOrigin() || homeOf(user));
  const [originText, setOriginText] = useState('');
  const [editingOrigin, setEditingOrigin] = useState(false);
  const [originError, setOriginError] = useState('');
  const [venue, setVenue] = useState<LatLng | null>(null);
  const [rows, setRows] = useState<AirportRow[] | null>(null);
  const [fromCode, setFromCode] = useState('');
  const [toCode, setToCode] = useState('');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<{ note: string; error?: boolean } | null>(null);
  const [notes, setNotes] = useState(() => getTripNotes(event.id));
  const [notesOpen, setNotesOpen] = useState(() => !!(notes.hotel || notes.flights));

  // New event: start over from its own dates.
  useEffect(() => {
    setCheckIn(defaults.checkIn); setCheckOut(defaults.checkOut); setAnswer(null); setQuestion('');
    const n = getTripNotes(event.id); setNotes(n); setNotesOpen(!!(n.hotel || n.flights));
  }, [event.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!origin) { const h = homeOf(user); if (h) setOrigin(h); } }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadAirports().then(setRows).catch(() => setRows([])); }, []);
  useEffect(() => {
    let live = true;
    const c = event.coordinates;
    if (c && Number.isFinite(Number(c.lat)) && Number.isFinite(Number(c.lng))) setVenue({ lat: Number(c.lat), lng: Number(c.lng) });
    else if (event.city && event.state) { setVenue(null); geocode({ city: event.city, state: event.state }).then((v) => live && setVenue(v)); }
    return () => { live = false; };
  }, [event.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true;
    if (origin && (origin.lat == null || origin.lng == null)) geocode(origin).then((p) => { if (live && p) setOrigin((o) => (o && o.city === origin.city && o.state === origin.state ? { ...o, ...p } : o)); });
    return () => { live = false; };
  }, [origin]);

  const venueAirports = useMemo(() => (venue && rows?.length ? nearestAirports(venue, rows) : []), [venue, rows]);
  const originAirports = useMemo(() => (origin?.lat != null && origin.lng != null && rows?.length ? nearestAirports({ lat: origin.lat, lng: origin.lng }, rows) : []), [origin, rows]);
  useEffect(() => { setToCode((c) => (venueAirports.some((a) => a.code === c) ? c : venueAirports[0]?.code || '')); }, [venueAirports]);
  useEffect(() => { setFromCode((c) => (originAirports.some((a) => a.code === c) ? c : originAirports[0]?.code || '')); }, [originAirports]);
  const drive = venue && origin?.lat != null && origin.lng != null ? driveEstimate({ lat: origin.lat, lng: origin.lng }, venue) : null;

  // Hotel area on the map while the Hotels tab is open.
  useEffect(() => {
    onHotelArea?.(tab === 'hotels' && venue ? { ...venue, miles: radius } : null);
  }, [tab, venue, radius]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onHotelArea?.(null), []); // eslint-disable-line react-hooks/exhaustive-deps

  const datesOk = checkIn && checkOut && checkOut > checkIn;
  const nights = datesOk ? nightsBetween(checkIn, checkOut) : 0;
  const place = event.venue || '';
  const hotels = datesOk && event.city && event.state
    ? hotelLinks({ place, city: event.city, state: event.state, checkIn, checkOut, guests: travellers, maxPrice: maxPrice || undefined, radiusMiles: radius, cheapest })
    : [];
  const sameAirport = fromCode && fromCode === toCode;
  const flights = datesOk && fromCode && toCode && !sameAirport
    ? flightLinks({ from: fromCode, to: toCode, depart: checkIn, ret: checkOut, travellers, nonstop, cheapest })
    : [];

  const saveOrigin = async (text: string) => {
    const p = parsePlace(text);
    if (!p) { setOriginError('Type it as "City, ST", like Tulsa, OK.'); return; }
    setOriginError('');
    const ll = await geocode(p);
    if (!ll) { setOriginError('We couldn\'t find that city.'); return; }
    const next = { ...p, ...ll };
    setOrigin(next); setSavedOrigin(next); setEditingOrigin(false); setOriginText('');
  };

  const applySearch = async (s: AskSearch) => {
    if (s.origin && (s.origin.city.toLowerCase() !== origin?.city.toLowerCase() || s.origin.state !== origin?.state)) {
      const ll = await geocode(s.origin);
      if (ll) setOrigin({ ...s.origin, ...ll });
    }
    setTravellers(s.travellers || 1);
    setNonstop(!!s.nonstop);
    setMaxPrice(s.maxPrice || null);
    if (s.walk) setRadius(1);
    if (s.arriveNightBefore) { setCheckIn(defaults.checkIn); }
    if (s.checkIn) setCheckIn(s.checkIn);
    if (s.checkOut) setCheckOut(s.checkOut);
    if (s.kind !== 'both') setTab(s.kind);
    else if (s.origin || s.nonstop) setTab('flights');
  };

  const ask = async (q: string) => {
    if (!user || q.trim().length < 3 || asking) return;
    setAsking(true); setAnswer(null);
    try {
      const r = await api<{ search: AskSearch; note: string }>('/api/travel/ask', { body: {
        question: q.trim(),
        event: { title: event.title, venue: event.venue, city: event.city, state: event.state, date: event.date, endDate: event.endDate },
        dates: { checkIn, checkOut }, origin: origin ? { city: origin.city, state: origin.state } : null,
        airports: { venue: venueAirports, origin: originAirports }, drive: drive ? { miles: drive.miles } : null,
      } });
      await applySearch(r.search);
      setAnswer({ note: r.note || 'Updated the search below.' });
    } catch (e: any) {
      setAnswer({ note: e?.message || 'Something went wrong. The booking links below still work.', error: true });
    } finally { setAsking(false); }
  };

  const quick = [
    { label: 'Cheapest', on: cheapest, act: () => setCheapest((v) => !v) },
    { label: 'Walk to the venue', on: radius === 1, act: () => { setTab('hotels'); setRadius((r) => (r === 1 ? 3 : 1)); } },
    { label: 'Nonstop only', on: nonstop, act: () => { setTab('flights'); setNonstop((v) => !v); } },
    { label: 'Arrive the night before', on: checkIn === defaults.checkIn, act: () => setCheckIn(defaults.checkIn) },
  ];

  const planWithMarvin = () => openMarvin({
    kind: 'event', label: `Trip: ${event.title}`.slice(0, 80),
    trip: {
      title: event.title, where: [event.venue, event.city, event.state].filter(Boolean).join(', '), dates: formatEventRange(event),
      stay: datesOk ? `check in ${checkIn}, check out ${checkOut} (${nights} night${nights === 1 ? '' : 's'})` : '',
      venueAirports: venueAirports.map((a) => `${a.code} (${a.city}, ${a.miles} mi from the venue)`).join('; '),
      from: origin ? `${origin.city}, ${origin.state}` : '',
      originAirports: originAirports.map((a) => `${a.code} (${a.miles} mi)`).join('; '),
      drive: drive ? `about ${drive.miles} road miles, ${formatDuration(drive.minutes)}` : '',
      roomBlock: block ? block.text : '',
    },
  });

  const updateNotes = (n: typeof notes) => { setNotes(n); setTripNotes(event.id, n); };
  const airportChip = (a: Airport, on: boolean, pick: () => void, what: string) => (
    <button key={a.code} type="button" onClick={pick} aria-pressed={on} className={chip(on)} title={`${a.city}, ${a.state}`}>
      {a.code} · {a.miles} mi{what}
    </button>
  );

  return (
    <section id={TRAVEL_ANCHOR} aria-labelledby={`${TRAVEL_ANCHOR}-h`} className="rounded-xl border border-gray-700 bg-gray-800/40 p-3 md:p-4 space-y-3 scroll-mt-4">
      <div className="flex items-center justify-between gap-2">
        <h3 id={`${TRAVEL_ANCHOR}-h`} className="text-sm font-bold text-white uppercase tracking-wide">Travel</h3>
        <div role="tablist" aria-label="Travel" className="flex rounded-lg bg-gray-900 p-0.5 border border-gray-700">
          {(['hotels', 'flights'] as const).map((t) => (
            <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`min-h-[36px] px-3.5 rounded-md text-sm font-bold ${tab === t ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
              {t === 'hotels' ? 'Hotels' : 'Flights'}
            </button>
          ))}
        </div>
      </div>

      {block && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm">
          <p className="font-bold text-amber-200">
            Conference rate{block.hotel ? `: ${block.hotel}` : ''}{block.code ? `, code ${block.code}` : ''}{block.rate ? `, ${block.rate}` : ''}{block.deadline ? `, book by ${block.deadline}` : ''}
          </p>
          {!(block.hotel && block.code) && <p className="text-xs text-amber-100/80 mt-0.5">{block.text}</p>}
          <p className="text-xs text-gray-400 mt-0.5">From the event description. Check the organizer's page for how to book it.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-gray-400">{tab === 'hotels' ? 'Check in' : 'Leave'}
          <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={`${field} w-full mt-1`} />
        </label>
        <label className="text-xs text-gray-400">{tab === 'hotels' ? 'Check out' : 'Return'}
          <input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className={`${field} w-full mt-1`} />
        </label>
      </div>
      <p className="text-xs text-gray-400 -mt-1">
        {datesOk ? <>{fmt(checkIn)} – {fmt(checkOut)} · {nights} night{nights === 1 ? '' : 's'}{checkIn === defaults.checkIn && checkOut === defaults.checkOut ? ` · ${defaults.late ? 'the event runs late, so you leave the next morning' : 'arrive the day before'}` : ''}</> : <span className="text-amber-300">Check out must be after check in.</span>}
      </p>

      {tab === 'hotels' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-400">Within</span>
            {[1, 3, 10].map((m) => <button key={m} type="button" aria-pressed={radius === m} onClick={() => setRadius(m)} className={chip(radius === m)}>{m} mi</button>)}
            {maxPrice && <button type="button" onClick={() => setMaxPrice(null)} className={chip(true)} aria-label={`Remove the $${maxPrice} limit`}>Under ${maxPrice} ✕</button>}
          </div>
          <div className="flex flex-wrap gap-2">
            {hotels.map((l) => <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className={linkBtn}>{l.label} ↗</a>)}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {!origin || editingOrigin ? (
            <form className="space-y-1" onSubmit={(e) => { e.preventDefault(); saveOrigin(originText); }}>
              <label className="text-xs text-gray-400" htmlFor={`${TRAVEL_ANCHOR}-from`}>Where are you travelling from?</label>
              <div className="flex gap-2">
                <input id={`${TRAVEL_ANCHOR}-from`} value={originText} onChange={(e) => setOriginText(e.target.value)} placeholder="City, ST" autoComplete="address-level2" className={`${field} flex-1 min-w-0`} />
                <button type="submit" className="min-h-[44px] md:min-h-[38px] px-3 rounded-lg bg-amber-400 text-black text-sm font-bold">Set</button>
                {origin && <button type="button" onClick={() => { setEditingOrigin(false); setOriginError(''); }} className="px-2 text-sm text-gray-400 hover:text-white">Cancel</button>}
              </div>
              {originError && <p className="text-xs text-amber-300">{originError}</p>}
            </form>
          ) : (
            <p className="text-sm text-gray-300">From <strong className="text-white">{origin.city}, {origin.state}</strong>{' '}
              <button type="button" onClick={() => { setEditingOrigin(true); setOriginText(`${origin.city}, ${origin.state}`); }} className="text-amber-300 hover:underline text-xs font-bold ml-1">Change</button>
            </p>
          )}

          {drive && drive.miles < 600 && (
            <p className={`text-sm rounded-lg px-3 py-2 ${drive.suggestDrive ? 'bg-green-900/30 border border-green-700/50 text-green-200' : 'text-gray-400'}`}>
              {drive.suggestDrive ? 'Driving makes sense: ' : 'Driving: '}about {drive.miles} mi, {formatDuration(drive.minutes)}.{' '}
              <a href={directionsLink(`${origin!.city}, ${origin!.state}`, [event.venue, event.city, event.state].filter(Boolean).join(', '))} target="_blank" rel="noopener noreferrer" className="font-bold underline">Directions ↗</a>
            </p>
          )}

          {originAirports.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400 w-full">Fly from</span>
              {originAirports.map((a) => airportChip(a, a.code === fromCode, () => setFromCode(a.code), ''))}
            </div>
          )}
          {venueAirports.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400 w-full">Fly into</span>
              {venueAirports.map((a) => airportChip(a, a.code === toCode, () => setToCode(a.code), ' from the venue'))}
            </div>
          )}
          {!venue && rows && <p className="text-xs text-gray-400">Finding airports near the venue…</p>}
          {sameAirport && <p className="text-xs text-amber-300">That's the same airport. You're close enough to drive.</p>}

          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs text-gray-400 flex items-center gap-2">Travellers
              <select value={travellers} onChange={(e) => setTravellers(Number(e.target.value))} className={field}>
                {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          </div>
          {flights.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {flights.map((l) => <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className={linkBtn}>{l.label} ↗</a>)}
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2" aria-label="Quick filters">
        {quick.map((q) => <button key={q.label} type="button" aria-pressed={q.on} onClick={q.act} className={chip(q.on)}>{q.label}</button>)}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); ask(question); }} className="space-y-2">
        <div className="flex gap-2">
          <input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} disabled={!user}
            placeholder={user ? 'Ask: cheapest nonstop from Phoenix, landing the night before' : 'Sign in to ask about travel'}
            aria-label="Ask about travel to this event" className={`${field} flex-1 min-w-0 disabled:opacity-60`} />
          <button type="submit" disabled={!user || asking || question.trim().length < 3}
            className="min-h-[44px] md:min-h-[38px] px-3 rounded-lg bg-amber-400 text-black text-sm font-bold disabled:opacity-50">{asking ? '…' : 'Ask'}</button>
        </div>
        {answer && <p role="status" className={`text-sm ${answer.error ? 'text-amber-300' : 'text-gray-200'}`}>{answer.note}</p>}
      </form>

      <p className="text-xs text-gray-400">Prices and availability are on each booking site. You book and pay with them directly.</p>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <button type="button" onClick={() => setNotesOpen((o) => !o)} aria-expanded={notesOpen} className="text-amber-300 font-bold hover:underline">
          {notesOpen ? 'Hide my bookings' : 'Add my hotel and flights to the calendar'}
        </button>
        {settingsService.isMarvinEnabled() && <button type="button" onClick={planWithMarvin} className="text-amber-300 font-bold hover:underline">Plan my trip with Marvin</button>}
      </div>
      {notesOpen && (
        <div className="grid gap-2">
          <input value={notes.hotel || ''} onChange={(e) => updateNotes({ ...notes, hotel: e.target.value.slice(0, 200) })} placeholder="Hotel, e.g. Hilton Downtown, conf. #48213" aria-label="Your hotel" className={field} />
          <input value={notes.flights || ''} onChange={(e) => updateNotes({ ...notes, flights: e.target.value.slice(0, 200) })} placeholder="Flights, e.g. AA 1442 PHX→AUS Mar 3, 4:10 pm" aria-label="Your flights" className={field} />
          <p className="text-xs text-gray-400">Kept on this device and added to the calendar file when you download it.</p>
        </div>
      )}
    </section>
  );
};

export default EventTravel;
