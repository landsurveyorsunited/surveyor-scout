// Marvin's surveying calculators. Marvin never does arithmetic himself: he emits a ```marvin block with
// {"action":"calc", ...} and the chat runs it here. Input comes from a model, so it is untrusted:
// everything is validated and runCalc never throws; bad input returns { error: 'plain-English message' }.
// Plain JavaScript so the same code runs in the app (via CalcCard.tsx) and in the Node test suite.

const RAD = Math.PI / 180;
const USFT = 1200 / 3937; // metres per US survey foot
const IFT = 0.3048; // metres per international foot
const SQFT_PER_ACRE = 43560;
const MAX_COURSES = 200;
const MAX_POINTS = 500;
const MAX_ABS = 1e9;

class CalcError extends Error {}
const fail = (msg) => { throw new CalcError(msg); };

// ---------- numbers ----------

/** Finite number from a number or numeric string, else null. */
export function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const s = v.replace(/,/g, '').trim();
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function need(v, what, { positive = false } = {}) {
  const n = toNum(v);
  if (n === null) fail(`${what} must be a number.`);
  if (Math.abs(n) > MAX_ABS) fail(`${what} is too large.`);
  if (positive && !(n > 0)) fail(`${what} must be greater than zero.`);
  return n;
}

/** Fixed decimals with thousands separators. */
export function fmt(n, d = 2, commas = false) {
  if (!Number.isFinite(n)) return '—';
  let s = (Math.abs(n) < 0.5 * 10 ** -d ? 0 : n).toFixed(d);
  if (commas) {
    const [i, f] = s.split('.');
    s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f !== undefined ? '.' + f : '');
  }
  return s;
}

