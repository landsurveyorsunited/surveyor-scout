// Travel planning for in-person events, worked out from the event itself: dates, nearby airports,
// drive-or-fly, room blocks from the description, and booking-site links already filled in.
// Nothing here knows prices. Prices only ever come from the booking sites (or a live provider later).

export type LatLng = { lat: number; lng: number };
export type Airport = { code: string; city: string; state: string; lat: number; lng: number; large: boolean; miles: number };
export type AirportRow = [string, string, string, number, number, number];

// ---------- dates ----------
const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(NaN); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const nightsBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 864e5);

// An event "ends late" when its text puts something at 5 pm or later, or ends with an evening do.
const LATE_TIME = /\b(?:([5-9]|1[01])(?::\d{2})?\s*(?:p\.?\s?m\.?)|(?:1[7-9]|2[0-3]):\d{2})\b/i;
const LATE_WORDS = /\b(banquet|gala|awards? dinner|closing (?:dinner|reception|party)|evening (?:session|reception|social))\b/i;
export const endsLate = (text = '') => LATE_TIME.test(text) || LATE_WORDS.test(text);

/** Check in the day before it starts; check out on the last day, or the next morning if it ends late. */
export function tripDates(e: { date: string; endDate?: string; description?: string }) {
  const start = (e.date || '').slice(0, 10);
  const last = (e.endDate || e.date || '').slice(0, 10) >= start ? (e.endDate || e.date).slice(0, 10) : start;
  const late = endsLate(e.description);
  const checkIn = addDays(start, -1);
  const checkOut = late ? addDays(last, 1) : last;
  return { checkIn, checkOut, depart: checkIn, ret: checkOut, nights: nightsBetween(checkIn, checkOut), late };
}

