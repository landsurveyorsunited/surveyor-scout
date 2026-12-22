// Marvin's surveying calculators (src/components/marvin/calc.js): exact known answers and untrusted input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCalc, parseAngle, parseBearing, formatDMS, formatBearing, calcText } from '../src/components/marvin/calc.js';

const row = (r, label) => {
  const hit = r.rows.find((x) => x.label.startsWith(label));
  assert.ok(hit, `missing row ${label} in ${JSON.stringify(r)}`);
  return hit.value;
};
const num = (s) => Number(String(s).replace(/,/g, '').replace(/[^\d.-].*$/, ''));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} != ${b} (±${tol})`);

// Rhombus from known coordinates: diagonals 600 (N-S) and 800 (E-W), every side exactly 500 (3-4-5).
const A = { n: 5000, e: 5000 }; const B = { n: 5300, e: 5400 }; const C = { n: 5000, e: 5800 }; const D = { n: 4700, e: 5400 };
const az = (p, q) => { const a = Math.atan2(q.e - p.e, q.n - p.n) * 180 / Math.PI; return a < 0 ? a + 360 : a; };
const rhombus = (abDist = 500) => ({
  calc: 'traverse', start: A,
  courses: [[A, B], [B, C], [C, D], [D, A]].map(([p, q], i) => ({ azimuth: az(p, q), distance: i === 0 ? abDist : 500 })),
});

test('closed traverse from known coordinates closes with the exact area', () => {
  const r = runCalc(rhombus());
  assert.equal(r.error, undefined);
  assert.equal(r.title, 'Closed traverse');
  assert.equal(row(r, 'Perimeter'), '2000.00');
  assert.equal(row(r, 'Linear misclosure'), '0.00');
  assert.equal(row(r, 'Precision'), 'Closes exactly');
  assert.equal(row(r, 'Area (sq ft)'), '240,000.00');
  assert.equal(row(r, 'Area (acres)'), '5.5096');
  // Adjusted coordinates hit the known points.
  const pts = r.table.body.slice(1, 5).map((x) => [x[7], x[8]]);
  assert.deepEqual(pts, [['5300.00', '5400.00'], ['5000.00', '5800.00'], ['4700.00', '5400.00'], ['5000.00', '5000.00']]);
  assert.equal(r.table.body[1][1], 'N 53°07\'48" E');
});

test('quadrant bearings rounded to seconds still close to well under 1:1,000,000', () => {
  const s = rhombus();
  s.courses = s.courses.map((c) => ({ bearing: formatBearing(c.azimuth), distance: c.distance }));
  const r = runCalc(s);
  assert.equal(r.error, undefined);
  assert.ok(num(row(r, 'Linear misclosure')) < 0.01);
  near(num(row(r, 'Area (sq ft)')), 240000, 0.5);
});

test('Compass rule distributes a known misclosure and closes exactly', () => {
  const r = runCalc(rhombus(500.10)); // AB 0.10 long, along N 53°07'48" E
  assert.equal(row(r, 'Linear misclosure'), '0.10');
  assert.equal(row(r, 'Misclosure direction'), 'N 53°07\'48" E');
  assert.equal(row(r, 'Precision'), '1:20,001');
  assert.equal(row(r, 'Σ latitudes'), '0.06');
  assert.equal(row(r, 'Σ departures'), '0.08');
  const last = r.table.body[4];
  assert.deepEqual([last[7], last[8]], ['5000.00', '5000.00']);
  // B adjusted = A + raw (300.06, 400.08) − (0.06, 0.08) × 500.10 / 2000.10
  const k = 500.10 / 2000.10;
  assert.equal(r.table.body[1][7], (5300.06 - 0.06 * k).toFixed(2));
  assert.equal(r.table.body[1][8], (5400.08 - 0.08 * k).toFixed(2));
  // Corrections sum to minus the misclosure.
  const sum = r.table.body.at(-1);
  assert.deepEqual([sum[5], sum[6]], ['-0.06', '-0.08']);
});

test('open traverse to a fixed closing point', () => {
  const r = runCalc({ calc: 'traverse', start: A, closeTo: C, courses: [{ azimuth: az(A, B), distance: 500 }, { bearing: formatBearing(az(B, C)), distance: 500 }] });
  assert.equal(r.title, 'Traverse');
  assert.ok(num(row(r, 'Linear misclosure')) < 0.01);
  assert.ok(!r.rows.some((x) => x.label.startsWith('Area')));
});

test('metres label and format with 3 decimals and hectares', () => {
  const r = runCalc({ ...rhombus(), units: 'm' });
  assert.equal(row(r, 'Perimeter (m)'), '2000.000');
  assert.equal(row(r, 'Area (hectares)'), '24.0000');
});

test('inverse', () => {
  const r = runCalc({ calc: 'inverse', from: A, to: B });
  assert.equal(row(r, 'Distance (ft)'), '500.00');
  assert.equal(row(r, 'Azimuth'), '53°07\'48"');
  assert.equal(row(r, 'Bearing'), 'N 53°07\'48" E');
  assert.equal(row(r, 'ΔN'), '300.00');
  assert.equal(row(r, 'ΔE'), '400.00');
  const sw = runCalc({ calc: 'inverse', from: { n: 100, e: 100 }, to: { n: 0, e: 0 } });
  assert.equal(row(sw, 'Bearing'), 'S 45°00\'00" W');
  near(num(row(sw, 'Distance')), 141.42, 0);
});

test('curve R=500, Δ=30°', () => {
  const r = runCalc({ calc: 'curve', radius: 500, delta: '30-00-00' });
  assert.equal(row(r, 'Arc length'), '261.80');
  assert.equal(row(r, 'Tangent'), '133.97');
  assert.equal(row(r, 'Chord'), '258.82');
  assert.equal(row(r, 'External'), '17.64');
  assert.equal(row(r, 'Middle ordinate'), '17.04');
  assert.equal(row(r, 'Delta'), '30°00\'00"');
  assert.equal(row(r, 'Degree of curve'), '11°27\'33"');
});

test('curve solved from other pairs comes back to R=500, Δ=30°', () => {
  const L = 500 * Math.PI / 6; const Cc = 1000 * Math.sin(Math.PI / 12); const T = 500 * Math.tan(Math.PI / 12);
  for (const spec of [
    { radius: 500, arc: L }, { radius: 500, chord: Cc }, { radius: 500, tangent: T },
    { delta: 30, arc: L }, { delta: '30°', chord: Cc }, { delta: 30, tangent: T },
    { arc: L, chord: Cc }, { arc: L, tangent: T }, { chord: Cc, tangent: T },
  ]) {
    const r = runCalc({ calc: 'curve', ...spec });
    assert.equal(r.error, undefined, JSON.stringify(spec));
    assert.equal(row(r, 'Radius'), '500.00', JSON.stringify(spec));
    assert.equal(row(r, 'Delta'), '30°00\'00"', JSON.stringify(spec));
  }
  const fromRL = runCalc({ calc: 'curve', radius: 500, arc: 261.80 });
  assert.equal(row(fromRL, 'Tangent'), '133.97');
});

test('impossible curves return errors', () => {
  assert.match(runCalc({ calc: 'curve', radius: 100, chord: 300 }).error, /diameter/);
  assert.match(runCalc({ calc: 'curve', arc: 100, chord: 120 }).error, /chord/);
  assert.match(runCalc({ calc: 'curve', radius: 100 }).error, /two of/);
  assert.match(runCalc({ calc: 'curve', radius: 100, delta: 200 }).error, /180/);
});

test('angle and bearing parsing variants', () => {
  for (const s of ['45-30-15', '45°30\'15"', '45 30 15', '45d30m15s', '45° 30′ 15″', 45.50416666666667]) near(parseAngle(s), 45.504166666, 1e-8);
  near(parseAngle('135.5'), 135.5);
  assert.equal(parseAngle('45-75-00'), null);
  assert.equal(parseAngle('abc'), null);
  near(parseBearing('N45-30-15E'), 45.504166666, 1e-8);
  near(parseBearing('N 45°30\'15" E'), 45.504166666, 1e-8);
  near(parseBearing('S 12°05\' W'), 192 + 5 / 60, 1e-9);
  near(parseBearing('s 12 05 e'), 180 - 12 - 5 / 60, 1e-9);
  near(parseBearing('N 10-00-00 W'), 350);
  assert.equal(parseBearing('N 95 E'), null);
  assert.equal(parseBearing('45-30-15'), null);
  assert.equal(formatDMS(45.504166666), '45°30\'15"');
  assert.equal(formatDMS(29.99999999), '30°00\'00"');
  assert.equal(formatBearing(192 + 5 / 60), 'S 12°05\'00" W');
});

test('area by coordinates, closing point repeated or not', () => {
  const r = runCalc({ calc: 'area', points: [A, B, C, D] });
  assert.equal(row(r, 'Area (sq ft)'), '240,000.00');
  assert.equal(row(r, 'Perimeter'), '2000.00');
  const r2 = runCalc({ calc: 'area', points: [{ n: 0, e: 0 }, { n: 0, e: 208.71 }, { n: 208.71, e: 208.71 }, { n: 208.71, e: 0 }, { n: 0, e: 0 }] });
  assert.equal(row(r2, 'Area (acres)'), '1.0000');
  assert.equal(row(r2, 'Points'), '4');
});

test('conversions', () => {
  near(runCalc({ calc: 'convert', value: 1, from: 'chain', to: 'ft' }).value, 66, 1e-9);
  assert.equal(row(runCalc({ calc: 'convert', value: 1, from: 'chain', to: 'ft' }), 'Result'), '66 US survey ft');
  const v = runCalc({ calc: 'convert', value: 1, from: 'vara', to: 'ft' });
  assert.equal(row(v, 'Result'), '2.7778 US survey ft');
  near(runCalc({ calc: 'convert', value: 1, from: 'cvara', to: 'ft' }).value, 2.75, 1e-9);
  near(runCalc({ calc: 'convert', value: 1, from: 'rod', to: 'ft' }).value, 16.5, 1e-9);
  near(runCalc({ calc: 'convert', value: 100, from: 'links', to: 'chains' }).value, 1, 1e-9);
  near(runCalc({ calc: 'convert', value: 1, from: 'acre', to: 'sqft' }).value, 43560, 1e-6);
  near(runCalc({ calc: 'convert', value: 1, from: 'arpent2', to: 'acre' }).value, 0.8448, 1e-4);
  near(runCalc({ calc: 'convert', value: 1, from: 'hectare', to: 'acre' }).value, 2.4710439, 1e-6);
  near(runCalc({ calc: 'convert', value: 1, from: 'ft', to: 'm' }).value, 1200 / 3937, 1e-12);
  const us = runCalc({ calc: 'convert', value: 1000000, from: 'usft', to: 'ift' });
  near(us.value, 1000002, 0.01);
  assert.ok(us.steps.some((s) => /deprecated/.test(s)));
  assert.match(runCalc({ calc: 'convert', value: 1, from: 'acre', to: 'ft' }).error, /length to a length/);
  assert.match(runCalc({ calc: 'convert', value: 1, from: 'cubit', to: 'ft' }).error, /not one I know/);
});

test('bad input returns an error and never throws', () => {
  const bad = [
    undefined, null, 42, 'traverse', [], {}, { calc: 'nope' }, { calc: '__proto__' }, { calc: 'toString' },
    { calc: 'inverse' }, { calc: 'inverse', from: { n: 1, e: 1 }, to: { n: 1, e: 1 } }, { calc: 'inverse', from: { n: 'x', e: 1 }, to: { n: 0, e: 0 } },
    { calc: 'traverse' }, { calc: 'traverse', start: A, courses: 'lots' }, { calc: 'traverse', start: A, courses: [null, 1, 'x'] },
    { calc: 'traverse', start: A, courses: [{ bearing: 'Q 45 E', distance: 10 }, { azimuth: 1, distance: 1 }, { azimuth: 2, distance: 1 }] },
    { calc: 'traverse', start: A, courses: [{ azimuth: 400, distance: 10 }, { azimuth: 1, distance: 1 }, { azimuth: 2, distance: 1 }] },
    { calc: 'traverse', start: A, courses: [{ azimuth: 10, distance: -5 }, { azimuth: 1, distance: 1 }, { azimuth: 2, distance: 1 }] },
    { calc: 'traverse', start: A, courses: Array.from({ length: 1000 }, () => ({ azimuth: 1, distance: 1 })) },
    { calc: 'traverse', start: A, courses: [{ azimuth: 1, distance: 1 }], units: 'cubits' },
    { calc: 'curve', radius: 'big', delta: 10 }, { calc: 'curve', radius: Infinity, delta: 10 }, { calc: 'curve', radius: 1e20, delta: 10 },
    { calc: 'area', points: [A, B] }, { calc: 'area', points: [A, A, A] }, { calc: 'area', points: [{}, {}, {}] },
    { calc: 'convert', value: 'NaN', from: 'ft', to: 'm' }, { calc: 'convert', value: 1, from: {}, to: [] },
  ];
  for (const spec of bad) {
    let r;
    assert.doesNotThrow(() => { r = runCalc(spec); }, JSON.stringify(spec));
    assert.equal(typeof r.error, 'string', JSON.stringify(spec));
    assert.ok(r.error.length > 0);
    assert.deepEqual(r.rows, []);
  }
});

test('calcText copies rows as plain text', () => {
  const t = calcText(runCalc({ calc: 'inverse', from: A, to: B }));
  assert.match(t, /^Inverse\nDistance \(ft\): 500\.00\nAzimuth: 53°07'48"/);
});
