// Where the landing-page globe should look.
// Plain JS (no TypeScript) so the Node test suites can import it directly.
//
//  previewFromText(text)  → rough target while someone is still typing (ZIP → state, "City, ST" → state,
//                           state name / code → state). Purely local: no network requests.
//  targetFromPlace(place) → precise target for a place the server confirmed (zoom depends on what matched).
//  targetFromCoords(lat, lng) → "Use my location".

/** Approximate geographic centres: [lat, lng, name]. */
export const STATES = {
  AL: [32.8, -86.8, 'Alabama'], AK: [64.2, -152.3, 'Alaska'], AZ: [34.3, -111.7, 'Arizona'], AR: [34.9, -92.4, 'Arkansas'],
  CA: [37.2, -119.5, 'California'], CO: [39.0, -105.5, 'Colorado'], CT: [41.6, -72.7, 'Connecticut'], DE: [39.0, -75.5, 'Delaware'],
  DC: [38.9, -77.0, 'District of Columbia'], FL: [28.6, -82.4, 'Florida'], GA: [32.7, -83.4, 'Georgia'], HI: [20.8, -156.3, 'Hawaii'],
  ID: [44.4, -114.6, 'Idaho'], IL: [40.0, -89.2, 'Illinois'], IN: [39.9, -86.3, 'Indiana'], IA: [42.1, -93.5, 'Iowa'],
  KS: [38.5, -98.4, 'Kansas'], KY: [37.5, -85.3, 'Kentucky'], LA: [31.1, -92.0, 'Louisiana'], ME: [45.4, -69.2, 'Maine'],
  MD: [39.0, -76.8, 'Maryland'], MA: [42.3, -71.8, 'Massachusetts'], MI: [44.3, -85.4, 'Michigan'], MN: [46.3, -94.3, 'Minnesota'],
  MS: [32.7, -89.7, 'Mississippi'], MO: [38.4, -92.5, 'Missouri'], MT: [47.0, -109.6, 'Montana'], NE: [41.5, -99.8, 'Nebraska'],
  NV: [39.3, -116.6, 'Nevada'], NH: [43.7, -71.6, 'New Hampshire'], NJ: [40.2, -74.7, 'New Jersey'], NM: [34.4, -106.1, 'New Mexico'],
  NY: [42.9, -75.5, 'New York'], NC: [35.6, -79.4, 'North Carolina'], ND: [47.5, -100.5, 'North Dakota'], OH: [40.3, -82.8, 'Ohio'],
  OK: [35.6, -97.5, 'Oklahoma'], OR: [43.9, -120.6, 'Oregon'], PA: [40.9, -77.8, 'Pennsylvania'], RI: [41.7, -71.5, 'Rhode Island'],
  SC: [33.9, -80.9, 'South Carolina'], SD: [44.4, -100.2, 'South Dakota'], TN: [35.9, -86.4, 'Tennessee'], TX: [31.5, -99.3, 'Texas'],
  UT: [39.3, -111.7, 'Utah'], VT: [44.1, -72.7, 'Vermont'], VA: [37.5, -78.9, 'Virginia'], WA: [47.4, -120.5, 'Washington'],
  WV: [38.6, -80.6, 'West Virginia'], WI: [44.6, -89.9, 'Wisconsin'], WY: [43.0, -107.6, 'Wyoming'], PR: [18.2, -66.5, 'Puerto Rico'],
};

const NAME_TO_CODE = Object.fromEntries(Object.entries(STATES).map(([code, [, , name]]) => [name.toLowerCase(), code]));