// ---------- distance, airports, driving ----------
export function miles(a: LatLng, b: LatLng): number {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * The airports a traveller would actually consider: the nearest few with scheduled flights,
 * plus the nearest large hub within 150 miles if it isn't already one of them (hubs have more and cheaper flights).
 */
export function nearestAirports(p: LatLng, rows: AirportRow[], n = 3): Airport[] {
  const all = rows.map(([code, city, state, lat, lng, large]) => ({ code, city, state, lat, lng, large: !!large, miles: miles(p, { lat, lng }) }))
    .sort((a, b) => a.miles - b.miles);
  const picked = all.slice(0, n);
  const hub = all.find((a) => a.large);
  if (hub && hub.miles <= 150 && !picked.includes(hub)) picked[picked.length - 1] = hub;
  return picked.sort((a, b) => a.miles - b.miles).map((a) => ({ ...a, miles: Math.round(a.miles) }));
}

export const DRIVE_CUTOFF_MILES = 300;
const ROAD_FACTOR = 1.2, ROAD_MPH = 58;

/** Rough road distance and time from straight-line distance. Drive when it's under ~300 road miles. */
export function driveEstimate(from: LatLng, to: LatLng) {
  const road = Math.round(miles(from, to) * ROAD_FACTOR);
  const minutes = Math.round((road / ROAD_MPH) * 60);
  return { miles: road, minutes, suggestDrive: road < DRIVE_CUTOFF_MILES };
}
export const formatDuration = (min: number) => {
  if (min < 60) return `${Math.max(5, Math.round(min / 5) * 5)} min`;
  const m = Math.round(min / 5) * 5;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

// ---------- room blocks ----------
export type RoomBlock = { hotel?: string; code?: string; rate?: string; deadline?: string; text: string };

const BLOCK_RE = /\b(room block|hotel block|group (?:rate|code|block)|conference (?:rate|hotel)|discounted (?:room |hotel )?rate|special (?:room |hotel )?rate|booking code|group code|reservation code|promo(?:tional)? code|attendee rate)\b/i;
const HOTEL_RE = /\b((?:[A-Z][\w'&.-]*\s+){0,4}(?:Hotel|Hilton|Marriott|Hyatt|Sheraton|Westin|Embassy Suites|Holiday Inn(?: Express)?|Hampton Inn|DoubleTree|Courtyard|Renaissance|Omni|Radisson|Wyndham|Inn|Resort|Lodge|Suites)(?:\s+(?:[A-Z][\w'&.-]*|&)){0,4})/;
const CODE_RE = /\b(?:code|group code|booking code|promo code|block code)\s*(?:is|:|#|-)?\s*["“']?([A-Z0-9][A-Z0-9-]{2,14})\b/i;
const RATE_RE = /\$\s?(\d{2,4})(?:\.\d{2})?(?:\s*(?:\/|per|a)\s*night|\+?\s*tax)?/i;
const MONTHS = 'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const DEADLINE_RE = new RegExp(`\\b(?:by|before|until|no later than|cut-?off(?: date)?(?: is|:)?|deadline(?: is|:)?|expires?(?: on)?)\\s+((?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)`, 'i');

/** Pulls a group rate / room block out of the event description, or null when it doesn't mention one. */
export function extractRoomBlock(text = ''): RoomBlock | null {
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/);
  const i = sentences.findIndex((s) => BLOCK_RE.test(s));
  if (i < 0) return null;
  // The details often run on into the next sentence ("…room block at the Hilton. Use code X by May 1.").
  const chunk = sentences.slice(i, i + 2).join(' ');
  const hotel = HOTEL_RE.exec(chunk)?.[1]?.trim().replace(/^(?:The|At|At The)\s+/i, '');
  const code = CODE_RE.exec(chunk)?.[1];
  const rate = RATE_RE.exec(chunk);
  const deadline = DEADLINE_RE.exec(chunk)?.[1]?.replace(/\s+/g, ' ');
  return {
    ...(hotel ? { hotel } : {}),
    ...(code && /\d|^[A-Z0-9-]+$/.test(code) ? { code: code.toUpperCase() } : {}),
    ...(rate ? { rate: `$${rate[1]}/night` } : {}),
    ...(deadline ? { deadline } : {}),
    text: chunk.slice(0, 300),
  };
}

// ---------- booking links ----------
export type FlightSearch = { from: string; to: string; depart: string; ret: string; travellers?: number; nonstop?: boolean; cheapest?: boolean };
export type HotelSearch = { place: string; city: string; state: string; checkIn: string; checkOut: string; guests?: number; maxPrice?: number; radiusMiles?: number; cheapest?: boolean };

const enc = encodeURIComponent;
const md = (s: string) => parse(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function flightLinks(f: FlightSearch) {
  const n = Math.max(1, Math.min(9, f.travellers || 1));
  const q = `Flights from ${f.from} to ${f.to} on ${f.depart} through ${f.ret}${n > 1 ? ` for ${n} adults` : ''}${f.nonstop ? ' nonstop' : ''}${f.cheapest ? ' cheapest' : ''}`;
  return [
    { id: 'google-flights', label: 'Google Flights', url: `https://www.google.com/travel/flights?q=${enc(q)}` },
    { id: 'kayak-flights', label: 'Kayak', url: `https://www.kayak.com/flights/${f.from}-${f.to}/${f.depart}/${f.ret}/${n}adults?sort=${f.cheapest ? 'price_a' : 'bestflight_a'}${f.nonstop ? '&fs=stops=0' : ''}` },
  ];
}

export function hotelLinks(h: HotelSearch) {
  const g = Math.max(1, Math.min(9, h.guests || 1));
  const where = [h.place, h.city, h.state].filter(Boolean).join(', ');
  const nights = nightsBetween(h.checkIn, h.checkOut);
  const links = [
    { id: 'google-hotels', label: 'Google Hotels', url: `https://www.google.com/travel/search?q=${enc(`${h.cheapest ? 'cheapest ' : ''}hotels ${h.radiusMiles ? `within ${h.radiusMiles} mile${h.radiusMiles === 1 ? '' : 's'} of` : 'near'} ${where} ${md(h.checkIn)} to ${md(h.checkOut)}${h.maxPrice ? ` under $${h.maxPrice}` : ''}`)}` },
    { id: 'booking', label: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${enc(where)}&checkin=${h.checkIn}&checkout=${h.checkOut}&group_adults=${g}&no_rooms=1${h.cheapest ? '&order=price' : ''}${h.maxPrice ? `&nflt=${enc(`price=USD-min-${h.maxPrice}-1`)}` : ''}` },
    { id: 'kayak-hotels', label: 'Kayak', url: `https://www.kayak.com/hotels/${enc(`${h.city},${h.state}`)}/${h.checkIn}/${h.checkOut}/${g}adults?sort=${h.cheapest ? 'price_a' : 'distance_a'}` },
  ];
  // Longer stays: a rental is often cheaper.
  if (nights >= 4) links.push({ id: 'airbnb', label: 'Airbnb', url: `https://www.airbnb.com/s/${enc(`${h.city}, ${h.state}`)}/homes?checkin=${h.checkIn}&checkout=${h.checkOut}&adults=${g}${h.maxPrice ? `&price_max=${h.maxPrice}` : ''}` });
  return links;
}

export const directionsLink = (from: string, to: string) => `https://www.google.com/maps/dir/?api=1&origin=${enc(from)}&destination=${enc(to)}&travelmode=driving`;