/** Up to `max` decimals, trailing zeros trimmed, with commas. */
function fmtSmart(n) {
  if (!Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  const d = a === 0 ? 0 : a >= 1 ? 4 : Math.min(10, 3 - Math.floor(Math.log10(a)) + 2);
  let s = fmt(n, d, true);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

// ---------- units ----------

function parseUnits(u) {
  if (u === undefined || u === null || u === '') return 'ft';
  const s = String(u).trim().toLowerCase().replace(/[\s_.-]/g, '');
  if (['ft', 'usft', 'feet', 'foot', 'usfeet', 'ussurveyfeet', 'ussurveyfoot', 'surveyfeet', 'surveyfoot'].includes(s)) return 'ft';
  if (['m', 'meter', 'meters', 'metre', 'metres'].includes(s)) return 'm';
  fail(`Units "${String(u).slice(0, 20)}" not recognised: use "ft" (US survey feet) or "m".`);
}
const dec = (units) => (units === 'm' ? 3 : 2);

// ---------- angles ----------

/** Degrees from decimal degrees or DMS text ("45-30-15", 45°30'15", "45 30 15", "45d30m15s"). Null if unreadable. */
export function parseAngle(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  let s = v.trim().replace(/[′’‘`]/g, "'").replace(/[″“”]/g, '"').replace(/''/g, '"');
  if (!s) return null;
  let sign = 1;
  if (/^[-+]/.test(s)) { if (s[0] === '-') sign = -1; s = s.slice(1).trim(); }
  const plain = toNum(s);
  if (plain !== null) return sign * plain;
  const parts = s.split(/\s*(?:°|º|˚|d(?:eg)?|'|m(?:in)?|"|s(?:ec)?|-|:|\s)\s*/i).filter((p) => p !== '');
  if (parts.length < 1 || parts.length > 3) return null;
  const nums = parts.map(toNum);
  if (nums.some((n) => n === null || n < 0)) return null;
  const [d, m = 0, sec = 0] = nums;
  if (parts.length > 1 && !Number.isInteger(d)) return null;
  if (parts.length > 2 && !Number.isInteger(m)) return null;
  if (m >= 60 || sec >= 60) return null;
  return sign * (d + m / 60 + sec / 3600);
}

/** Azimuth (degrees from north) from a quadrant bearing like "N 45°30'15\" E" or "S12-05W". Null if unreadable. */
export function parseBearing(v) {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^([NS])\s*(.*?)\s*([EW])$/i);
  if (!m) return null;
  const a = m[2].trim() === '' ? 0 : parseAngle(m[2]);
  if (a === null || a < 0 || a > 90) return null;
  const ns = m[1].toUpperCase();
  const ew = m[3].toUpperCase();
  if (ns === 'N') return ew === 'E' ? a : (360 - a) % 360;
  return ew === 'E' ? 180 - a : 180 + a;
}

/** Splits degrees into whole d, m, s (rounded to the second, carried). */
function dmsParts(deg) {
  let total = Math.round(Math.abs(deg) * 3600);
  const d = Math.floor(total / 3600); total -= d * 3600;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return { d, m, s, neg: deg < 0 && (d || m || s) };
}
const pad = (n) => String(n).padStart(2, '0');

/** 45°30'15" */
export function formatDMS(deg) {
  const { d, m, s, neg } = dmsParts(deg);
  return `${neg ? '-' : ''}${d}°${pad(m)}'${pad(s)}"`;
}

const normAz = (az) => { const a = az % 360; return a < 0 ? a + 360 : a; };

/** Azimuth -> quadrant bearing "N 45°30'15\" E", using the azimuth rounded to whole seconds. */
export function formatBearing(az) {
  const secs = Math.round(normAz(az) * 3600) % (360 * 3600);
  const a = secs / 3600;
  if (a <= 90) return `N ${formatDMS(a)} E`;
  if (a <= 180) return `S ${formatDMS(180 - a)} E`;
  if (a < 270) return `S ${formatDMS(a - 180)} W`;
  return `N ${formatDMS(360 - a)} W`;
}

function readDirection(c, what) {
  if (c.bearing !== undefined && c.bearing !== null && c.bearing !== '') {
    const az = parseBearing(c.bearing);
    if (az === null) fail(`${what}: bearing "${String(c.bearing).slice(0, 30)}" is not a quadrant bearing like N 45°30'15" E.`);
    return az;
  }
  if (c.azimuth !== undefined && c.azimuth !== null && c.azimuth !== '') {
    const az = parseAngle(c.azimuth);
    if (az === null || az < 0 || az > 360) fail(`${what}: azimuth "${String(c.azimuth).slice(0, 30)}" must be an angle from 0 to 360 degrees.`);
    return normAz(az);
  }
  fail(`${what} needs a bearing or an azimuth.`);
}

// ---------- points ----------

function readPoint(p, what) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) fail(`${what} must have n (northing) and e (easting).`);
  const pick = (...keys) => keys.map((k) => p[k]).find((v) => v !== undefined && v !== null && v !== '');
  const n = pick('n', 'N', 'northing', 'Northing', 'north');
  const e = pick('e', 'E', 'easting', 'Easting', 'east');
  if (n === undefined || e === undefined) fail(`${what} must have n (northing) and e (easting).`);
  return { n: need(n, `${what} northing`), e: need(e, `${what} easting`) };
}

function shoelace(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.e * b.n - b.e * a.n;
  }
  return Math.abs(s) / 2;
}

function areaRows(area, units) {
  if (units === 'm') {
    return [
      { label: 'Area (sq m)', value: fmt(area, 3, true) },
      { label: 'Area (hectares)', value: fmt(area / 10000, 4, true) },
    ];
  }
  return [
    { label: 'Area (sq ft)', value: fmt(area, 2, true) },
    { label: 'Area (acres)', value: fmt(area / SQFT_PER_ACRE, 4, true) },
  ];
}
const areaStep = (area, units) => (units === 'm'
  ? `Hectares = ${fmt(area, 3, true)} sq m ÷ 10,000 = ${fmt(area / 10000, 4, true)} ha`
  : `Acres = ${fmt(area, 2, true)} sq ft ÷ 43,560 = ${fmt(area / SQFT_PER_ACRE, 4, true)} ac`);

// ---------- 1. inverse ----------

function inverse(spec) {
  const units = parseUnits(spec.units);
  const d = dec(units);
  const a = readPoint(spec.from, 'From point');
  const b = readPoint(spec.to, 'To point');
  const dN = b.n - a.n;
  const dE = b.e - a.e;
  const dist = Math.hypot(dN, dE);
  if (dist < 1e-9) fail('The two points are the same, so there is no direction between them.');
  const az = normAz(Math.atan2(dE, dN) / RAD);
  return {
    title: 'Inverse',
    rows: [
      { label: `Distance (${units})`, value: fmt(dist, d) },
      { label: 'Azimuth', value: formatDMS(az) },
      { label: 'Bearing', value: formatBearing(az) },
      { label: `ΔN (${units})`, value: fmt(dN, d) },
      { label: `ΔE (${units})`, value: fmt(dE, d) },
    ],
    steps: [
      `ΔN = ${fmt(b.n, d)} − ${fmt(a.n, d)} = ${fmt(dN, d)}`,
      `ΔE = ${fmt(b.e, d)} − ${fmt(a.e, d)} = ${fmt(dE, d)}`,
      `Distance = √(ΔN² + ΔE²) = √(${fmt(dN, d)}² + ${fmt(dE, d)}²) = ${fmt(dist, d)} ${units}`,
      `Azimuth = atan2(ΔE, ΔN) = ${fmt(az, 6)}° = ${formatDMS(az)}`,
      `Bearing: azimuth in quadrant ${dN >= 0 ? 'N' : 'S'}${dE >= 0 ? 'E' : 'W'} → ${formatBearing(az)}`,
    ],
  };
}

// ---------- 2. traverse ----------

function traverse(spec) {
  const units = parseUnits(spec.units);
  const d = dec(units);
  const start = readPoint(spec.start, 'Start point');
  if (!Array.isArray(spec.courses) || spec.courses.length === 0) fail('A traverse needs a list of courses, each with a bearing or azimuth and a distance.');
  if (spec.courses.length > MAX_COURSES) fail(`Too many courses (the limit is ${MAX_COURSES}).`);
  const hasClose = spec.closeTo !== undefined && spec.closeTo !== null;
  const end = hasClose ? readPoint(spec.closeTo, 'Closing point') : start;
  const loop = !hasClose || (Math.abs(end.n - start.n) < 1e-9 && Math.abs(end.e - start.e) < 1e-9);
  if (loop && spec.courses.length < 3) fail('A closed loop traverse needs at least three courses.');

  const courses = spec.courses.map((c, i) => {
    const what = `Course ${i + 1}`;
    if (!c || typeof c !== 'object') fail(`${what} must have a bearing or azimuth and a distance.`);
    const az = readDirection(c, what);
    const dist = need(c.distance ?? c.dist ?? c.length, `${what} distance`, { positive: true });
    const r = az * RAD;
    return { az, dist, lat: dist * Math.cos(r), dep: dist * Math.sin(r) };
  });

  const P = courses.reduce((s, c) => s + c.dist, 0);
  const sumLat = courses.reduce((s, c) => s + c.lat, 0);
  const sumDep = courses.reduce((s, c) => s + c.dep, 0);
  const needLat = end.n - start.n;
  const needDep = end.e - start.e;
  const eN = sumLat - needLat; // computed end minus fixed end
  const eE = sumDep - needDep;
  const mis = Math.hypot(eN, eE);
  const exact = mis < 1e-9;
  const ratio = exact ? Infinity : P / mis;
  const precision = exact ? 'Closes exactly' : `1:${fmt(Math.round(ratio), 0, true)}`;

  // Compass (Bowditch) rule: each course takes a share of the misclosure in proportion to its length.
  let n = start.n;
  let e = start.e;
  const pts = [{ n, e }];
  const table = [];
  courses.forEach((c, i) => {
    c.cLat = -eN * c.dist / P;
    c.cDep = -eE * c.dist / P;
    n += c.lat + c.cLat;
    e += c.dep + c.cDep;
    if (i === courses.length - 1) { n = end.n; e = end.e; } // land exactly on the fixed end (removes rounding drift)
    pts.push({ n, e });
    const to = loop && i === courses.length - 1 ? 1 : i + 2;
    table.push([`${i + 1}–${to}`, formatBearing(c.az), fmt(c.dist, d), fmt(c.lat, d), fmt(c.dep, d), fmt(c.cLat, d), fmt(c.cDep, d), fmt(n, d), fmt(e, d)]);
  });
  table.unshift(['Start 1', '', '', '', '', '', '', fmt(start.n, d), fmt(start.e, d)]);
  table.push(['Sum', '', fmt(P, d), fmt(sumLat, d), fmt(sumDep, d), fmt(-eN, d), fmt(-eE, d), '', '']);

  const rows = [
    { label: `Perimeter (${units})`, value: fmt(P, d) },
    { label: `Σ latitudes (${units})`, value: fmt(sumLat, d) },
    { label: `Σ departures (${units})`, value: fmt(sumDep, d) },
    { label: `Linear misclosure (${units})`, value: fmt(mis, d) },
    { label: 'Misclosure direction', value: exact ? '—' : formatBearing(Math.atan2(eE, eN) / RAD) },
    { label: 'Precision', value: precision },
  ];
  const steps = [
    'Latitude = distance × cos(azimuth); departure = distance × sin(azimuth).',
    ...courses.slice(0, 50).map((c, i) => `Course ${i + 1}: az ${formatDMS(c.az)}, lat = ${fmt(c.dist, d)} × cos = ${fmt(c.lat, d)}, dep = ${fmt(c.dist, d)} × sin = ${fmt(c.dep, d)}`),
    loop
      ? `Closed loop: Σ lat and Σ dep should be 0. Error N = ${fmt(eN, d)}, error E = ${fmt(eE, d)}.`
      : `Should reach the closing point: needed ΔN = ${fmt(needLat, d)}, ΔE = ${fmt(needDep, d)}. Error N = ${fmt(sumLat, d)} − ${fmt(needLat, d)} = ${fmt(eN, d)}, error E = ${fmt(sumDep, d)} − ${fmt(needDep, d)} = ${fmt(eE, d)}.`,
    `Linear misclosure = √(${fmt(eN, d)}² + ${fmt(eE, d)}²) = ${fmt(mis, d)} ${units}`,
    exact ? 'No misclosure, so no adjustment is needed.' : `Precision = perimeter ÷ misclosure = ${fmt(P, d)} ÷ ${fmt(mis, 4)} = ${precision}`,
    `Compass (Bowditch) rule: correction in lat = −(error N) × course length ÷ perimeter = −(${fmt(eN, d)}) × L ÷ ${fmt(P, d)}; same for departures with error E.`,
  ];

  if (loop) {
    const poly = pts.slice(0, -1);
    const area = shoelace(poly);
    rows.push(...areaRows(area, units));
    steps.push(`Area by coordinates (adjusted points): A = ½ |Σ (Eᵢ × Nᵢ₊₁ − Eᵢ₊₁ × Nᵢ)| = ${fmt(area, d, true)} sq ${units}`, areaStep(area, units));
  }

  return {
    title: loop ? 'Closed traverse' : 'Traverse',
    rows,
    steps,
    table: { head: ['Course', 'Bearing', `Dist (${units})`, 'Latitude', 'Departure', 'Corr. lat', 'Corr. dep', 'Adj. N', 'Adj. E'], body: table },
  };
}

// ---------- 3. curve ----------

function bisect(f, lo, hi) {
  let flo = f(lo);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else hi = mid;
  }
  return (lo + hi) / 2;
}