/** First three ZIP digits → state, as inclusive ranges. Approximate: good enough to turn the globe. */
const ZIP3 = [
  [5, 5, 'NY'], [6, 9, 'PR'], [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'], [39, 49, 'ME'], [50, 54, 'VT'], [55, 55, 'MA'],
  [56, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'], [100, 149, 'NY'], [150, 196, 'PA'], [197, 199, 'DE'], [200, 205, 'DC'],
  [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'], [270, 289, 'NC'], [290, 299, 'SC'], [300, 319, 'GA'], [320, 349, 'FL'],
  [350, 369, 'AL'], [370, 385, 'TN'], [386, 397, 'MS'], [398, 399, 'GA'], [400, 427, 'KY'], [430, 458, 'OH'], [460, 479, 'IN'],
  [480, 499, 'MI'], [500, 528, 'IA'], [530, 549, 'WI'], [550, 567, 'MN'], [569, 569, 'DC'], [570, 577, 'SD'], [580, 588, 'ND'],
  [590, 599, 'MT'], [600, 629, 'IL'], [630, 658, 'MO'], [660, 679, 'KS'], [680, 693, 'NE'], [700, 714, 'LA'], [716, 729, 'AR'],
  [730, 732, 'OK'], [733, 733, 'TX'], [734, 749, 'OK'], [750, 799, 'TX'], [800, 816, 'CO'], [820, 831, 'WY'], [832, 838, 'ID'],
  [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [885, 885, 'TX'], [889, 898, 'NV'], [900, 961, 'CA'], [967, 968, 'HI'],
  [970, 979, 'OR'], [980, 994, 'WA'], [995, 999, 'AK'],
];

const MAX_LEN = 120;
const ZOOM_BY_KIND = { address: 11, zip: 9, city: 8, place: 8, county: 7, state: 5 };

/** Two-letter code for "TX", "tx", "Texas", "texas" — or null. */
export function stateCode(input) {
  const s = String(input || '').trim().replace(/\.$/, '');
  if (!s) return null;
  if (/^[A-Za-z]{2}$/.test(s) && STATES[s.toUpperCase()]) return s.toUpperCase();
  return NAME_TO_CODE[s.toLowerCase()] || null;
}

export function stateFromZip(zip) {
  const m = /^(\d{3})\d{2}(?:-\d{4})?$/.exec(String(zip || '').trim());
  if (!m) return null;
  const n = Number(m[1]);
  const hit = ZIP3.find(([a, b]) => n >= a && n <= b);
  return hit ? hit[2] : null;
}

const stateTarget = (code, label) => {
  const [lat, lng, name] = STATES[code];
  return { lat, lng, zoom: 5, label: label || name, precision: 'state', state: code };
};

/** Rough target from what's typed so far, or null when nothing recognisable is there yet. */
export function previewFromText(text) {
  const t = String(text || '').trim();
  if (!t || t.length > MAX_LEN) return null;
  const zipState = stateFromZip(t);
  if (zipState) return stateTarget(zipState, `${t.slice(0, 5)} · ${STATES[zipState][2]}`);
  // "Phoenix, AZ", "Maricopa County, Arizona", "Savannah, GA 31401"
  const comma = /,\s*([A-Za-z .]+?)(?:\s+\d{5}(?:-\d{4})?)?$/.exec(t);
  if (comma) {
    const code = stateCode(comma[1]);
    if (code) return stateTarget(code, t.replace(/\s+\d{5}(?:-\d{4})?$/, ''));
  }
  // A state on its own: "Texas", "tx"
  const code = stateCode(t);
  if (code && (t.length > 2 || t === t.toUpperCase())) return stateTarget(code);
  return null;
}

const validCoord = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/** Precise target from the server's matched place ({ kind, label, state, lat, lng }). */
export function targetFromPlace(place) {
  if (!place) return null;
  const lat = place.lat == null ? NaN : Number(place.lat), lng = place.lng == null ? NaN : Number(place.lng);
  const label = String(place.label || '').split(' · ')[0].slice(0, MAX_LEN);
  if (validCoord(lat, lng)) {
    return { lat, lng, zoom: ZOOM_BY_KIND[place.kind] || 8, label, precision: place.kind || 'place', state: stateCode(place.state) };
  }
  const code = stateCode(place.state);
  return code ? stateTarget(code, label || undefined) : null;
}

export function targetFromCoords(lat, lng, label = 'Your location') {
  const a = Number(lat), b = Number(lng);
  return validCoord(a, b) ? { lat: a, lng: b, zoom: 10, label, precision: 'device', state: null } : null;
}

/** Same spot and zoom (to the 3rd decimal)? Used to skip re-flying to where we already are. */
export const sameTarget = (a, b) => !!a && !!b && a.zoom === b.zoom && Math.abs(a.lat - b.lat) < 1e-3 && Math.abs(a.lng - b.lng) < 1e-3;