const CURVE_KEYS = {
  radius: ['radius', 'R', 'r'],
  delta: ['delta', 'Δ', 'deltaAngle', 'central_angle', 'centralAngle', 'I'],
  arc: ['arc', 'L', 'length', 'arcLength', 'arc_length'],
  chord: ['chord', 'C', 'chordLength', 'chord_length'],
  tangent: ['tangent', 'T', 'tangentLength', 'tangent_length'],
};
const CURVE_PAIRS = [['radius', 'delta'], ['radius', 'arc'], ['radius', 'chord'], ['radius', 'tangent'], ['delta', 'arc'], ['delta', 'chord'], ['delta', 'tangent'], ['arc', 'chord'], ['arc', 'tangent'], ['chord', 'tangent']];

function curve(spec) {
  const units = parseUnits(spec.units);
  const d = dec(units);
  const given = {};
  for (const [k, aliases] of Object.entries(CURVE_KEYS)) {
    const raw = aliases.map((a) => spec[a]).find((v) => v !== undefined && v !== null && v !== '');
    if (raw === undefined) continue;
    if (k === 'delta') {
      const a = parseAngle(raw);
      if (a === null) fail(`Delta "${String(raw).slice(0, 30)}" is not an angle.`);
      if (!(a > 0 && a < 180)) fail('Delta must be between 0° and 180° for a simple curve.');
      given.delta = a;
    } else {
      given[k] = need(raw, k[0].toUpperCase() + k.slice(1), { positive: true });
    }
  }
  const pair = CURVE_PAIRS.find(([a, b]) => given[a] !== undefined && given[b] !== undefined);
  if (!pair) fail('A curve needs two of: radius, delta, arc, chord, tangent.');
  const [p, q] = pair;
  const steps = [];
  const extra = Object.keys(given).filter((k) => k !== p && k !== q);
  if (extra.length) steps.push(`Solved from ${p} and ${q}; ignored ${extra.join(', ')}.`);

  let R; let x; // x = Δ/2 in radians
  const { radius, delta, arc, chord, tangent } = given;
  const key = `${p}+${q}`;
  if (key === 'radius+delta') { R = radius; x = delta * RAD / 2; }
  else if (key === 'radius+arc') {
    R = radius; x = arc / R / 2;
    steps.push(`Δ = L ÷ R = ${fmt(arc, d)} ÷ ${fmt(R, d)} = ${fmt(2 * x, 8)} rad`);
  } else if (key === 'radius+chord') {
    if (chord > 2 * radius) fail('The chord cannot be longer than the diameter (2 × radius).');
    R = radius; x = Math.asin(chord / (2 * R));
    steps.push(`Δ = 2 asin(C ÷ 2R) = 2 asin(${fmt(chord, d)} ÷ ${fmt(2 * R, d)})`);
  } else if (key === 'radius+tangent') {
    R = radius; x = Math.atan(tangent / R);
    steps.push(`Δ = 2 atan(T ÷ R) = 2 atan(${fmt(tangent, d)} ÷ ${fmt(R, d)})`);
  } else if (key === 'delta+arc') {
    x = delta * RAD / 2; R = arc / (2 * x);
    steps.push(`R = L ÷ Δ(rad) = ${fmt(arc, d)} ÷ ${fmt(2 * x, 8)} = ${fmt(R, d)}`);
  } else if (key === 'delta+chord') {
    x = delta * RAD / 2; R = chord / (2 * Math.sin(x));
    steps.push(`R = C ÷ (2 sin(Δ/2)) = ${fmt(chord, d)} ÷ (2 × ${fmt(Math.sin(x), 8)}) = ${fmt(R, d)}`);
  } else if (key === 'delta+tangent') {
    x = delta * RAD / 2; R = tangent / Math.tan(x);
    steps.push(`R = T ÷ tan(Δ/2) = ${fmt(tangent, d)} ÷ ${fmt(Math.tan(x), 8)} = ${fmt(R, d)}`);
  } else if (key === 'arc+chord') {
    const k = chord / arc;
    if (!(k < 1 && k > 2 / Math.PI)) fail('That chord and arc do not make a simple curve: the chord must be shorter than the arc but more than 2/π of it.');
    x = bisect((t) => Math.sin(t) / t - k, 1e-12, Math.PI / 2);
    R = arc / (2 * x);
    steps.push(`Solve sin(Δ/2) ÷ (Δ/2) = C ÷ L = ${fmt(k, 8)} by bisection → Δ/2 = ${fmt(x, 10)} rad; R = L ÷ Δ = ${fmt(R, d)}`);
  } else if (key === 'arc+tangent') {
    const k = tangent / arc;
    if (!(k > 0.5)) fail('That tangent and arc do not make a simple curve: the tangent must be more than half the arc.');
    let hi = Math.PI / 2 - 1e-12;
    if (Math.tan(hi) / (2 * hi) < k) fail('That tangent is too long for the arc to make a curve under 180°.');
    x = bisect((t) => Math.tan(t) / (2 * t) - k, 1e-12, hi);
    R = arc / (2 * x);
    steps.push(`Solve tan(Δ/2) ÷ Δ = T ÷ L = ${fmt(k, 8)} by bisection → Δ/2 = ${fmt(x, 10)} rad; R = L ÷ Δ = ${fmt(R, d)}`);
  } else if (key === 'chord+tangent') {
    if (!(chord < 2 * tangent)) fail('The chord must be shorter than twice the tangent.');
    x = Math.acos(chord / (2 * tangent));
    R = tangent / Math.tan(x);
    steps.push(`cos(Δ/2) = C ÷ 2T = ${fmt(chord / (2 * tangent), 8)}; R = T ÷ tan(Δ/2) = ${fmt(R, d)}`);
  }
  if (!(x > 0 && x < Math.PI / 2) || !(R > 0) || !Number.isFinite(R)) fail('Those values do not make a simple curve with Δ under 180°.');

  const D = 2 * x / RAD;
  const L = R * 2 * x;
  const C = 2 * R * Math.sin(x);
  const T = R * Math.tan(x);
  const E = R * (1 / Math.cos(x) - 1);
  const M = R * (1 - Math.cos(x));
  const rows = [
    { label: `Radius R (${units})`, value: fmt(R, d) },
    { label: 'Delta Δ', value: formatDMS(D) },
    { label: `Arc length L (${units})`, value: fmt(L, d) },
    { label: `Chord C (${units})`, value: fmt(C, d) },
    { label: `Tangent T (${units})`, value: fmt(T, d) },
    { label: `External E (${units})`, value: fmt(E, d) },
    { label: `Middle ordinate M (${units})`, value: fmt(M, d) },
  ];
  steps.push(
    `Δ = ${fmt(D, 6)}° = ${formatDMS(D)}, Δ/2 = ${fmt(D / 2, 6)}°`,
    `L = R × Δ(rad) = ${fmt(R, d)} × ${fmt(2 * x, 8)} = ${fmt(L, d)}`,
    `C = 2R sin(Δ/2) = 2 × ${fmt(R, d)} × ${fmt(Math.sin(x), 8)} = ${fmt(C, d)}`,
    `T = R tan(Δ/2) = ${fmt(R, d)} × ${fmt(Math.tan(x), 8)} = ${fmt(T, d)}`,
    `E = R (sec(Δ/2) − 1) = ${fmt(E, d)}`,
    `M = R (1 − cos(Δ/2)) = ${fmt(M, d)}`,
  );
  if (units === 'ft') {
    const Dc = 18000 / (Math.PI * R);
    rows.push({ label: 'Degree of curve (arc)', value: formatDMS(Dc) });
    steps.push(`Degree of curve (arc definition, 100-ft arc) = 5729.578 ÷ R = 5729.578 ÷ ${fmt(R, d)} = ${fmt(Dc, 6)}° = ${formatDMS(Dc)}`);
  }
  return { title: 'Horizontal curve', rows, steps };
}

// ---------- 4. area ----------

function area(spec) {
  const units = parseUnits(spec.units);
  const d = dec(units);
  if (!Array.isArray(spec.points) || spec.points.length < 3) fail('Area by coordinates needs at least three points with n and e.');
  if (spec.points.length > MAX_POINTS) fail(`Too many points (the limit is ${MAX_POINTS}).`);
  let pts = spec.points.map((p, i) => readPoint(p, `Point ${i + 1}`));
  const f = pts[0]; const l = pts[pts.length - 1];
  if (pts.length > 3 && Math.abs(f.n - l.n) < 1e-9 && Math.abs(f.e - l.e) < 1e-9) pts = pts.slice(0, -1); // repeated closing point
  const A = shoelace(pts);
  if (A < 1e-9) fail('Those points enclose no area (they may all lie on one line).');
  let P = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i]; const b = pts[(i + 1) % pts.length]; P += Math.hypot(b.n - a.n, b.e - a.e); }
  return {
    title: 'Area by coordinates',
    rows: [...areaRows(A, units), { label: `Perimeter (${units})`, value: fmt(P, d) }, { label: 'Points', value: String(pts.length) }],
    steps: [
      `Shoelace formula: A = ½ |Σ (Eᵢ × Nᵢ₊₁ − Eᵢ₊₁ × Nᵢ)| over ${pts.length} points, returning to point 1.`,
      `A = ${fmt(A, d, true)} sq ${units}`,
      areaStep(A, units),
      `Perimeter = sum of the ${pts.length} side lengths √(ΔN² + ΔE²) = ${fmt(P, d)} ${units}`,
    ],
  };
}

// ---------- 5. convert ----------

// [metres (or sq m) per unit, display name, note]
const LENGTHS = {
  ft: [USFT, 'US survey ft', 'US survey foot = 1200/3937 m (deprecated 31 Dec 2022 but still in older records)'],
  ift: [IFT, 'international ft', 'International foot = 0.3048 m exactly'],
  in: [0.0254, 'in', 'Inch = 0.0254 m'],
  yd: [0.9144, 'yd', 'Yard = 0.9144 m'],
  m: [1, 'm', ''],
  km: [1000, 'km', ''],
  mi: [1609.344, 'mi', 'Mile = international statute mile, 1609.344 m'],
  usmi: [5280 * USFT, 'US survey mi', 'US survey mile = 5280 US survey ft'],
  chain: [66 * USFT, 'chains', "Gunter's chain = 66 US survey ft = 100 links"],
  link: [0.66 * USFT, 'links', 'Link = 0.66 US survey ft (1/100 chain)'],
  rod: [16.5 * USFT, 'rods', 'Rod (pole, perch) = 16.5 US survey ft'],
  vara: [(100 / 36) * USFT, 'Texas varas', 'Texas vara = 33⅓ in = 2.777778 US survey ft'],
  cvara: [2.75 * USFT, 'California varas', 'California vara = 33 in = 2.75 US survey ft'],
  arpent: [191.835 * USFT, 'arpents', 'Linear arpent (French, Louisiana) = 191.835 ft'],
};
const AREAS = {
  sqft: [USFT ** 2, 'sq ft', 'Square foot taken as the US survey foot squared'],
  sqift: [IFT ** 2, 'sq international ft', 'International square foot = 0.09290304 sq m'],
  sqm: [1, 'sq m', ''],
  sqkm: [1e6, 'sq km', ''],
  hectare: [1e4, 'hectares', 'Hectare = 10,000 sq m'],
  acre: [SQFT_PER_ACRE * USFT ** 2, 'acres', 'Acre = 43,560 sq ft = 10 square chains'],
  sqmi: [640 * SQFT_PER_ACRE * USFT ** 2, 'sq mi', 'Square mile (section) = 640 acres'],
  sqchain: [(66 * USFT) ** 2, 'sq chains', 'Square chain = 4,356 sq ft'],
  sqrod: [(16.5 * USFT) ** 2, 'sq rods', 'Square rod = 272.25 sq ft'],
  arpent2: [(191.835 * USFT) ** 2, 'square arpents', 'Square arpent = 191.835² sq ft ≈ 0.8448 acre'],
  sqvara: [((100 / 36) * USFT) ** 2, 'sq Texas varas', 'Square Texas vara = 7.716 sq ft'],
  labor: [1e6 * ((100 / 36) * USFT) ** 2, 'labors', 'Texas labor = 1,000,000 sq varas ≈ 177.14 acres'],
  league: [25e6 * ((100 / 36) * USFT) ** 2, 'leagues', 'Texas league = 25,000,000 sq varas ≈ 4,428.4 acres'],
};
const ALIASES = {
  ft: ['ft', 'usft', 'feet', 'foot', 'usfeet', 'usfoot', 'ussurveyfoot', 'ussurveyfeet', 'surveyfoot', 'surveyfeet', 'sft'],
  ift: ['ift', 'intft', 'internationalft', 'internationalfoot', 'internationalfeet', 'intlft', 'intlfoot'],
  in: ['in', 'inch', 'inches'],
  yd: ['yd', 'yard', 'yards'],
  m: ['m', 'meter', 'meters', 'metre', 'metres'],
  km: ['km', 'kilometer', 'kilometers', 'kilometre', 'kilometres'],
  mi: ['mi', 'mile', 'miles', 'statutemile', 'internationalmile'],
  usmi: ['usmi', 'surveymile', 'ussurveymile', 'usmile'],
  chain: ['chain', 'chains', 'ch', 'gunterschain', 'gunterchain'],
  link: ['link', 'links', 'lk', 'li'],
  rod: ['rod', 'rods', 'pole', 'poles', 'perch', 'perches', 'rd'],
  vara: ['vara', 'varas', 'texasvara', 'texasvaras', 'txvara', 'vrs', 'vr'],
  cvara: ['cvara', 'californiavara', 'californiavaras', 'cavara'],
  arpent: ['arpent', 'arpents', 'lineararpent'],
  sqft: ['sqft', 'ft2', 'squarefeet', 'squarefoot', 'sqfeet', 'squsft'],
  sqift: ['sqift', 'ift2', 'squareinternationalfeet'],
  sqm: ['sqm', 'm2', 'squaremeter', 'squaremeters', 'squaremetre', 'squaremetres'],
  sqkm: ['sqkm', 'km2', 'squarekilometer', 'squarekilometers'],
  hectare: ['hectare', 'hectares', 'ha'],
  acre: ['acre', 'acres', 'ac'],
  sqmi: ['sqmi', 'mi2', 'squaremile', 'squaremiles', 'section', 'sections'],
  sqchain: ['sqchain', 'sqchains', 'squarechain', 'squarechains'],
  sqrod: ['sqrod', 'sqrods', 'squarerod', 'squarerods'],
  arpent2: ['arpent2', 'sqarpent', 'sqarpents', 'squarearpent', 'squarearpents', 'arpentsq'],
  sqvara: ['sqvara', 'sqvaras', 'squarevara', 'squarevaras', 'vara2'],
  labor: ['labor', 'labors', 'labour', 'labours'],
  league: ['league', 'leagues', 'sqleague'],
};
const UNIT_LOOKUP = new Map();
for (const [k, list] of Object.entries(ALIASES)) for (const a of list) UNIT_LOOKUP.set(a, k);

function readUnit(u, what) {
  const key = String(u ?? '').trim().toLowerCase().replace(/[\s_.'’-]/g, '').replace(/²/g, '2');
  const k = UNIT_LOOKUP.get(key);
  if (!k) fail(`${what} unit "${String(u ?? '').slice(0, 20)}" is not one I know. Lengths: ft, ift, m, km, mi, chain, link, rod, vara, cvara, arpent. Areas: sqft, acre, hectare, sqm, arpent2, sqvara.`);
  return k;
}

function convert(spec) {
  const value = need(spec.value, 'Value');
  const from = readUnit(spec.from, 'From');
  const to = readUnit(spec.to, 'To');
  const lenFrom = LENGTHS[from]; const lenTo = LENGTHS[to];
  const arFrom = AREAS[from]; const arTo = AREAS[to];
  if (!((lenFrom && lenTo) || (arFrom && arTo))) fail('Can only convert a length to a length or an area to an area.');
  const [fF, nameF, noteF] = lenFrom || arFrom;
  const [fT, nameT, noteT] = lenTo || arTo;
  const base = lenFrom ? 'm' : 'sq m';
  const result = value * fF / fT;
  const steps = [noteF, noteT].filter((s, i, a) => s && a.indexOf(s) === i);
  const one = (name) => name.replace(/s$/, '');
  const unitName = (n, name) => (Math.abs(n) === 1 ? one(name) : name);
  const factor = (n) => String(Number(n.toPrecision(10)));
  steps.push(
    `${fmtSmart(value)} ${unitName(value, nameF)} × ${factor(fF)} ${base} per ${one(nameF)} = ${fmtSmart(value * fF)} ${base}`,
    `${fmtSmart(value * fF)} ${base} ÷ ${factor(fT)} ${base} per ${one(nameT)} = ${fmtSmart(result)} ${unitName(result, nameT)}`,
  );
  if (['ft', 'ift', 'sqft', 'sqift'].includes(from) || ['ft', 'ift', 'sqft', 'sqift'].includes(to)) {
    steps.push('The US survey foot (1200/3937 m) was deprecated at the end of 2022 in favour of the international foot (0.3048 m); they differ by 2 parts per million (about 1 ft in 100 miles). Check which foot the record or state plane zone uses.');
  }
  return {
    title: 'Unit conversion',
    rows: [
      { label: 'From', value: `${fmtSmart(value)} ${unitName(value, nameF)}` },
      { label: 'Result', value: `${fmtSmart(result)} ${unitName(result, nameT)}` },
    ],
    steps,
    value: result,
  };
}

// ---------- entry ----------

const CALCS = { inverse, traverse, curve, area, convert };
const TITLES = { inverse: 'Inverse', traverse: 'Traverse', curve: 'Horizontal curve', area: 'Area by coordinates', convert: 'Unit conversion' };

/**
 * Runs one calculation spec from Marvin. Never throws.
 * @param {any} spec e.g. {"calc":"inverse","from":{"n":0,"e":0},"to":{"n":100,"e":100}}
 * @returns {{title: string, rows: {label: string, value: string}[], steps: string[], table?: {head: string[], body: string[][]}, error?: string, value?: number}}
 */
export function runCalc(spec) {
  let name = '';
  try {
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { title: 'Calculation', rows: [], steps: [], error: 'No calculation was given.' };
    name = String(spec.calc ?? spec.type ?? '').trim().toLowerCase();
    const fn = Object.prototype.hasOwnProperty.call(CALCS, name) ? CALCS[name] : null;
    if (!fn) return { title: 'Calculation', rows: [], steps: [], error: `Unknown calculation "${name.slice(0, 30)}". Supported: inverse, traverse, curve, area, convert.` };
    return fn(spec);
  } catch (err) {
    const msg = err instanceof CalcError ? err.message : 'Something in the input could not be read.';
    return { title: TITLES[name] || 'Calculation', rows: [], steps: [], error: msg };
  }
}

/** Rows as plain text, for copying. */
export function calcText(result) {
  if (!result || result.error) return result?.error || '';
  return [result.title, ...result.rows.map((r) => `${r.label}: ${r.value}`)].join('\n');
}
